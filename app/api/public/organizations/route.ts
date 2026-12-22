import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { domainesActifs } from "@/lib/domaines-formateurs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// GET /api/public/organizations
//
// Organisations actives, sans authentification : uniquement le nom et le
// code d'inscription (slug), rien d'autre.
//
// Raison d'être : le formulaire d'inscription réclamait un « code de votre
// organisation » que personne ne pouvait connaître avant d'être en contact
// avec un formateur. Le candidat choisit désormais son organisation dans
// cette liste — le code est renseigné pour lui.
// ============================================================

export async function GET() {
  if (!isDbConfigured()) {
    return NextResponse.json({ organizations: [] });
  }

  try {
    const rows = await getDb()!
      .select({
        name: schema.organizations.name,
        slug: schema.organizations.slug,
      })
      .from(schema.organizations)
      .where(eq(schema.organizations.status, "ACTIVE"))
      .orderBy(asc(schema.organizations.slug));

    const actifs = domainesActifs();
    return NextResponse.json({
      organizations: rows.map(o => ({ ...o, domaine_actif: actifs.has(o.slug) })),
    });
  } catch (e) {
    console.error("public organizations GET error:", e);
    return NextResponse.json({ organizations: [] });
  }
}
