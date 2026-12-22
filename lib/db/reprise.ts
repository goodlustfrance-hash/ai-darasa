import "server-only";
import { eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import type { Reprise } from "@/lib/reprise";

type Db = NonNullable<ReturnType<typeof getDb>>;
const table = schema.lessonBookmarks;
let creation: Promise<void> | undefined;

function garantirTable(db: Db) {
  return creation ??= db.execute(sql`CREATE TABLE IF NOT EXISTS lesson_bookmarks (
    enrollment_id char(36) NOT NULL PRIMARY KEY,
    position_json json NOT NULL,
    lecteur varchar(64) NOT NULL,
    ordre int NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`).then(() => {}).catch(e => {
    creation = undefined;
    throw e;
  });
}

export async function lirePosition(db: Db, enrollmentId: string) {
  await garantirTable(db);
  const [ligne] = await db.select({ position: table.position }).from(table)
    .where(eq(table.enrollmentId, enrollmentId)).limit(1);
  return ligne?.position ?? null;
}

export async function noterPosition(db: Db, enrollmentId: string, position: Reprise, lecteur: string, ordre: number) {
  await garantirTable(db);
  // Deux requêtes du même lecteur peuvent arriver dans le désordre.
  const garder = sql`${table.lecteur} = ${lecteur} AND ${table.ordre} >= ${ordre}`;
  await db.insert(table).values({ enrollmentId, position, lecteur, ordre })
    .onDuplicateKeyUpdate({ set: {
      position: sql`IF(${garder}, ${table.position}, JSON_EXTRACT(${JSON.stringify(position)}, '$'))`,
      ordre: sql`IF(${garder}, ${table.ordre}, ${ordre})`,
      lecteur,
    } });
}
