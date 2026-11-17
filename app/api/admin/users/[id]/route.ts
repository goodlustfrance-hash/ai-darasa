import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { effacerEnvois } from "@/lib/db/exercices";
import { AuthError, audit, requireSuperAdmin, requireUser } from "@/lib/auth";
import { messageQuotaAdmins, quotaAdmins } from "@/lib/quota-formations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// PATCH /api/admin/users/[id]
// Activation / désactivation d'un compte utilisateur.
// Body: { status: "ACTIVE" | "SUSPENDED" }
// ============================================================

// ============================================================
// PUT /api/admin/users/[id] — modification d'un compte (Super Admin)
// DELETE /api/admin/users/[id] — suppression définitive (Super Admin)
//
// La table des comptes proposait « Modifier » et « Supprimer » : les deux
// n'agissaient que sur le navigateur. Le compte réapparaissait au
// rafraîchissement, et rien n'avait bougé pour les autres.
// ============================================================

const ROLES = ["SUPER_ADMIN", "PRO_ADMIN", "STUDENT"] as const;

export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    const me = await requireSuperAdmin();
    const body = await req.json();

    const [cible] = await db
      .select({
        id: schema.users.id,
        email: schema.users.email,
        role: schema.users.role,
        orgId: schema.users.orgId,
      })
      .from(schema.users)
      .where(eq(schema.users.id, params.id))
      .limit(1);
    if (!cible) {
      return NextResponse.json({ error: "Compte introuvable." }, { status: 404 });
    }

    const patch: Record<string, unknown> = {};
    if (typeof body.name === "string" && body.name.trim()) {
      patch.name = body.name.trim().slice(0, 120);
    }
    if (typeof body.email === "string" && body.email.trim()) {
      const email = body.email.trim().toLowerCase().slice(0, 255);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
        return NextResponse.json({ error: "Adresse email invalide." }, { status: 400 });
      }
      if (email !== cible.email) {
        const [collision] = await db
          .select({ id: schema.users.id })
          .from(schema.users)
          .where(eq(schema.users.email, email))
          .limit(1);
        if (collision) {
          return NextResponse.json(
            { error: "Un autre compte utilise déjà cette adresse." },
            { status: 409 }
          );
        }
      }
      patch.email = email;
    }
    if (ROLES.includes(body.role)) patch.role = body.role;
    if ("org_id" in body) patch.orgId = String(body.org_id ?? "").trim() || null;

    if (Object.keys(patch).length === 0) {
      return NextResponse.json({ error: "Rien à enregistrer." }, { status: 400 });
    }

    // Même plafond que pour la création : promouvoir un étudiant en Admin PRO,
    // ou déplacer un administrateur d'une organisation vers une autre, occupe
    // une place. Sans ce contrôle, la limite se contournait par la modification
    // au lieu de la création.
    const roleApres = (patch.role as string) ?? cible.role;
    const orgApres = ("org_id" in body ? (patch.orgId as string | null) : cible.orgId) ?? null;
    const dejaEnPlace = cible.role === "PRO_ADMIN" && cible.orgId === orgApres;

    if (roleApres === "PRO_ADMIN" && orgApres && !dejaEnPlace) {
      const q = await quotaAdmins(orgApres);
      if (q.reste !== null && q.reste <= 0) {
        const [org] = await db
          .select({ name: schema.organizations.name })
          .from(schema.organizations)
          .where(eq(schema.organizations.id, orgApres))
          .limit(1);
        return NextResponse.json(
          { error: messageQuotaAdmins(q, org?.name), quota: q },
          { status: 402 }
        );
      }
    }

    await db.update(schema.users).set(patch).where(eq(schema.users.id, params.id));
    await audit(me.id, "user.updated", "user", params.id, { champs: Object.keys(patch) });

    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof AuthError) {
      return NextResponse.json({ error: e.message }, { status: 401 });
    }
    console.error("users PUT error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    const me = await requireSuperAdmin();
    if (me.id === params.id) {
      return NextResponse.json(
        { error: "Vous ne pouvez pas supprimer votre propre compte." },
        { status: 400 }
      );
    }

    const [cible] = await db
      .select({ id: schema.users.id, email: schema.users.email })
      .from(schema.users)
      .where(eq(schema.users.id, params.id))
      .limit(1);
    if (!cible) {
      return NextResponse.json({ error: "Compte introuvable." }, { status: 404 });
    }

    // Les lignes rattachées partent d'abord ; celles qui doivent survivre —
    // cours créés, journal d'audit — perdent seulement leur lien.
    await db.delete(schema.enrollments).where(eq(schema.enrollments.userId, params.id));
    await db.delete(schema.certificates).where(eq(schema.certificates.userId, params.id));
    await effacerEnvois(db, { userId: params.id });
    await db.delete(schema.sessions).where(eq(schema.sessions.userId, params.id));
    await db.update(schema.auditLog).set({ actorId: null }).where(eq(schema.auditLog.actorId, params.id));
    await db.update(schema.courses).set({ createdBy: null }).where(eq(schema.courses.createdBy, params.id));
    await db.delete(schema.users).where(eq(schema.users.id, params.id));

    await audit(me.id, "user.deleted", "user", params.id, { email: cible.email });

    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof AuthError) {
      return NextResponse.json({ error: e.message }, { status: 401 });
    }
    console.error("users DELETE error:", e);
    return NextResponse.json({ error: "Suppression impossible." }, { status: 500 });
  }
}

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

    await db.update(schema.users).set({ status: newStatus }).where(eq(schema.users.id, params.id));

    return NextResponse.json({ ok: true, userId: params.id, status: newStatus });
  } catch (e) {
    if (e instanceof AuthError) {
      return NextResponse.json({ error: e.message }, { status: 401 });
    }
    console.error("users PATCH error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}
