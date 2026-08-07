import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, requireUser } from "@/lib/auth";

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

    const [updated] = await db
      .update(schema.enrollments)
      .set({ status: newStatus })
      .where(eq(schema.enrollments.id, params.id))
      .returning({ id: schema.enrollments.id, status: schema.enrollments.status });

    if (!updated) {
      return NextResponse.json({ error: "Inscription introuvable." }, { status: 404 });
    }

    return NextResponse.json({ ok: true, enrollmentId: updated.id, status: updated.status });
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
    const [updated] = await db
      .update(schema.users)
      .set({ status: "ACTIVE" })
      .where(eq(schema.users.id, params.id))
      .returning({ id: schema.users.id, status: schema.users.status });

    if (!updated) {
      return NextResponse.json({ error: "Utilisateur introuvable." }, { status: 404 });
    }

    return NextResponse.json({ ok: true, userId: updated.id, status: updated.status });
  } catch (e) {
    if (e instanceof AuthError) {
      return NextResponse.json({ error: e.message }, { status: 401 });
    }
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}
