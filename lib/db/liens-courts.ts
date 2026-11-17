import "server-only";
import { randomBytes } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { nouveauCode } from "@/lib/lien-court";

// ============================================================
// La table des liens courts, et sa création.
//
// Même règle que pour les réponses aux exercices (lib/db/exercices.ts) :
// `drizzle-kit push` est proscrit sur cette base, la table se crée donc toute
// seule à la première utilisation par un `CREATE TABLE IF NOT EXISTS`, qui ne
// touche à aucune autre table. Le même texte figure dans
// deploy/liens-courts.sql pour qui préfère le passer lui-même — un test
// vérifie que les deux ne divergent pas.
//
// Un lien par formation. Le désactiver, c'est effacer sa ligne : en recréer
// un donne un code neuf, et l'ancien ne mène plus nulle part.
// ============================================================

export const SQL_TABLE_LIENS = `CREATE TABLE IF NOT EXISTS share_links (
  code varchar(16) NOT NULL PRIMARY KEY,
  course_id char(36) NOT NULL,
  org_id char(36) NOT NULL,
  created_by char(36) NOT NULL,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY share_links_course_idx (course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`;

type Db = NonNullable<ReturnType<typeof getDb>>;

let prete: Promise<void> | null = null;

/** S'assure que la table existe. Un échec n'est pas mémorisé : on retentera. */
export function garantirTableLiens(db: Db): Promise<void> {
  if (!prete) {
    prete = db
      .execute(sql.raw(SQL_TABLE_LIENS))
      .then(() => undefined)
      .catch((e) => {
        prete = null;
        throw new TableLiensAbsente(e);
      });
  }
  return prete;
}

/** La table n'a pas pu être créée : droits insuffisants, le plus souvent. */
export class TableLiensAbsente extends Error {
  constructor(cause: unknown) {
    super(
      "La table des liens courts n'a pas pu être créée. Passez le fichier deploy/liens-courts.sql sur la base, puis réessayez."
    );
    this.cause = cause;
  }
}

export type LigneLien = typeof schema.shareLinks.$inferSelect;

/** Le lien d'une formation, s'il en existe un. */
export async function lienDuCours(db: Db, courseId: string): Promise<LigneLien | null> {
  await garantirTableLiens(db);
  const [ligne] = await db
    .select()
    .from(schema.shareLinks)
    .where(eq(schema.shareLinks.courseId, courseId))
    .limit(1);
  return ligne ?? null;
}

/** La ligne d'un code, s'il existe. */
export async function lienParCode(db: Db, code: string): Promise<LigneLien | null> {
  await garantirTableLiens(db);
  const [ligne] = await db
    .select()
    .from(schema.shareLinks)
    .where(eq(schema.shareLinks.code, code))
    .limit(1);
  return ligne ?? null;
}

/**
 * Crée le lien d'une formation, ou rend celui qu'elle a déjà.
 *
 * Deux codes identiques sont improbables au point de ne jamais arriver, mais
 * « jamais » ne se programme pas : sur un doublon, on retire.
 */
export async function creerLien(
  db: Db,
  cible: { courseId: string; orgId: string; userId: string }
): Promise<LigneLien> {
  const existant = await lienDuCours(db, cible.courseId);
  if (existant) return existant;

  let derniere: unknown = null;
  for (let essai = 0; essai < 4; essai++) {
    const code = nouveauCode((n) => new Uint8Array(randomBytes(n)));
    try {
      await db.insert(schema.shareLinks).values({
        code,
        courseId: cible.courseId,
        orgId: cible.orgId,
        createdBy: cible.userId,
      });
      const cree = await lienParCode(db, code);
      if (cree) return cree;
    } catch (e) {
      derniere = e;
    }
  }
  throw derniere instanceof Error ? derniere : new Error("Le lien court n'a pas pu être créé.");
}

/**
 * Désactive le lien d'une formation. Ne lève jamais quand elle sert au
 * ménage : la suppression d'une formation ne doit pas échouer parce que
 * cette table manque encore sur une base.
 */
export async function effacerLiens(db: Db, courseId: string): Promise<void> {
  try {
    await garantirTableLiens(db);
    await db.delete(schema.shareLinks).where(eq(schema.shareLinks.courseId, courseId));
  } catch (e) {
    console.error("effacerLiens :", e);
  }
}
