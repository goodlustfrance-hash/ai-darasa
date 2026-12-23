import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { ligneVersCours } from "@/lib/db/acces-cours";
import { ensureMessages, history, inbox, markRead, send } from "@/lib/db/messages";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
const empty = (status: number) => new Response(null, { status });
const json = (data: unknown) => Response.json(data, {headers: {"Cache-Control": "private, no-store"}});
const valid = (id: unknown): id is string => typeof id === "string" && /^[\w-]{1,36}$/.test(id);

async function handle(req: Request) {
  try {
    const me = await getCurrentUser();
    if (!me || me.status !== "ACTIVE" || (me.role !== "STUDENT" && (me.role !== "PRO_ADMIN" || !me.orgId))) return empty(403);
    const db = getDb();
    if (!db) return empty(503);
    await ensureMessages(db);
    if (req.method === "GET") {
      const params = new URL(req.url).searchParams;
      const thread = params.get("thread");
      if (!thread) {
        const [rows] = await db.execute(inbox(me, params.has("count")));
        return json(rows);
      }
      const before = Number(params.get("before") ?? 4294967296);
      if (!valid(thread) || !Number.isSafeInteger(before) || before < 1) return empty(400);
      const [rows] = await db.execute(history(me, thread, before));
      if (!Array.isArray(rows)) return empty(503);
      return json({ more: rows.length > 50, items: rows.slice(0, 50).reverse() });
    }
    if (req.headers.get("content-type")?.split(";")[0] !== "application/json") return empty(415);
    if (Number(req.headers.get("content-length")) > 20000) return empty(413);
    const { thread, body, lessonId, through } = await req.json().catch(() => null) ?? {};
    if (!valid(thread)) return empty(400);
    if (req.method === "PATCH") {
      if (!Number.isSafeInteger(through) || through < 1) return empty(400);
      await db.execute(markRead(me, thread, through));
      return empty(204);
    }
    if (typeof body !== "string" || !body.trim() || body.length > 2000) return empty(400);
    if (!rateLimit("messages:" + me.id, 30, 60000)) return empty(429);
    let lesson: string | null = null;
    if (lessonId) {
      if (me.role !== "STUDENT" || typeof lessonId !== "string") return empty(400);
      const { courses, enrollments } = schema;
      const [row] = await db.select({ course: courses, student: enrollments.userId }).from(enrollments)
        .innerJoin(courses, eq(courses.id, enrollments.courseId)).where(eq(enrollments.id, thread));
      if (!row || row.student !== me.id) return empty(404);
      lesson = ligneVersCours(row.course).modules.flatMap(m => m.lessons).find(l => l.id === lessonId)?.title ?? null;
      if (!lesson) return empty(400);
    }
    const [result] = await db.execute(send(me, thread, body.trim(), lesson));
    return empty(result.affectedRows ? 204 : 404);
  } catch {
    return empty(503);
  }
}
export { handle as GET, handle as POST, handle as PATCH };
