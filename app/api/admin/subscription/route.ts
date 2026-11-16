import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, audit, requireProAdmin } from "@/lib/auth";
import { formaterMontant, montant, planParId, type Devise, type Periode } from "@/lib/plans";
import { catalogueServeur } from "@/lib/plans-server";
import { emailAbonnementRecu, emailDemandeAbonnement } from "@/lib/email";
import { destinatairesOrg } from "@/lib/org-contacts";
import { stripeConfigured } from "@/lib/stripe";

const LIBELLE_PERIODE: Record<Periode, string> = {
  monthly: "Mensuel",
  yearly: "Annuel",
  lifetime: "Licence à vie",
};

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// Abonnement de l'organisation connectée.
//
// GET  : l'abonnement en cours et l'historique.
// POST : souscrire — la ligne naît en PENDING. Aucun encaissement n'a lieu
//        ici : le montant est celui du catalogue, jamais celui envoyé par le
//        navigateur, et c'est le Super Admin qui active après réception.
// ============================================================

const PERIODES: Periode[] = ["monthly", "yearly", "lifetime"];
const DEVISES: Devise[] = ["EUR", "USD", "XOF"];
const MOYENS = ["transfer", "mobile_money", "card", "paypal"];

export async function GET() {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  try {
    const me = await requireProAdmin();
    if (!me.orgId) return NextResponse.json({ subscription: null, history: [] });

    const rows = await getDb()!
      .select()
      .from(schema.subscriptions)
      .where(eq(schema.subscriptions.orgId, me.orgId))
      .orderBy(desc(schema.subscriptions.createdAt));

    return NextResponse.json({
      stripeEnabled: stripeConfigured(),
      subscription: rows.find((r) => r.status === "ACTIVE" && !estExpire(r)) ?? null,
      pending: rows.find((r) => r.status === "PENDING") ?? null,
      history: rows,
    });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("subscription GET error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}

function estExpire(r: typeof schema.subscriptions.$inferSelect): boolean {
  return r.expiresAt != null && r.expiresAt.getTime() < Date.now();
}

/**
 * PATCH : moyen de règlement d'une demande déjà en attente.
 *
 * Une organisation qui a choisi sa formule à l'inscription se retrouvait
 * devant une demande figée : la grille était verrouillée — une seule demande
 * à la fois — et rien ne permettait d'indiquer comment elle payait. Ni la
 * formule ni le montant ne bougent ici.
 */
export async function PATCH(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  try {
    const me = await requireProAdmin();
    if (!me.orgId) {
      return NextResponse.json({ error: "Aucune organisation associée." }, { status: 400 });
    }

    const body = await req.json();
    const moyen = String(body.method ?? "");
    if (!MOYENS.includes(moyen)) {
      return NextResponse.json({ error: "Moyen de paiement inconnu." }, { status: 400 });
    }

    const db = getDb()!;
    const [enAttente] = await db
      .select({ id: schema.subscriptions.id })
      .from(schema.subscriptions)
      .where(
        and(
          eq(schema.subscriptions.orgId, me.orgId),
          eq(schema.subscriptions.status, "PENDING")
        )
      )
      .limit(1);
    if (!enAttente) {
      return NextResponse.json({ error: "Aucune demande en attente." }, { status: 404 });
    }

    if (stripeConfigured()) {
      const [payment] = await db.select().from(schema.stripePayments).where(eq(schema.stripePayments.targetId, enAttente.id)).limit(1);
      if (payment?.sessionId) return NextResponse.json({ error: "Un paiement Stripe existe déjà pour cette demande. Reprenez-le depuis le bouton de paiement." }, { status: 409 });
    }

    await db
      .update(schema.subscriptions)
      .set({
        method: moyen,
        reference: typeof body.reference === "string" ? body.reference.slice(0, 200) : null,
      })
      .where(eq(schema.subscriptions.id, enAttente.id));

    await audit(me.id, "subscription.method", "subscription", enAttente.id, { method: moyen });

    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("subscription PATCH error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  try {
    const me = await requireProAdmin();
    if (!me.orgId) {
      return NextResponse.json({ error: "Aucune organisation associée." }, { status: 400 });
    }

    const body = await req.json();
    // Le catalogue publié fait foi : les formules sont modifiables, un
    // identifiant créé par le Super Admin n'existe pas dans le code.
    const catalogue = await catalogueServeur();
    const plan = planParId(String(body.plan ?? ""), catalogue.plans);
    const periode = String(body.period ?? "") as Periode;
    const devise = String(body.currency ?? "EUR") as Devise;
    const moyen = String(body.method ?? "transfer");

    if (!plan) return NextResponse.json({ error: "Formule inconnue." }, { status: 400 });
    if (!PERIODES.includes(periode)) {
      return NextResponse.json({ error: "Période inconnue." }, { status: 400 });
    }
    if (!DEVISES.includes(devise)) {
      return NextResponse.json({ error: "Devise inconnue." }, { status: 400 });
    }
    if (!MOYENS.includes(moyen)) {
      return NextResponse.json({ error: "Moyen de paiement inconnu." }, { status: 400 });
    }
    if (periode === "lifetime" && !catalogue.lifetime.actif) {
      return NextResponse.json(
        { error: "La licence à vie n'est pas proposée actuellement." },
        { status: 400 }
      );
    }

    const db = getDb()!;

    // Une demande en attente à la fois : deux virements pour un seul
    // abonnement seraient impossibles à rapprocher.
    const [enAttente] = await db
      .select({ id: schema.subscriptions.id })
      .from(schema.subscriptions)
      .where(
        and(
          eq(schema.subscriptions.orgId, me.orgId),
          eq(schema.subscriptions.status, "PENDING")
        )
      )
      .limit(1);
    if (enAttente) {
      return NextResponse.json(
        { error: "Une demande d'abonnement est déjà en attente de validation." },
        { status: 409 }
      );
    }

    // Le montant vient du catalogue serveur : un prix envoyé par le
    // navigateur se négocierait tout seul.
    const prix = montant(plan, periode, devise, catalogue.lifetime.prix);

    const ligneId = crypto.randomUUID();
    await db.insert(schema.subscriptions).values({
      id: ligneId,
      orgId: me.orgId,
      plan: plan.id,
      period: periode,
      status: "PENDING",
      amount: prix,
      currency: devise,
      method: moyen,
      reference: typeof body.reference === "string" ? body.reference.slice(0, 200) : null,
      createdBy: me.id,
    });

    await audit(me.id, "subscription.requested", "subscription", ligneId, {
      plan: plan.id,
      period: periode,
      amount: prix,
      currency: devise,
      method: moyen,
    });

    // Les e-mails partent AVANT la réponse : sur Vercel, une promesse laissée
    // en suspens est coupée dès que la fonction rend la main.
    const nomFormule = periode === "lifetime" ? catalogue.lifetime.nom : plan.nom;
    const contacts = await destinatairesOrg(db, me.orgId);
    await Promise.allSettled([
      emailDemandeAbonnement({
        orgName: contacts.nom,
        plan: nomFormule,
        periode: LIBELLE_PERIODE[periode],
        montant: formaterMontant(prix, devise),
        moyen,
        reference: typeof body.reference === "string" ? body.reference : null,
        demandeur: me.email,
      }),
      emailAbonnementRecu({
        to: contacts.emails,
        orgName: contacts.nom,
        plan: nomFormule,
        montant: formaterMontant(prix, devise),
        moyen,
      }),
    ]);

    return NextResponse.json({ ok: true, subscriptionId: ligneId, amount: prix, currency: devise });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("subscription POST error:", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Erreur serveur." },
      { status: 500 }
    );
  }
}
