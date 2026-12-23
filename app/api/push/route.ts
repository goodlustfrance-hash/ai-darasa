import { cookies } from "next/headers";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { getCurrentUser, enConsultation } from "@/lib/auth";
import { decryptSecret, encryptSecret, sha256 } from "@/lib/crypto";
import { deliver, pushKeys, pushOrigin, validKeys } from "@/lib/push";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic="force-dynamic";
const reply=(data:object,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET() {
  try {
    const db=getDb();
    if (db) return reply({publicKey:(await pushKeys(db)).publicKey,preview:enConsultation()});
  } catch { /* pas de détails sur la configuration */ }
  return reply({},503);
}

export async function POST(req:Request) {
  if (req.headers.get("x-darasa-push")!=="1" || Number(req.headers.get("content-length"))>8192) return reply({},400);
  try {
    const db=getDb();
    const me=await getCurrentUser();
    const token=cookies().get("aidarasa_session")?.value;
    if (!db || !me || !token || me.status!=="ACTIVE" || !["STUDENT","PRO_ADMIN"].includes(me.role)) return reply({},403);
    if (enConsultation()) return reply({preview:true},403);
    if (!rateLimit("push:"+me.id,120,600000)) return reply({},429);
    const {action,endpoint,keys:client}=await req.json().catch(()=>null) ?? {};
    if (!pushOrigin(endpoint)) return reply({},400);
    const keys=await pushKeys(db);
    const hash=sha256(endpoint), session=sha256(token);
    const owned=sql`endpoint_hash=${hash} AND session_hash=${session}`;
    const data=validKeys(client)?JSON.stringify({endpoint,keys:{p256dh:client.p256dh,auth:client.auth}}):endpoint;
    if (action==="enable") {
      if (!rateLimit("push-enable:"+me.id,15,600000)) return reply({},429);
      const secret=encryptSecret(data);
      await db.execute(sql`INSERT INTO push_devices (endpoint_hash,secret,session_hash)
        VALUES (${hash},${secret},${session}) ON DUPLICATE KEY UPDATE secret=${secret},session_hash=${session}`);
      return reply({enabled:true});
    }
    if (action==="disable") {
      await db.execute(sql`DELETE FROM push_devices WHERE ${owned}`);
      return reply({enabled:false});
    }
    const [rows]=await db.execute(sql`SELECT secret FROM push_devices WHERE ${owned} LIMIT 1`);
    const device=(rows as unknown as {secret:string}[])[0];
    if (action==="status") {
      if(device && validKeys(client) && decryptSecret(device.secret)!==data)
        await db.execute(sql`UPDATE push_devices SET secret=${encryptSecret(data)} WHERE ${owned} AND secret=${device.secret}`);
      return reply({enabled:!!device});
    }
    if (action!=="test" || !device) return reply({},400);
    if (!rateLimit("push-test:"+me.id,5,600000)) return reply({},429);
    const status=await deliver(db,device.secret,keys);
    return reply({enabled:status!==404 && status!==410},status>=200 && status<300 ? 200 : 502);
  } catch {return reply({},503);}
}
