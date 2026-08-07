import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, requireUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// POST /api/enrollments
// L'étudiant connecté demande l'accès à un cours.
// Crée une inscription en statut PENDING — l'Admin PRO doit valider.
// ============================================================

export async function POST(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    const me = await requireUser();

    if (me.role !== "STUDENT") {
      return NextResponse.json({ error: "Seuls les étudiants peuvent demander l'accès à un cours." }, { status: 403 });
    }

    const body = await req.json();
    const courseId = String(body.courseId ?? "").trim();
    if (!courseId) {
      return NextResponse.json({ error: "courseId requis." }, { status: 400 });
    }

    // Vérifier que le cours existe et est publié
    const [course] = await db
      .select({ id: schema.courses.id, orgId: schema.courses.orgId, isPublished: schema.courses.isPublished })
      .from(schema.courses)
      .where(eq(schema.courses.id, courseId))
      .limit(1);

    if (!course) {
      return NextResponse.json({ error: "Cours introuvable." }, { status: 404 });
    }
    if (!course.isPublished) {
      return NextResponse.json({ error: "Ce cours n'est pas encore disponible." }, { status: 400 });
    }

    // Vérifier s'il existe déjà une inscription (n'importe quel statut)
    const [existing] = await db
      .select({ id: schema.enrollments.id, status: schema.enrollments.status })
      .from(schema.enrollments)
      .where(and(eq(schema.enrollments.userId, me.id), eq(schema.enrollments.courseId, courseId)))
      .limit(1);

    if (existing) {
      const label = existing.status === "APPROVED" ? "déjà inscrit" : "demande déjà envoyée";
      return NextResponse.json({ ok: true, status: existing.status, message: `Vous êtes ${label} à ce cours.` });
    }

    // Créer l'inscription en PENDING
    const [created] = await db
      .insert(schema.enrollments)
      .values({
        userId: me.id,
        courseId,
        status: "PENDING",
        progressPercentage: 0,
        completed: false,
      })
      .returning({ id: schema.enrollments.id });

    return NextResponse.json({
      ok: true,
      enrollmentId: created.id,
      status: "PENDING",
      message: "Demande d'inscription envoyée. Votre formateur doit valider l'accès.",
    });
  } catch (e) {
    if (e instanceof AuthError) {
      return NextResponse.json({ error: "Session expirée — reconnectez-vous." }, { status: 401 });
    }
    console.error("enrollments POST error:", e);
    return NextResponse.json({ error: "Erreur lors de la demande d'inscription." }, { status: 500 });
  }
}
