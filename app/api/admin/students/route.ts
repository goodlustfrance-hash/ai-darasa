import { NextResponse } from "next/server";
import { and, eq, ne } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, requireUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// GET /api/admin/students
// Retourne les étudiants de l'organisation courante (Admin PRO)
// ou de toute la plateforme (Super Admin), avec leurs inscriptions.
// ============================================================

export async function GET() {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    const me = await requireUser();

    if (me.role !== "SUPER_ADMIN" && me.role !== "PRO_ADMIN") {
      return NextResponse.json({ error: "Accès refusé." }, { status: 403 });
    }

    // Filtre par org si Admin PRO.
    //
    // Les comptes supprimés (anonymisés en « Compte supprimé ») sont exclus :
    // ils encombraient la liste du formateur et réapparaissaient à côté du
    // nouveau compte quand la personne se réinscrivait.
    const pasSupprime = ne(schema.users.status, "SUSPENDED");
    const whereClause =
      me.role === "PRO_ADMIN" && me.orgId
        ? and(eq(schema.users.role, "STUDENT"), eq(schema.users.orgId, me.orgId), pasSupprime)
        : and(eq(schema.users.role, "STUDENT"), pasSupprime);

    const [students, enrollmentRows] = await Promise.all([
      db
        .select({
          id: schema.users.id,
          orgId: schema.users.orgId,
          email: schema.users.email,
          name: schema.users.name,
          status: schema.users.status,
          createdAt: schema.users.createdAt,
          lastLoginAt: schema.users.lastLoginAt,
        })
        .from(schema.users)
        .where(whereClause),
      db
        .select({
          id: schema.enrollments.id,
          userId: schema.enrollments.userId,
          courseId: schema.enrollments.courseId,
          status: schema.enrollments.status,
          progressPercentage: schema.enrollments.progressPercentage,
          completed: schema.enrollments.completed,
          quizScore: schema.enrollments.quizScore,
          lastActiveAt: schema.enrollments.lastActiveAt,
        })
        .from(schema.enrollments),
    ]);

    // Indexe les inscriptions par étudiant
    const enrollByUser = new Map<string, typeof enrollmentRows>();
    for (const e of enrollmentRows) {
      const arr = enrollByUser.get(e.userId) ?? [];
      arr.push(e);
      enrollByUser.set(e.userId, arr);
    }

    const result = students.map((s) => ({
      id: s.id,
      org_id: s.orgId,
      email: s.email,
      name: s.name,
      status: s.status,
      created_at: s.createdAt,
      last_login_at: s.lastLoginAt,
      enrollments: (enrollByUser.get(s.id) ?? []).map((e) => ({
        id: e.id,
        course_id: e.courseId,
        progress: e.progressPercentage,
        completed: e.completed,
        quiz_score: e.quizScore,
        last_active: e.lastActiveAt ?? s.lastLoginAt ?? s.createdAt,
        status: e.status,
      })),
    }));

    return NextResponse.json({ students: result });
  } catch (e) {
    if (e instanceof AuthError) {
      return NextResponse.json({ error: e.message }, { status: 401 });
    }
    console.error("students GET error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}
