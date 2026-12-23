import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { ligneVersCours } from "@/lib/db/acces-cours";
import { attachment, ensureMessages, history, inbox, markRead, send } from "@/lib/db/messages";
import { inspectFile, serveFile } from "@/lib/db/message-files";
import { MAX_FILE } from "@/lib/message-files";
import { rateLimit } from "@/lib/rate-limit";
import { notifyMessage } from "@/lib/push";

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
      if (params.has("file")) {
        const id = Number(params.get("file"));
        if (!valid(thread) || !Number.isSafeInteger(id) || id < 1) return empty(400);
        const [rows] = await db.execute(attachment(me,thread,id));
        const file = (rows as unknown as {fileName:string; mime:string; data:Buffer}[])[0];
        if (!file) return empty(404);
        return serveFile(file,req.headers.get("range"),params.has("download"));
      }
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
    const type = req.headers.get("content-type")?.split(";")[0];
    const length = Number(req.headers.get("content-length"));
    let file: ReturnType<typeof inspectFile> = null;
    let payload;
    if (type === "multipart/form-data" && req.method === "POST") {
      if (req.headers.get("x-darasa-upload") !== "1") return empty(403);
      if (!length || length > MAX_FILE + 32768) return empty(413);
      if (!rateLimit("message-files:"+me.id, 20, 600000)) return empty(429);
      const form = await req.formData().catch(()=>null);
      const item = form?.get("file");
      if (!form || !item || typeof item === "string" || form.getAll("file").length !== 1) return empty(400);
      if (item.size > MAX_FILE) return empty(413);
      file = inspectFile(item.name,Buffer.from(await item.arrayBuffer()));
      if (!file) return empty(415);
      payload = {thread:form.get("thread"),body:form.get("body") ?? "",lessonId:form.get("lessonId")};
    } else {
      if (type !== "application/json") return empty(415);
      if (length > 20000) return empty(413);
      payload = await req.json().catch(() => null);
    }
    const { thread, body, lessonId, through } = payload ?? {};
    if (!valid(thread)) return empty(400);
    if (req.method === "PATCH") {
      if (!Number.isSafeInteger(through) || through < 1) return empty(400);
      await db.execute(markRead(me, thread, through));
      return empty(204);
    }
    if (typeof body !== "string" || (!body.trim() && !file) || body.length > 2000) return empty(400);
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
    const insert = send(me, thread, body.trim(), lesson);
    let messageId: number;
    if (file) {
      const content = file;
      messageId = await db.transaction(async tx => {
        const [result] = await tx.execute(insert);
        if (!result.affectedRows) return 0;
        await tx.insert(schema.courseMessageFiles).values({messageId:result.insertId,...content});
        return result.insertId;
      });
    } else {
      const [result] = await db.execute(insert);
      messageId = result.affectedRows ? result.insertId : 0;
    }
    if (!messageId) return empty(404);
    // Le serveur PM2 reste actif après la réponse. Un incident push ne
    // doit ni ralentir l'envoi ni provoquer une seconde insertion.
    void notifyMessage(db,messageId);
    return empty(204);
  } catch {
    return empty(503);
  }
}
export { handle as GET, handle as POST, handle as PATCH };
