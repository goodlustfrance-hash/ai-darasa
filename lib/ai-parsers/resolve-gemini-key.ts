import { and, eq, isNull } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { decryptSecret } from "@/lib/crypto";

// ============================================================
// Résolution de la clé Gemini côté serveur (runtime Node requis :
// le driver mysql2 et node:crypto ne tournent pas en Edge).
//
// Ordre de priorité :
//   1. clé envoyée par le navigateur (BYOK — localStorage du formateur)
//   2. clé de l'organisation, chiffrée en base
//   3. clé de la plateforme, chiffrée en base
//   4. GEMINI_API_KEY du serveur
//
// Les étapes 2 et 3 sont indispensables sur mobile : le localStorage
// y est vide, seule la base peut fournir la clé.
// ============================================================

async function keyFromDb(orgId: string | null): Promise<string | null> {
  if (!isDbConfigured()) return null;
  try {
    const db = getDb()!;
    const rows = await db
      .select({ encryptedKey: schema.apiKeys.encryptedKey })
      .from(schema.apiKeys)
      .where(
        and(
          orgId ? eq(schema.apiKeys.orgId, orgId) : isNull(schema.apiKeys.orgId),
          eq(schema.apiKeys.provider, "gemini"),
          eq(schema.apiKeys.isActive, true)
        )
      )
      .limit(1);
    if (!rows[0]?.encryptedKey) return null;
    return decryptSecret(rows[0].encryptedKey);
  } catch {
    // ENCRYPTION_KEY absente/incorrecte ou base injoignable : on passe au repli
    return null;
  }
}

export async function resolveGeminiKey(
  bodyKey: unknown,
  orgId?: unknown
): Promise<string | null> {
  if (typeof bodyKey === "string" && bodyKey.trim()) return bodyKey.trim();

  const org = typeof orgId === "string" && orgId ? orgId : null;
  if (org) {
    const orgKey = await keyFromDb(org);
    if (orgKey) return orgKey;
  }

  const platformKey = await keyFromDb(null);
  if (platformKey) return platformKey;

  return process.env.GEMINI_API_KEY ?? null;
}

/** Message d'erreur explicite selon ce qui manque réellement. */
export function missingKeyMessage(): string {
  return isDbConfigured()
    ? "Aucune clé API Gemini configurée. Ajoutez-la dans Super Admin → Clés API (elle sera enregistrée en base et fonctionnera depuis tous vos appareils), ou renseignez GEMINI_API_KEY sur le serveur."
    : "Aucune clé API Gemini configurée. Renseignez GEMINI_API_KEY côté serveur ou saisissez votre clé dans Clés API.";
}
