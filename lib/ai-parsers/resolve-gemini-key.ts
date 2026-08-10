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

export interface KeyCandidate {
  /** Libellé lisible de la provenance, affiché en cas d'échec. */
  source: string;
  key: string;
}

/**
 * Toutes les clés utilisables, de la plus prioritaire à la moins.
 * On renvoie une LISTE et non une seule clé : une clé périmée en base
 * ne doit pas bloquer la génération si le serveur en a une valide.
 */
export async function geminiKeyCandidates(
  bodyKey: unknown,
  orgId?: unknown
): Promise<KeyCandidate[]> {
  const out: KeyCandidate[] = [];
  const push = (source: string, key: string | null) => {
    if (!key) return;
    const trimmed = key.trim();
    if (!trimmed || out.some((c) => c.key === trimmed)) return; // pas de doublon
    out.push({ source, key: trimmed });
  };

  if (typeof bodyKey === "string") push("votre navigateur", bodyKey);

  const org = typeof orgId === "string" && orgId ? orgId : null;
  if (org) push("les clés de votre organisation", await keyFromDb(org));

  push("les clés de la plateforme", await keyFromDb(null));
  push("GEMINI_API_KEY du serveur", process.env.GEMINI_API_KEY ?? null);

  return out;
}

/** Message d'erreur explicite selon ce qui manque réellement. */
export function missingKeyMessage(): string {
  return isDbConfigured()
    ? "Aucune clé API Gemini configurée. Ajoutez-la dans Clés API (elle est chiffrée en base et fonctionne depuis tous vos appareils), ou renseignez GEMINI_API_KEY sur le serveur."
    : "Aucune clé API Gemini configurée. Renseignez GEMINI_API_KEY côté serveur ou saisissez votre clé dans Clés API.";
}
