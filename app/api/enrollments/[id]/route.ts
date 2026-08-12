import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, requireUser } from "@/lib/auth";
import { emailAccesFormation } from "@/lib/email";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// PUT /api/enrollments/[id]
// L'Admin PRO (ou Super Admin) approuve ou refuse une inscription.
// Body: { status: "APPROVED" | "REVOKED" }
// ============================================================

export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    const me = await requireUser();

    if (me.role !== "PRO_ADMIN" && me.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Accès refusé." }, { status: 403 });
    }

    const body = await req.json();
    const newStatus = body.status === "REVOKED" ? "REVOKED" : "APPROVED";

    // La formation concernée est jointe pour vérifier l'organisation : sans
    // cela, n'importe quel Admin PRO pouvait ouvrir l'accès à un cours qui
    // n'était pas le sien.
    const [existing] = await db
      .select({
        id: schema.enrollments.id,
        orgId: schema.courses.orgId,
        courseTitle: schema.courses.title,
        studentEmail: schema.users.email,
        studentName: schema.users.name,
        amount: schema.enrollments.amount,
      })
      .from(schema.enrollments)
      .innerJoin(schema.courses, eq(schema.courses.id, schema.enrollments.courseId))
      .innerJoin(schema.users, eq(schema.users.id, schema.enrollments.userId))
      .where(eq(schema.enrollments.id, params.id))
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: "Inscription introuvable." }, { status: 404 });
    }
    if (me.role === "PRO_ADMIN" && me.orgId !== existing.orgId) {
      return NextResponse.json({ error: "Cette formation n'est pas la vôtre." }, { status: 403 });
    }

    await db
      .update(schema.enrollments)
      .set(
        newStatus === "APPROVED"
          ? {
              status: newStatus,
              grantedBy: me.id,
              grantedAt: new Date(),
              // Ouvrir une formation payante vaut constat du règlement :
              // c'est la trace qui manquait pour justifier l'accès plus tard.
              ...(existing.amount && existing.amount > 0
                ? { paymentConfirmedAt: new Date() }
                : {}),
            }
          : { status: newStatus }
      )
      .where(eq(schema.enrollments.id, params.id));

    if (newStatus === "APPROVED") {
      await emailAccesFormation({
        to: existing.studentEmail,
        name: existing.studentName ?? existing.studentEmail,
        courseTitle: existing.courseTitle,
      }).catch((err) => {
        console.error("[EMAIL] Échec email accès formation pour", existing.studentEmail, err);
      });
    }

    return NextResponse.json({ ok: true, enrollmentId: params.id, status: newStatus });
  } catch (e) {
    if (e instanceof AuthError) {
      return NextResponse.json({ error: e.message }, { status: 401 });
    }
    console.error("enrollments PUT error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}

// ============================================================
// PUT /api/enrollments/activate-user
// Active le compte d'un étudiant (statut PENDING → ACTIVE)
// ============================================================
export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    const me = await requireUser();
    if (me.role !== "PRO_ADMIN" && me.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Accès refusé." }, { status: 403 });
    }

    // params.id est ici l'userId, pas un enrollmentId
    const [existingUser] = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.id, params.id))
      .limit(1);

    if (!existingUser) {
      return NextResponse.json({ error: "Utilisateur introuvable." }, { status: 404 });
    }

    await db.update(schema.users).set({ status: "ACTIVE" }).where(eq(schema.users.id, params.id));

    return NextResponse.json({ ok: true, userId: params.id, status: "ACTIVE" });
  } catch (e) {
    if (e instanceof AuthError) {
      return NextResponse.json({ error: e.message }, { status: 401 });
    }
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}
