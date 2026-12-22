import "server-only";
import { randomBytes } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { colonneDejaLa, nouveauCode } from "@/lib/lien-court";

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
  suivi tinyint(1) NOT NULL DEFAULT 1,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY share_links_course_idx (course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`;

/**
 * La colonne du suivi, pour une table née avant elle.
 *
 * `CREATE TABLE IF NOT EXISTS` ne touche pas à une table qui existe : celle
 * qu'une base a créée avec la première version des liens courts n'aurait
 * jamais cette colonne. MySQL n'a pas d'« ADD COLUMN IF NOT EXISTS » ; on
 * ajoute donc, et l'on tient « cette colonne existe déjà » pour un succès.
 * Une seule colonne, sur cette seule table, avec une valeur par défaut :
 * aucune ligne existante n'est réécrite à la main.
 */
export const SQL_COLONNE_SUIVI =
  "ALTER TABLE share_links ADD COLUMN suivi tinyint(1) NOT NULL DEFAULT 1";

/**
 * La colonne est-elle là ? Une lecture qui ne rend aucune ligne.
 *
 * On regarde AVANT d'ajouter, pour deux raisons. La table à jour ne subit
 * ainsi aucune modification à chaque redémarrage. Et un compte MySQL sans le
 * droit de modifier une table se voit refuser l'ajout avant même que MySQL
 * ne constate que la colonne existe : si quelqu'un l'a passée à la main
 * faute de ce droit, l'ajout échouerait pour toujours sur une table
 * pourtant en règle.
 */
const SQL_SONDE_SUIVI = "SELECT suivi FROM share_links LIMIT 0";

type Db = NonNullable<ReturnType<typeof getDb>>;

let prete: Promise<void> | null = null;

/** S'assure que la table existe et qu'elle est à jour. Un échec n'est pas mémorisé : on retentera. */
export function garantirTableLiens(db: Db): Promise<void> {
  if (!prete) {
    prete = (async () => {
      await db.execute(sql.raw(SQL_TABLE_LIENS));
      try {
        await db.execute(sql.raw(SQL_SONDE_SUIVI));
      } catch {
        try {
          await db.execute(sql.raw(SQL_COLONNE_SUIVI));
        } catch (e) {
          // Deux processus qui démarrent ensemble : le second trouve la
          // colonne que le premier vient d'ajouter.
          if (!colonneDejaLa(e)) throw e;
        }
      }
    })().catch((e) => {
      prete = null;
      throw new TableLiensAbsente(e);
    });
  }
  return prete;
}

/** La table n'a pas pu être créée ou complétée : droits insuffisants, le plus souvent. */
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
 * Ce qu'un code désigne : le lien, sa formation, l'organisme qui la porte.
 *
 * Lue au même endroit par la page du lien et par la route d'inscription :
 * deux lectures séparées finiraient par ne plus poser les mêmes questions,
 * et l'on s'inscrirait par l'une à ce que l'autre refuse de montrer.
 */
export async function formationDuLien(db: Db, code: string) {
  const lien = await lienParCode(db, code);
  if (!lien) return null;

  const [cours] = await db
    .select()
    .from(schema.courses)
    .where(eq(schema.courses.id, lien.courseId))
    .limit(1);
  if (!cours) return null;

  const [organisme] = await db
    .select({
      id: schema.organizations.id,
      name: schema.organizations.name,
      slug: schema.organizations.slug,
      status: schema.organizations.status,
    })
    .from(schema.organizations)
    .where(eq(schema.organizations.id, cours.orgId))
    .limit(1);

  return { lien, cours, organisme: organisme ?? null };
}

type CibleLien = { courseId: string; orgId: string; userId: string };

// MySQL valide implicitement une transaction lors d'un CREATE TABLE.
// Préparer la table avant de grouper les deux écritures. Cette fonction
// n'est appelée qu'à la création, jamais lors d'une modification du cours.
export async function creerFormationAvecLien(
  db: Db,
  cours: typeof schema.courses.$inferInsert & { id: string; createdBy: string }
) {
  await garantirTableLiens(db);
  await db.transaction(async (tx) => {
    await tx.insert(schema.courses).values(cours);
    await insererLien(tx, { courseId: cours.id, orgId: cours.orgId, userId: cours.createdBy });
  });
}

/** Création manuelle, notamment après désactivation volontaire. */
export async function creerLien(
  db: Db,
  cible: CibleLien
): Promise<LigneLien> {
  const existant = await lienDuCours(db, cible.courseId);
  if (existant) return existant;

  const code = await insererLien(db, cible);
  const cree = await lienParCode(db, code);
  if (!cree) throw new Error("Le lien court n'a pas pu être lu.");
  return cree;
}

async function insererLien(db: Pick<Db, "insert">, cible: CibleLien): Promise<string> {
  for (let essai = 0; essai < 4; essai++) {
    const code = nouveauCode((n) => new Uint8Array(randomBytes(n)));
    try {
      await db.insert(schema.shareLinks).values({
        code,
        courseId: cible.courseId,
        orgId: cible.orgId,
        createdBy: cible.userId,
        suivi: true,
      });
      return code;
    } catch (e) {
      // Seule une collision de code justifie un nouveau tirage. Ne pas
      // propager la requête SQL et son code d'accès dans les journaux.
      const err = e as { code?: string; cause?: { code?: string } };
      if ((err?.cause?.code ?? err?.code) !== "ER_DUP_ENTRY") break;
    }
  }
  throw new Error("Le lien court n'a pas pu être créé.");
}

/** Bascule un lien entre le suivi des apprenants et la lecture libre. L'adresse ne change pas. */
export async function reglerSuivi(db: Db, courseId: string, suivi: boolean): Promise<LigneLien | null> {
  await garantirTableLiens(db);
  await db.update(schema.shareLinks).set({ suivi }).where(eq(schema.shareLinks.courseId, courseId));
  return lienDuCours(db, courseId);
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
