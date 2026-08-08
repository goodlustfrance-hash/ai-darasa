import { drizzle } from "drizzle-orm/mysql2";
import type { MySql2Database } from "drizzle-orm/mysql2";
import * as schema from "./schema";

// Format DATABASE_URL :  mysql://user:password@hostname:3306/database
// Retourne null si non configuré → mode démonstration (localStorage).

type Db = MySql2Database<typeof schema>;

let cached: Db | null | undefined;

export function getDb(): Db | null {
  if (cached !== undefined) return cached;
  const url = process.env.DATABASE_URL;
  if (!url) {
    cached = null;
    return null;
  }
  cached = drizzle(url, { schema, mode: "default" }) as Db;
  return cached;
}

export function isDbConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export { schema };
