import { and, eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { getDb, schema } from "@/lib/db";
import { accesAuCours, ligneVersCours } from "@/lib/db/acces-cours";
import { emailQuestionFormateur } from "@/lib/email";
import { rateLimit } from "@/lib/rate-limit";

export async function POST(req: Request) {
  const erreur = (status: number) => new Response(null, { status });
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json") return erreur(415);
  if (Number(req.headers.get("content-length")) > 16000) return erreur(413);
  const body = await req.json().catch(() => null);
  const { courseId, lessonId, message } = body ?? {};
  if (typeof courseId !== "string" || typeof lessonId !== "string" ||
      typeof message !== "string" || !message.trim() || message.length > 2000) return erreur(400);

  try {
    const me = await getCurrentUser();
    if (!me || me.role !== "STUDENT" || me.status !== "ACTIVE") return erreur(403);
    if (!rateLimit("contact-formateur:" + me.id, 6, 3600000)) return erreur(429);
    const db = getDb();
    if (!db) return erreur(503);
    const [row] = await db.select().from(schema.courses).where(eq(schema.courses.id, courseId)).limit(1);
    if (!row || !(await accesAuCours(me, row)).ok) return erreur(404);
    const cours = ligneVersCours(row);
    const lecon = cours.modules.flatMap(m => m.lessons).find(l => l.id === lessonId);
    if (!lecon) return erreur(404);

    // Le navigateur ne fournit ni le destinataire ni l'adresse de réponse.
    const u = schema.users;
    const equipe = await db.select({ id: u.id, email: u.email }).from(u).where(and(
      eq(u.orgId, row.orgId), eq(u.role, "PRO_ADMIN"), eq(u.status, "ACTIVE")
    ));
    const auteur = equipe.find(p => p.id === row.createdBy);
    let adresse = auteur?.email;
    if (!adresse) {
      const [org] = await db.select({ email: schema.organizations.contactEmail })
        .from(schema.organizations).where(eq(schema.organizations.id, row.orgId)).limit(1);
      adresse = org?.email || equipe[0]?.email;
    }
    if (!adresse || !/^[^\s,;<>@]+@[^\s,;<>@]+$/.test(adresse)) return erreur(503);
    await emailQuestionFormateur(adresse, me.email, cours.title, lecon.title, message.trim());
    return new Response(null, { status: 204 });
  } catch {
    return erreur(503);
  }
}
