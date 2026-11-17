import "server-only";
import { eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import type { EnvoiExercice } from "@/lib/exercices";

// ============================================================
// La table des réponses aux exercices, et sa création.
//
// Cette base n'a pas de migrations automatiques, et `drizzle-kit push` y est
// proscrit : il comparerait le schéma entier et pourrait retirer des colonnes
// à des tables qui portent de vraies données. Les tables ajoutées jusqu'ici
// l'ont été par un fichier SQL à passer à la main — une étape de plus à ne
// pas oublier le jour de la mise en ligne, et une page qui répond « Erreur
// serveur » quand on l'oublie.
//
// Celle-ci se crée donc toute seule, à la première utilisation, par un
// `CREATE TABLE IF NOT EXISTS` : il ne touche à aucune autre table, et ne
// fait rien si elle existe déjà. Le même texte figure dans
// deploy/exercices.sql pour qui préfère le passer lui-même — un test vérifie
// que les deux ne divergent pas.
// ============================================================

export const SQL_TABLE_EXERCICES = `CREATE TABLE IF NOT EXISTS exercise_submissions (
  id char(36) NOT NULL PRIMARY KEY,
  org_id char(36) NOT NULL,
  course_id char(36) NOT NULL,
  lesson_id varchar(80) NOT NULL,
  block_id varchar(80) NOT NULL,
  user_id char(36) NOT NULL,
  attempt int NOT NULL DEFAULT 1,
  lesson_title text NOT NULL,
  prompt longtext NOT NULL,
  answer longtext NOT NULL,
  status enum('SUBMITTED','VALIDATED','TO_REVISE') NOT NULL DEFAULT 'SUBMITTED',
  feedback longtext,
  reviewed_by char(36),
  reviewed_at timestamp NULL DEFAULT NULL,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY exercise_submissions_org_idx (org_id, status),
  KEY exercise_submissions_user_idx (user_id, course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`;

type Db = NonNullable<ReturnType<typeof getDb>>;

let prete: Promise<void> | null = null;

/**
 * S'assure que la table existe. Une seule requête par processus.
 *
 * Un échec n'est PAS mémorisé : si la base était injoignable un instant, la
 * requête suivante retentera au lieu de condamner le serveur jusqu'à son
 * prochain redémarrage.
 */
export function garantirTableExercices(db: Db): Promise<void> {
  if (!prete) {
    prete = db
      .execute(sql.raw(SQL_TABLE_EXERCICES))
      .then(() => undefined)
      .catch((e) => {
        prete = null;
        throw new TableExercicesAbsente(e);
      });
  }
  return prete;
}

/** La table n'a pas pu être créée : droits insuffisants, le plus souvent. */
export class TableExercicesAbsente extends Error {
  constructor(cause: unknown) {
    super(
      "La table des réponses aux exercices n'a pas pu être créée. Passez le fichier deploy/exercices.sql sur la base, puis réessayez."
    );
    this.cause = cause;
  }
}

type Ligne = typeof schema.exerciseSubmissions.$inferSelect;

/** Ligne de base → ce que le navigateur reçoit. */
export function ligneVersEnvoi(l: Ligne): EnvoiExercice {
  return {
    id: l.id,
    course_id: l.courseId,
    lesson_id: l.lessonId,
    block_id: l.blockId,
    tentative: l.attempt,
    consigne: l.prompt,
    lecon: l.lessonTitle,
    reponse: l.answer,
    statut: l.status,
    correction: l.feedback ?? null,
    corrige_le: l.reviewedAt ? l.reviewedAt.toISOString() : null,
    envoye_le: l.updatedAt.toISOString(),
  };
}

/**
 * Efface les réponses d'un compte ou d'une formation qu'on supprime.
 *
 * Ne lève jamais : la suppression d'un compte ne doit pas échouer parce que
 * cette table, la plus récente, manque encore sur une base. L'erreur est
 * consignée, la suppression continue.
 */
export async function effacerEnvois(
  db: Db,
  cible: { userId: string } | { courseId: string }
): Promise<void> {
  try {
    await garantirTableExercices(db);
    await db
      .delete(schema.exerciseSubmissions)
      .where(
        "userId" in cible
          ? eq(schema.exerciseSubmissions.userId, cible.userId)
          : eq(schema.exerciseSubmissions.courseId, cible.courseId)
      );
  } catch (e) {
    console.error("effacerEnvois :", e);
  }
}
