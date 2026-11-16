import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, audit, requireSuperAdmin } from "@/lib/auth";
import { emailAbonnementActif } from "@/lib/email";
import { destinatairesOrg } from "@/lib/org-contacts";
import { stripeConfigured } from "@/lib/stripe";

const LIBELLE_PERIODE: Record<string, string> = {
  monthly: "Mensuel",
  yearly: "Annuel",
  lifetime: "Licence à vie",
};

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// Abonnements, vus par le Super Admin.
//
// GET  : toutes les souscriptions, organisation nommée.
// PATCH: activer, refuser ou résilier. L'activation pose les dates —
//        une licence à vie n'a pas d'échéance, les autres en ont une.
// ============================================================

export async function GET() {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  try {
    await requireSuperAdmin();
    const rows = await getDb()!
      .select({
        id: schema.subscriptions.id,
        org_id: schema.subscriptions.orgId,
        org_name: schema.organizations.name,
        plan: schema.subscriptions.plan,
        period: schema.subscriptions.period,
        status: schema.subscriptions.status,
        amount: schema.subscriptions.amount,
        currency: schema.subscriptions.currency,
        method: schema.subscriptions.method,
        reference: schema.subscriptions.reference,
        started_at: schema.subscriptions.startedAt,
        expires_at: schema.subscriptions.expiresAt,
        created_at: schema.subscriptions.createdAt,
      })
      .from(schema.subscriptions)
      .leftJoin(
        schema.organizations,
        eq(schema.organizations.id, schema.subscriptions.orgId)
      )
      .orderBy(desc(schema.subscriptions.createdAt));

    return NextResponse.json({ subscriptions: rows });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("super/subscriptions GET error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  try {
    const me = await requireSuperAdmin();
    const body = await req.json();
    const id = String(body.id ?? "");
    const action = String(body.action ?? "");
    if (!id) return NextResponse.json({ error: "Abonnement manquant." }, { status: 400 });

    const db = getDb()!;
    const [ligne] = await db
      .select()
      .from(schema.subscriptions)
      .where(eq(schema.subscriptions.id, id))
      .limit(1);
    if (!ligne) return NextResponse.json({ error: "Abonnement introuvable." }, { status: 404 });

    if (stripeConfigured()) {
      const [payment] = await db.select().from(schema.stripePayments).where(eq(schema.stripePayments.targetId, id)).limit(1);
      if (payment?.sessionId) return NextResponse.json({ error: "Gérez cet abonnement dans Stripe. Les paiements et résiliations sont synchronisés automatiquement." }, { status: 409 });
    }

    if (action === "activate") {
      const debut = new Date();
      // Une licence à vie n'expire pas : la colonne reste vide plutôt que de
      // recevoir une date lointaine qui finirait par arriver.
      const fin =
        ligne.period === "lifetime"
          ? null
          : new Date(
              ligne.period === "yearly"
                ? debut.getTime() + 365 * 86400_000
                : debut.getTime() + 30 * 86400_000
            );

      await db
        .update(schema.subscriptions)
        .set({ status: "ACTIVE", startedAt: debut, expiresAt: fin })
        .where(eq(schema.subscriptions.id, id));
      await audit(me.id, "subscription.activated", "subscription", id, {
        plan: ligne.plan,
        period: ligne.period,
      });

      // L'organisation attendait un signal : sans e-mail, elle devait deviner
      // que ses outils venaient de s'ouvrir en réessayant de se connecter.
      const contacts = await destinatairesOrg(db, ligne.orgId);
      await emailAbonnementActif({
        to: contacts.emails,
        orgName: contacts.nom,
        plan: ligne.plan,
        periode: LIBELLE_PERIODE[ligne.period] ?? ligne.period,
        echeance: fin ? fin.toLocaleDateString("fr-FR", { dateStyle: "long" }) : null,
      }).catch((e) => console.error("[SUBSCRIPTION] Email activation", e));

      return NextResponse.json({ ok: true });
    }

    if (action === "cancel") {
      await db
        .update(schema.subscriptions)
        .set({ status: "CANCELLED" })
        .where(eq(schema.subscriptions.id, id));
      await audit(me.id, "subscription.cancelled", "subscription", id, {});
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Action inconnue." }, { status: 400 });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("super/subscriptions PATCH error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}
