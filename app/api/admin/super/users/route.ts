import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, audit, hashPassword, requireSuperAdmin } from "@/lib/auth";
import { messageQuotaAdmins, quotaAdmins } from "@/lib/quota-formations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// POST /api/admin/super/users
//
// Création directe d'un compte par le Super Admin — pour mettre en place un
// jeu d'essai sans passer par l'inscription et la validation.
//
// Le formulaire « Nouveau compte » n'écrivait que dans le navigateur : le
// compte disparaissait au premier rafraîchissement et n'existait pour
// personne d'autre. Il crée maintenant une vraie ligne, active d'emblée.
//
// Le mot de passe est retourné UNE fois, en clair, dans la réponse : c'est
// le seul moment où il est lisible, la base ne gardant qu'une empreinte.
// ============================================================

const ROLES = ["SUPER_ADMIN", "PRO_ADMIN", "STUDENT"] as const;

/** Mot de passe conforme à la politique : 10 signes, majuscule, minuscule, chiffre. */
function motDePasseAleatoire(): string {
  const min = "abcdefghijkmnopqrstuvwxyz";
  const maj = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const num = "23456789";
  const tout = min + maj + num;
  const tirer = (source: string) => source[Math.floor(Math.random() * source.length)];
  const corps = Array.from({ length: 9 }, () => tirer(tout)).join("");
  return `${tirer(maj)}${corps}${tirer(num)}`;
}

export async function POST(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    const me = await requireSuperAdmin();

    const body = await req.json();
    const name = String(body.name ?? "").trim().slice(0, 120);
    const email = String(body.email ?? "").trim().toLowerCase().slice(0, 255);
    const role = ROLES.includes(body.role) ? (body.role as (typeof ROLES)[number]) : "STUDENT";
    const orgId = String(body.org_id ?? "").trim() || null;
    const motDePasse = String(body.password ?? "").trim() || motDePasseAleatoire();

    if (!name || !email) {
      return NextResponse.json({ error: "Nom et email obligatoires." }, { status: 400 });
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return NextResponse.json({ error: "Adresse email invalide." }, { status: 400 });
    }

    const [existe] = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.email, email))
      .limit(1);
    if (existe) {
      return NextResponse.json(
        { error: "Un compte existe déjà avec cette adresse email." },
        { status: 409 }
      );
    }

    // Un Admin PRO sans organisation n'aurait accès à rien : la vérification
    // évite de créer un compte inutilisable qu'il faudrait ensuite débusquer.
    if (orgId) {
      const [org] = await db
        .select({ id: schema.organizations.id, name: schema.organizations.name })
        .from(schema.organizations)
        .where(eq(schema.organizations.id, orgId))
        .limit(1);
      if (!org) {
        return NextResponse.json({ error: "Organisation inconnue." }, { status: 404 });
      }

      // Le nombre de comptes administrateurs est annoncé par chaque formule.
      // Rien ne le vérifiait : une organisation à 29 €, qui a droit à un seul
      // compte, pouvait en recevoir trente. Le Super Admin n'est pas dispensé
      // du contrôle — c'est lui qui décide du plafond, et il peut le relever
      // d'un geste depuis la fiche du client.
      if (role === "PRO_ADMIN") {
        const q = await quotaAdmins(orgId);
        if (q.reste !== null && q.reste <= 0) {
          return NextResponse.json(
            { error: messageQuotaAdmins(q, org.name), quota: q },
            { status: 402 }
          );
        }
      }
    } else if (role === "PRO_ADMIN") {
      return NextResponse.json(
        { error: "Un Admin PRO doit être rattaché à une organisation." },
        { status: 400 }
      );
    }

    const userId = crypto.randomUUID();
    await db.insert(schema.users).values({
      id: userId,
      email,
      name,
      passwordHash: await hashPassword(motDePasse),
      role,
      // Créé par le Super Admin : il n'y a personne d'autre à consulter.
      status: "ACTIVE",
      orgId,
      permissions: [],
      approvedBy: me.id,
      approvedAt: new Date(),
    });

    await audit(me.id, "user.created", "user", userId, { role, orgId });

    return NextResponse.json({
      ok: true,
      user: { id: userId, name, email, role, org_id: orgId },
      // Affiché une seule fois côté client — impossible à retrouver ensuite.
      password: motDePasse,
    });
  } catch (e) {
    if (e instanceof AuthError) {
      return NextResponse.json({ error: e.message }, { status: 401 });
    }
    console.error("super/users POST error:", e);
    return NextResponse.json({ error: "Création impossible." }, { status: 500 });
  }
}
