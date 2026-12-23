import { createPrivateKey, createPublicKey, generateKeyPairSync, sign, type KeyObject } from "node:crypto";
import { sql } from "drizzle-orm";
import type { getDb } from "@/lib/db";
import { decryptSecret, encryptSecret, sha256 } from "@/lib/crypto";
import { roster, match } from "@/lib/db/messages";

type DB = NonNullable<ReturnType<typeof getDb>>;
type Keys = { privateKey: KeyObject; publicKey: string };
let ready: Promise<Keys> | undefined;

async function prepare(db:DB):Promise<Keys> {
  await db.execute(sql`CREATE TABLE IF NOT EXISTS push_identity (
    id INT PRIMARY KEY, secret TEXT NOT NULL
  ) ENGINE=InnoDB`);
  await db.execute(sql`CREATE TABLE IF NOT EXISTS push_devices (
    endpoint_hash CHAR(64) PRIMARY KEY, secret TEXT NOT NULL, session_hash VARBINARY(64) NOT NULL,
    INDEX push_session (session_hash)
  ) ENGINE=InnoDB`);
  const read = async()=>{
    const [rows]=await db.execute(sql`SELECT secret FROM push_identity WHERE id=1`);
    return (rows as unknown as {secret:string}[])[0]?.secret;
  };
  let secret=await read();
  if (!secret) {
    const pair=generateKeyPairSync("ec",{namedCurve:"prime256v1"});
    const pem=pair.privateKey.export({type:"pkcs8",format:"pem"}).toString();
    await db.execute(sql`INSERT IGNORE INTO push_identity (id,secret) VALUES (1,${encryptSecret(pem)})`);
    secret=await read();
  }
  if (!secret) throw Error("PUSH_UNAVAILABLE");
  const privateKey=createPrivateKey(decryptSecret(secret));
  const {x,y}=createPublicKey(privateKey).export({format:"jwk"});
  if (!x || !y) throw Error("PUSH_UNAVAILABLE");
  const publicKey=Buffer.concat([Buffer.from([4]),Buffer.from(x,"base64url"),Buffer.from(y,"base64url")]).toString("base64url");
  return {privateKey,publicKey};
}

export function pushKeys(db:DB) {
  return ready ??= prepare(db).catch(e=>{ready=undefined;throw e;});
}

// Seuls les services Push des navigateurs sont joignables, sans redirection.
export function pushOrigin(endpoint:unknown) {
  if (typeof endpoint!=="string" || endpoint.length>4096) return null;
  try {
    const url=new URL(endpoint);
    if (url.protocol!=="https:" || url.username || url.password || url.port || url.hash || url.pathname.length<2) return null;
    if (url.hostname==="fcm.googleapis.com" && /^\/(wp|fcm\/send)\/.+/.test(url.pathname)) return url.origin;
    if (/^([a-z0-9-]+\.)*(push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/.test(url.hostname)) return url.origin;
  } catch { /* URL invalide */ }
  return null;
}

// RFC 8292. Signal sans charge utile : aucun nom, texte, fichier ou identifiant.
export async function signal(endpoint:string, keys:Keys) {
  const aud=pushOrigin(endpoint);
  if (!aud) return 410;
  const encode=(o:object)=>Buffer.from(JSON.stringify(o)).toString("base64url");
  const jwt=encode({typ:"JWT",alg:"ES256"})+"."+encode({
    aud,exp:Math.floor(Date.now()/1000)+3600,sub:"mailto:contact@aidarasa.com",
  });
  const signature=sign("sha256",Buffer.from(jwt),{key:keys.privateKey,dsaEncoding:"ieee-p1363"}).toString("base64url");
  const response=await fetch(endpoint,{method:"POST",redirect:"error",signal:AbortSignal.timeout(7000),
    headers:{Authorization:"vapid t="+jwt+"."+signature+", k="+keys.publicKey,TTL:"3600",Urgency:"high"}});
  await response.body?.cancel();
  return response.status;
}

export async function deliver(db:DB, secret:string, keys:Keys) {
  const endpoint=decryptSecret(secret);
  const status=await signal(endpoint,keys);
  if (status===404 || status===410)
    await db.execute(sql`DELETE FROM push_devices WHERE endpoint_hash=${sha256(endpoint)} AND secret=${secret}`);
  return status;
}

export function recipients(messageId:number) {
  return sql`SELECT d.secret FROM ${roster} JOIN course_messages m ON ${match}
    JOIN users recipient ON (
      (m.from_student=1 AND recipient.role='PRO_ADMIN' AND recipient.org_id=m.org_id) OR
      (m.from_student=0 AND recipient.role='STUDENT' AND recipient.id=e.user_id))
    JOIN sessions s ON s.user_id=recipient.id JOIN push_devices d ON d.session_hash=s.token_hash
    WHERE m.id=${messageId} AND m.seen_at IS NULL AND recipient.status='ACTIVE'
      AND s.revoked_at IS NULL AND s.expires_at>CURRENT_TIMESTAMP
      AND e.status='APPROVED' AND c.is_published=1 AND u.status='ACTIVE'`;
}

export async function notifyMessage(db:DB,messageId:number) {
  try {
    const keys=await pushKeys(db);
    const [rows]=await db.execute(recipients(messageId));
    const devices=rows as unknown as {secret:string}[];
    await Promise.all(devices.map(async d=>{
      const status=await deliver(db,d.secret,keys);
      if (status>=400) console.warn("Push refusé",status);
    }));
  } catch {console.warn("Notification push indisponible");}
}
