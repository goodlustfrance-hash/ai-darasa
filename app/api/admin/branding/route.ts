import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, audit, requireProAdmin } from "@/lib/auth";
import { ecrireDomaines, lireDomaines } from "@/lib/domaines-embed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// Marque blanche de l'organisation.
//
// Elle ne vivait que dans le localStorage du navigateur : le logo et les
// couleurs choisis par l'Admin PRO n'atteignaient donc ni la fiche
// partagée, ni le catalogue public, ni ses étudiants. Ils sont désormais
// enregistrés sur la ligne `organizations`, d'où tout le monde les lit.
// ============================================================

const COULEUR = /^#[0-9a-f]{6}$/i;

/** L'URL du logo doit rester courte : la colonne plafonne à 65 535 octets. */
const LOGO_MAX = 60_000;

export async function GET() {
  if (!isDbConfigured()) return NextResponse.json({ branding: null });

  try {
    const me = await requireProAdmin();
    if (!me.orgId) return NextResponse.json({ branding: null });

    const [org] = await getDb()!
      .select({
        name: schema.organizations.name,
        logoUrl: schema.organizations.logoUrl,
        primaryColor: schema.organizations.primaryColor,
        secondaryColor: schema.organizations.secondaryColor,
        domain: schema.organizations.domain,
        address: schema.organizations.address,
        country: schema.organizations.country,
        phone: schema.organizations.phone,
        contactEmail: schema.organizations.contactEmail,
      })
      .from(schema.organizations)
      .where(eq(schema.organizations.id, me.orgId))
      .limit(1);

    if (!org) return NextResponse.json({ branding: null });

    return NextResponse.json({
      branding: {
        name: org.name,
        logoUrl: org.logoUrl,
        primaryColor: org.primaryColor,
        secondaryColor: org.secondaryColor,
        domain: org.domain ?? "",
        address: org.address ?? "",
        country: org.country ?? "",
        phone: org.phone ?? "",
        contactEmail: org.contactEmail ?? "",
      },
    });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ branding: null });
    console.error("branding GET error:", e);
    return NextResponse.json({ branding: null });
  }
}

export async function PUT(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }

  try {
    const me = await requireProAdmin();
    if (!me.orgId) {
      return NextResponse.json({ error: "Aucune organisation associée à ce compte." }, { status: 400 });
    }

    const body = await req.json();
    const patch: Record<string, string | null> = {};

    if (typeof body.name === "string" && body.name.trim()) {
      patch.name = body.name.trim().slice(0, 120);
    }
    if (typeof body.logoUrl === "string" || body.logoUrl === null) {
      const logo = typeof body.logoUrl === "string" ? body.logoUrl.trim() : "";
      if (logo.length > LOGO_MAX) {
        return NextResponse.json(
          { error: "Logo trop lourd. Importez-le comme fichier plutôt que de coller une image encodée." },
          { status: 413 }
        );
      }
      patch.logoUrl = logo || null;
    }
    if (typeof body.primaryColor === "string" && COULEUR.test(body.primaryColor)) {
      patch.primaryColor = body.primaryColor;
    }
    if (typeof body.secondaryColor === "string" && COULEUR.test(body.secondaryColor)) {
      patch.secondaryColor = body.secondaryColor;
    }
    if (typeof body.domain === "string") {
      // Les domaines sont lus, nettoyés et réécrits sous leur forme
      // canonique : « https://www.Acme.fr/ » devient « acme.fr ». Une saisie
      // incompréhensible est REFUSÉE et non écartée — enregistrée telle
      // quelle, elle ne correspondrait à aucun site, l'intégration resterait
      // muette et rien ne dirait pourquoi.
      const { domaines, invalides } = lireDomaines(body.domain.slice(0, 1_000));
      if (invalides.length) {
        return NextResponse.json(
          {
            error: `Domaine non reconnu : « ${invalides[0]} ». Écrivez le nom du site seul, par exemple acme.fr — plusieurs sites se séparent par une virgule.`,
          },
          { status: 400 }
        );
      }
      patch.domain = domaines.length ? ecrireDomaines(domaines) : null;
    }
    // Adresse et pays sont exigés dès lors qu'ils sont envoyés : ils
    // figurent sur les attestations et les factures de l'organisme. Les
    // vider n'est donc pas permis.
    if (typeof body.address === "string") {
      const adresse = body.address.trim().slice(0, 400);
      if (!adresse) {
        return NextResponse.json({ error: "L'adresse est obligatoire." }, { status: 400 });
      }
      patch.address = adresse;
    }
    if (typeof body.country === "string") {
      const pays = body.country.trim().slice(0, 80);
      if (!pays) {
        return NextResponse.json({ error: "Le pays est obligatoire." }, { status: 400 });
      }
      patch.country = pays;
    }
    if (typeof body.phone === "string") {
      patch.phone = body.phone.trim().slice(0, 40) || null;
    }
    if (typeof body.contactEmail === "string") {
      const adresse = body.contactEmail.trim().toLowerCase().slice(0, 255);
      if (adresse && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(adresse)) {
        return NextResponse.json({ error: "Adresse email de contact invalide." }, { status: 400 });
      }
      patch.contactEmail = adresse || null;
    }

    if (Object.keys(patch).length === 0) {
      return NextResponse.json({ error: "Rien à enregistrer." }, { status: 400 });
    }

    await getDb()!
      .update(schema.organizations)
      .set(patch)
      .where(eq(schema.organizations.id, me.orgId));

    await audit(me.id, "branding.updated", "organization", me.orgId, {
      champs: Object.keys(patch),
    });

    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("branding PUT error:", e);
    return NextResponse.json({ error: "Enregistrement impossible." }, { status: 500 });
  }
}
