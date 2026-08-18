import { NextResponse } from "next/server";
import { and, eq, inArray, ne } from "drizzle-orm";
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
    // Le Super Admin voyait les seuls étudiants : les comptes des formateurs
    // n'apparaissaient nulle part, et le bouton « Ouvrir » — qui permet
    // d'aller voir leur espace — n'avait donc aucune ligne où se poser.
    // Un Admin PRO, lui, ne voit que ses étudiants : les autres
    // administrateurs ne le regardent pas.
    const whereClause =
      me.role === "PRO_ADMIN" && me.orgId
        ? and(eq(schema.users.role, "STUDENT"), eq(schema.users.orgId, me.orgId), pasSupprime)
        : and(inArray(schema.users.role, ["STUDENT", "PRO_ADMIN"]), pasSupprime);

    const [students, enrollmentRows] = await Promise.all([
      // Le nom de l'organisation est joint ici : la colonne « Organisation »
      // affichait « — » parce que le front comparait l'identifiant réel à une
      // liste d'organisations de démonstration issue du navigateur.
      db
        .select({
          id: schema.users.id,
          orgId: schema.users.orgId,
          orgName: schema.organizations.name,
          email: schema.users.email,
          name: schema.users.name,
          status: schema.users.status,
          role: schema.users.role,
          createdAt: schema.users.createdAt,
          lastLoginAt: schema.users.lastLoginAt,
        })
        .from(schema.users)
        .leftJoin(schema.organizations, eq(schema.organizations.id, schema.users.orgId))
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
          quizCorrect: schema.enrollments.quizCorrect,
          quizTotal: schema.enrollments.quizTotal,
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
      org_name: s.orgName ?? null,
      email: s.email,
      name: s.name,
      status: s.status,
      role: s.role,
      created_at: s.createdAt,
      last_login_at: s.lastLoginAt,
      enrollments: (enrollByUser.get(s.id) ?? []).map((e) => ({
        id: e.id,
        course_id: e.courseId,
        progress: e.progressPercentage,
        completed: e.completed,
        quiz_score: e.quizScore,
        quiz_correct: e.quizCorrect,
        quiz_total: e.quizTotal,
        // Ni la dernière connexion ni la date de création ne sont une
        // activité DANS le cours : les substituer faisait passer pour
        // assidu un étudiant qui ne l'avait jamais ouvert.
        last_active: e.lastActiveAt ?? null,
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
