import { sql, type SQL } from "drizzle-orm";
import type { SessionUser } from "@/lib/auth";
import type { getDb } from "@/lib/db";

type Db = NonNullable<ReturnType<typeof getDb>>;
type Actor = Pick<SessionUser, "id" | "role" | "orgId" | "status">;

let ready: Promise<void> | undefined;

// Respecter la collation de la clé étrangère, y compris sur les anciennes bases MariaDB.
async function prepare(db: Db) {
  try {
    await db.execute(sql`SELECT id FROM course_messages LIMIT 0`);
    return;
  } catch (error) {
    const e = error as { code?: string; cause?: { code?: string } };
    if ((e.cause?.code ?? e.code) !== "ER_NO_SUCH_TABLE") throw error;
  }
  const [rows] = await db.execute(sql`SELECT COLLATION_NAME AS collationName FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'enrollments' AND COLUMN_NAME = 'id'`);
  const collation = (rows as unknown as {collationName:string}[])[0]?.collationName;
  if (!collation || !/^[a-z0-9_]+$/i.test(collation)) throw new Error("INVALID_DB_COLLATION");
  const key = sql.raw(["CHAR(36) CHARACTER SET", collation.split("_")[0], "COLLATE", collation].join(" "));
  await db.execute(sql`CREATE TABLE IF NOT EXISTS course_messages (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    enrollment_id ${key} NOT NULL,
    org_id ${key} NOT NULL,
    sender_name TEXT NOT NULL,
    from_student TINYINT NOT NULL,
    body TEXT NOT NULL,
    lesson TEXT NULL,
    sent_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    seen_at TIMESTAMP NULL DEFAULT NULL,
    INDEX thread_idx (enrollment_id, org_id, id),
    INDEX unread_idx (org_id, from_student, seen_at, enrollment_id),
    FOREIGN KEY (enrollment_id) REFERENCES enrollments(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
}

export function ensureMessages(db: Db) {
  return ready ??= prepare(db).then(async () => {
    try {
      await db.execute(sql`SELECT message_id FROM course_message_files LIMIT 0`);
    } catch (error) {
      const e = error as { code?: string; cause?: { code?: string } };
      if ((e.cause?.code ?? e.code) !== "ER_NO_SUCH_TABLE") throw error;
      await db.execute(sql`CREATE TABLE IF NOT EXISTS course_message_files (
        message_id INT UNSIGNED PRIMARY KEY,
        file_name VARCHAR(255) NOT NULL,
        mime VARCHAR(128) NOT NULL,
        bytes INT UNSIGNED NOT NULL,
        data LONGBLOB NOT NULL,
        FOREIGN KEY (message_id) REFERENCES course_messages(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    }
  }).catch(error => { ready = undefined; throw error; });
}

// Une inscription approuvée donne accès au fil de son organisme actuel.
// Seule l'équipe pédagogique partage le statut de lecture côté formateur.
export function scope(me: Actor, thread?: string): SQL {
  const student = me.role === "STUDENT";
  if (me.status !== "ACTIVE" || (!student && (me.role !== "PRO_ADMIN" || !me.orgId))) return sql`FALSE`;
  return sql`e.status = 'APPROVED' AND c.is_published = 1 AND u.status = 'ACTIVE' AND u.role = 'STUDENT'
    AND (e.payment_confirmed_at IS NOT NULL OR
      ROUND(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(c.content_json, '$.price')) + 0, 0)) <= 0)
    AND ${student ? sql`e.user_id = ${me.id} AND EXISTS (
      SELECT 1 FROM users teacher WHERE teacher.org_id = c.org_id AND teacher.role = 'PRO_ADMIN' AND teacher.status = 'ACTIVE'
    )` : sql`c.org_id = ${me.orgId}`}
    ${thread ? sql`AND e.id = ${thread}` : sql``}`;
}

export const roster = sql`enrollments e JOIN courses c ON c.id = e.course_id AND JSON_EXTRACT(c.content_json, '$._trashAt') IS NULL
  JOIN users u ON u.id = e.user_id JOIN organizations o ON o.id = c.org_id`;
export const match = sql`m.enrollment_id = e.id AND m.org_id = c.org_id`;

export function inbox(me: Actor, countOnly: boolean) {
  const incoming = me.role === "STUDENT" ? 0 : 1;
  if (countOnly) return sql`SELECT COUNT(*) AS unread FROM ${roster}
    JOIN course_messages m ON ${match} WHERE ${scope(me)} AND m.from_student = ${incoming} AND m.seen_at IS NULL`;
  return sql`SELECT e.id, c.id AS courseId, c.title, ${me.role === "STUDENT" ? sql`o.name` : sql`u.name`} AS contact,
    COALESCE(NULLIF(LEFT(lastMessage.body, 100), ''), f.file_name) AS preview, UNIX_TIMESTAMP(lastMessage.sent_at) AS sent,
    (SELECT COUNT(*) FROM course_messages m WHERE ${match} AND m.from_student = ${incoming} AND m.seen_at IS NULL) AS unread
    FROM ${roster} LEFT JOIN course_messages lastMessage ON lastMessage.id =
      (SELECT MAX(m.id) FROM course_messages m WHERE ${match})
    LEFT JOIN course_message_files f ON f.message_id = lastMessage.id
    WHERE ${scope(me)} ORDER BY lastMessage.id DESC, contact, c.title`;
}

export function history(me: Actor, thread: string, before: number) {
  return sql`SELECT m.id, m.sender_name AS author, m.body, m.lesson, UNIX_TIMESTAMP(m.sent_at) AS sent,
    f.file_name AS fileName, f.mime, f.bytes,
    m.from_student = ${me.role === "STUDENT" ? 1 : 0} AS mine, m.seen_at IS NOT NULL AS seen
    FROM ${roster} JOIN course_messages m ON ${match}
    LEFT JOIN course_message_files f ON f.message_id = m.id
    WHERE ${scope(me, thread)} AND m.id < ${before} ORDER BY m.id DESC LIMIT 51`;
}

export function attachment(me: Actor, thread: string, id: number) {
  return sql`SELECT f.file_name AS fileName, f.mime, f.data FROM ${roster}
    JOIN course_messages m ON ${match} JOIN course_message_files f ON f.message_id = m.id
    WHERE ${scope(me,thread)} AND m.id = ${id} LIMIT 1`;
}

export function send(me: Actor & { name: string }, thread: string, body: string, lesson: string | null) {
  return sql`INSERT INTO course_messages (enrollment_id, org_id, sender_name, from_student, body, lesson)
    SELECT e.id, c.org_id, ${me.name}, ${me.role === "STUDENT" ? 1 : 0}, ${body}, ${lesson}
    FROM ${roster} WHERE ${scope(me, thread)}`;
}

export function markRead(me: Actor, thread: string, through: number) {
  return sql`UPDATE course_messages AS m SET seen_at = CURRENT_TIMESTAMP
    WHERE m.enrollment_id = ${thread} AND EXISTS (SELECT 1 FROM ${roster} WHERE ${match} AND ${scope(me, thread)})
    AND m.from_student = ${me.role === "STUDENT" ? 0 : 1} AND m.id <= ${through} AND m.seen_at IS NULL`;
}
