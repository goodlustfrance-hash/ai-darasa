import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import * as schema from "./schema";

// ============================================================
// Connexion MySQL (Hostinger Cloud) via mysql2 + Drizzle ORM.
// Retourne null si DATABASE_URL n'est pas défini : l'application
// bascule alors en mode démonstration (localStorage).
//
// Format DATABASE_URL :
//   mysql://user:password@hostname:3306/database
// ============================================================

let cached: ReturnType<typeof drizzle<typeof schema>> | null | undefined;

export function getDb() {
  if (cached !== undefined) return cached;
  const url = process.env.DATABASE_URL;
  if (!url) {
    cached = null;
    return null;
  }
  const pool = mysql.createPool({ uri: url, waitForConnections: true, connectionLimit: 10 });
  cached = drizzle(pool, { schema, mode: "default" });
  return cached;
}

export function isDbConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export { schema };
