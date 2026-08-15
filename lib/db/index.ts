import { drizzle } from "drizzle-orm/mysql2";
import type { MySql2Database } from "drizzle-orm/mysql2";
import * as schema from "./schema";

// Format DATABASE_URL :  mysql://user:password@hostname:3306/database
// Retourne null si non configuré → mode démonstration (localStorage).

type Db = MySql2Database<typeof schema>;

let cached: Db | null | undefined;

/**
 * Impose TLS sur la connexion à la base.
 *
 * La base est hébergée sur une autre machine que l'application : chaque
 * requête traverse Internet. Sans chiffrement — constaté, `Ssl_cipher` était
 * vide — le mot de passe MySQL, les empreintes de mots de passe des comptes,
 * les adresses des apprenants et les clés API chiffrées circulaient en clair,
 * lisibles par n'importe quel équipement sur le trajet.
 *
 * Le certificat est vérifié : accepter n'importe lequel laisserait passer une
 * interception, ce qui reviendrait à ne rien chiffrer du tout. Vérifié contre
 * le serveur réel — il répond en TLS_AES_256_GCM_SHA384.
 *
 * Un `ssl` déjà présent dans l'URL est respecté : une base locale, sans
 * certificat, reste joignable en le fixant explicitement.
 */
function avecTls(url: string): string {
  try {
    const u = new URL(url);
    if (u.searchParams.has("ssl")) return url;
    if (u.hostname === "localhost" || u.hostname === "127.0.0.1") return url;
    u.searchParams.set("ssl", JSON.stringify({ rejectUnauthorized: true }));
    return u.toString();
  } catch {
    return url;
  }
}

export function getDb(): Db | null {
  if (cached !== undefined) return cached;
  const url = process.env.DATABASE_URL;
  if (!url) {
    cached = null;
    return null;
  }
  cached = drizzle(avecTls(url), { schema, mode: "default" }) as Db;
  return cached;
}

export function isDbConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export { schema };
