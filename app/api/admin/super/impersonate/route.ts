import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import {
  AuthError,
  audit,
  debuterConsultation,
  finirConsultation,
  getCurrentUser,
  requireSuperAdmin,
  superAdminEnConsultation,
} from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// Consultation d'un compte par le Super Admin.
//
// POST   : ouvrir le compte d'un Admin PRO ou d'un étudiant.
// DELETE : revenir à son propre compte.
// GET    : la consultation est-elle en cours, et de quel compte ?
//
// Aucun mot de passe n'est lu ni contourné : la session du Super Admin est
// mise de côté, une session au nom de la cible est ouverte, et les deux
// bascules sont écrites au journal d'audit.
// ============================================================

export async function GET() {
  if (!isDbConfigured()) return NextResponse.json({ consultation: null });
  try {
    const superAdmin = await superAdminEnConsultation();
    if (!superAdmin) return NextResponse.json({ consultation: null });

    const cible = await getCurrentUser();
    return NextResponse.json({
      consultation: {
        super_admin: superAdmin.name || superAdmin.email,
        compte: cible ? cible.name || cible.email : "compte inconnu",
        role: cible?.role ?? null,
      },
    });
  } catch {
    return NextResponse.json({ consultation: null });
  }
}

export async function POST(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  try {
    const me = await requireSuperAdmin();
    const body = await req.json();
    const cibleId = String(body.user_id ?? "");
    if (!cibleId) return NextResponse.json({ error: "Compte manquant." }, { status: 400 });
    if (cibleId === me.id) {
      return NextResponse.json({ error: "C'est déjà votre compte." }, { status: 400 });
    }

    const [cible] = await getDb()!
      .select({
        id: schema.users.id,
        name: schema.users.name,
        email: schema.users.email,
        role: schema.users.role,
        status: schema.users.status,
      })
      .from(schema.users)
      .where(eq(schema.users.id, cibleId))
      .limit(1);

    if (!cible) return NextResponse.json({ error: "Compte introuvable." }, { status: 404 });
    // Un autre Super Admin n'a pas à être consulté : ses écrans sont déjà
    // les mêmes, et l'ouvrir n'apporterait qu'un risque.
    if (cible.role === "SUPER_ADMIN") {
      return NextResponse.json(
        { error: "Les comptes Super Admin ne se consultent pas." },
        { status: 403 }
      );
    }
    if (cible.status !== "ACTIVE") {
      return NextResponse.json(
        { error: "Ce compte n'est pas actif : validez-le d'abord." },
        { status: 409 }
      );
    }

    await audit(me.id, "user.impersonated", "user", cible.id, {
      email: cible.email,
      role: cible.role,
    });
    await debuterConsultation(cible.id);

    return NextResponse.json({
      ok: true,
      // Le formateur et l'étudiant n'ont pas le même point d'entrée.
      redirect: cible.role === "STUDENT" ? "/student" : "/admin-pro",
      name: cible.name || cible.email,
    });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("impersonate POST error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}

export async function DELETE() {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  try {
    const consulte = await getCurrentUser();
    const superAdmin = await superAdminEnConsultation();
    const rendu = await finirConsultation();
    if (!rendu) {
      return NextResponse.json({ error: "Aucune consultation en cours." }, { status: 400 });
    }
    if (superAdmin && consulte) {
      await audit(superAdmin.id, "user.impersonation_ended", "user", consulte.id, {});
    }
    return NextResponse.json({ ok: true, redirect: "/admin-super" });
  } catch (e) {
    console.error("impersonate DELETE error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}
