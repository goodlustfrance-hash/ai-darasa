import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, requireUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// PATCH /api/admin/users/[id]
// Activation / désactivation d'un compte utilisateur.
// Body: { status: "ACTIVE" | "SUSPENDED" }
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

    const body = await req.json();
    const newStatus = body.status === "SUSPENDED" ? "SUSPENDED" : "ACTIVE";

    // L'Admin PRO ne peut modifier que les comptes de son organisation
    const [target] = await db
      .select({ id: schema.users.id, orgId: schema.users.orgId, role: schema.users.role })
      .from(schema.users)
      .where(eq(schema.users.id, params.id))
      .limit(1);

    if (!target) {
      return NextResponse.json({ error: "Utilisateur introuvable." }, { status: 404 });
    }

    if (me.role === "PRO_ADMIN" && target.orgId !== me.orgId) {
      return NextResponse.json({ error: "Cet utilisateur n'appartient pas à votre organisation." }, { status: 403 });
    }

    const [updated] = await db
      .update(schema.users)
      .set({ status: newStatus })
      .where(eq(schema.users.id, params.id))
      .returning({ id: schema.users.id, status: schema.users.status });

    return NextResponse.json({ ok: true, userId: updated.id, status: updated.status });
  } catch (e) {
    if (e instanceof AuthError) {
      return NextResponse.json({ error: e.message }, { status: 401 });
    }
    console.error("users PATCH error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}
