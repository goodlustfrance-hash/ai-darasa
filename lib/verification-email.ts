import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { randomToken, sha256 } from "@/lib/crypto";

// ============================================================
// Vérification de l'adresse email à l'inscription.
//
// Sans elle, n'importe qui pouvait ouvrir un compte au nom d'une adresse
// qui ne lui appartient pas : le formateur recevait une demande d'apparence
// normale et la validait de bonne foi, sur une identité jamais confirmée.
//
// Le jeton est aléatoire et stocké HACHÉ, comme celui des sessions : une
// lecture de la base ne permet pas de fabriquer un lien de confirmation.
// ============================================================

/** Le lien reste valable 48 h — le temps de retrouver le message. */
const VALIDITE_H = 48;

/**
 * Prépare un jeton de vérification et l'enregistre haché.
 * Retourne le jeton EN CLAIR, à ne mettre que dans le lien envoyé par email.
 */
export async function preparerVerification(userId: string): Promise<string | null> {
  const db = getDb();
  if (!db) return null;
  const jeton = randomToken();
  await db
    .update(schema.users)
    .set({
      emailVerificationToken: sha256(jeton),
      emailVerificationExpires: new Date(Date.now() + VALIDITE_H * 3600_000),
    })
    .where(eq(schema.users.id, userId));
  return jeton;
}

export type ResultatVerification =
  | { ok: true; email: string; nom: string; userId: string; role: string; status: string }
  | { ok: false; motif: "inconnu" | "expire" | "deja" };

/**
 * Consomme un jeton de vérification.
 *
 * Le jeton est effacé après usage : un lien de confirmation ne doit servir
 * qu'une fois, sinon il reste exploitable dans l'historique d'une boîte mail.
 */
export async function consommerVerification(jeton: string): Promise<ResultatVerification> {
  const db = getDb();
  if (!db) return { ok: false, motif: "inconnu" };

  const [user] = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.emailVerificationToken, sha256(jeton)))
    .limit(1);

  if (!user) return { ok: false, motif: "inconnu" };
  if (user.emailVerifiedAt) return { ok: false, motif: "deja" };
  if (!user.emailVerificationExpires || user.emailVerificationExpires < new Date()) {
    return { ok: false, motif: "expire" };
  }

  await db
    .update(schema.users)
    .set({
      emailVerifiedAt: new Date(),
      emailVerificationToken: null,
      emailVerificationExpires: null,
    })
    .where(eq(schema.users.id, user.id));

  return { ok: true, email: user.email, nom: user.name, userId: user.id, role: user.role, status: user.status };
}
