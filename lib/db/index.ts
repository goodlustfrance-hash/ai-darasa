import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

// ============================================================
// Connexion Neon (PostgreSQL serverless).
// Retourne null si DATABASE_URL n'est pas défini : l'application
// bascule alors en mode démonstration (localStorage).
// ============================================================

let cached: ReturnType<typeof drizzle<typeof schema>> | null | undefined;

export function getDb() {
  if (cached !== undefined) return cached;
  const url = process.env.DATABASE_URL;
  if (!url) {
    cached = null;
    return null;
  }
  cached = drizzle(neon(url), { schema });
  return cached;
}

/** Vrai si une base de données réelle est configurée. */
export function isDbConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export { schema };
