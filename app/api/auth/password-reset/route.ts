import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { hashPassword, validatePassword } from "@/lib/auth";
import { randomToken, sha256 } from "@/lib/crypto";
import { courrielConfigure, emailPasswordChanged, emailResetPassword } from "@/lib/email";
import { getIp, rateLimit } from "@/lib/rate-limit";
import { motDePasseCompromis } from "@/lib/motdepasse-compromis";

export const runtime = "nodejs";
type DB = NonNullable<ReturnType<typeof getDb>>;
const { users, sessions, passwordResets: resets } = schema;
const reply = (status = 200, error?: string) => Response.json(error ? {error} : {ok:true},
  {status, headers:{"Cache-Control":"no-store"}});
const invalid = () => reply(400, "Ce lien est invalide, expiré ou déjà utilisé.");
const unavailable = () => reply(503, "Service indisponible. Réessayez dans quelques minutes.");
const accountHash = (user:{id:string;email:string;passwordHash:string}) =>
  sha256(JSON.stringify([user.id,user.email,user.passwordHash]));

let ready: Promise<unknown> | undefined;
function prepare(db:DB) {
  return ready ??= db.execute(sql`CREATE TABLE IF NOT EXISTS password_resets (
    user_id CHAR(36) PRIMARY KEY, token_hash CHAR(64) NOT NULL UNIQUE,
    account_hash CHAR(64) NOT NULL, expires_at TIMESTAMP NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`).catch(err=>{ready=undefined; throw err;});
}

async function issue(db:DB, email:string) {
  const [user] = await db.select({id:users.id,email:users.email,passwordHash:users.passwordHash})
    .from(users).where(eq(users.email,email)).limit(1);
  if (!user || user.email.toLowerCase() !== email) return;
  const token = randomToken();
  const values = {tokenHash:sha256(token),accountHash:accountHash(user),
    expiresAt:sql`DATE_ADD(NOW(), INTERVAL 30 MINUTE)`};
  await db.insert(resets).values({userId:user.id,...values}).onDuplicateKeyUpdate({set:values});
  await emailResetPassword(user.email,token);
}

export async function POST(req:Request) {
  try {
    const db = getDb();
    if (!db) return unavailable();
    if (req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
        Number(req.headers.get("content-length")) > 4096) return reply(400,"Demande invalide.");
    const ip = req.headers.get("x-real-ip") || getIp(req);
    if (!rateLimit("recovery:"+ip,60,900000)) return reply(429,"Trop de demandes. Réessayez plus tard.");
    const {action,email,token,password} = await req.json().catch(()=>null) ?? {};
    if (action === "request") {
      if (!courrielConfigure()) return unavailable();
      const address = typeof email === "string" ? email.trim().toLowerCase() : "";
      if (address.length>255 || !/^[^@\s,;<>:"()\\]+@[^@\s,;<>:"()\\]+\.[^@\s,;<>:"()\\]+$/.test(address))
        return reply(400,"Adresse email invalide.");
      await prepare(db);
      // Le serveur Node persistant traite l'envoi hors du temps de réponse public.
      if (rateLimit("recovery-send:"+ip,15,900000) && rateLimit("recovery-mail:"+sha256(address),3,900000))
        void issue(db,address).catch(()=>console.error("Échec de la demande de réinitialisation"));
      return reply(202);
    }
    if ((action !== "check" && action !== "reset") || typeof token !== "string" ||
        !/^[A-Za-z0-9_-]{43}$/.test(token)) return invalid();
    await prepare(db);
    const valid = and(eq(resets.tokenHash,sha256(token)),gt(resets.expiresAt,sql`NOW()`));
    const [entry] = await db.select().from(resets).where(valid).limit(1);
    if (!entry) return invalid();
    const [user] = await db.select({id:users.id,email:users.email,name:users.name,passwordHash:users.passwordHash})
      .from(users).where(eq(users.id,entry.userId)).limit(1);
    if (!user || accountHash(user)!==entry.accountHash) return invalid();
    if (action === "check") return reply();
    if (typeof password !== "string" || password.trim()!==password || Buffer.byteLength(password)>72)
      return reply(400,"Évitez les espaces au début et à la fin. Limite de 72 octets.");
    const error = validatePassword(password,[user.email,user.name]);
    if (error) return reply(400,error);
    if (await motDePasseCompromis(password)) return reply(400,"Ce mot de passe a été compromis. Choisissez-en un autre.");
    const passwordHash = await hashPassword(password);
    const changed = await db.transaction(async tx=>{
      // Sérialiser deux confirmations concurrentes et revérifier l'identité après bcrypt.
      const [current] = await tx.select({id:users.id,email:users.email,passwordHash:users.passwordHash})
        .from(users).where(eq(users.id,user.id)).for("update");
      if (!current || accountHash(current)!==entry.accountHash) return false;
      const [used] = await tx.delete(resets).where(and(valid,eq(resets.userId,user.id)));
      if (used.affectedRows !== 1) return false;
      // Le lien a été envoyé à l'adresse exacte liée au compte, revérifiée
      // sous verrou. Seule sa consommation confirme la possession du mail.
      await tx.update(users).set({
        passwordHash, failedLoginCount:0, lockedUntil:null,
        emailVerifiedAt:sql`COALESCE(${users.emailVerifiedAt}, CURRENT_TIMESTAMP)`,
        emailVerificationToken:null, emailVerificationExpires:null,
      }).where(eq(users.id,user.id));
      await tx.update(sessions).set({revokedAt:new Date()}).where(and(eq(sessions.userId,user.id),isNull(sessions.revokedAt)));
      return true;
    });
    if (!changed) return invalid();
    void emailPasswordChanged(user.email).catch(()=>console.error("Échec de notification de changement de mot de passe"));
    return reply();
  } catch {
    console.error("Service de réinitialisation indisponible");
    return unavailable();
  }
}
