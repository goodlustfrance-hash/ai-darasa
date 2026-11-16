import { NextResponse } from "next/server";
import { and, eq, ne } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/lib/db";
import { prixFormation } from "@/lib/paiement-formation";
import { rateLimit } from "@/lib/rate-limit";
import { checkPaymentOrigin, PaymentError, paymentError, paymentOrigin, stripe } from "@/lib/stripe";
import { courseSettlement, stripeAmount } from "@/lib/stripe-money";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    checkPaymentOrigin(req);
    const me = await requireUser();
    if (!rateLimit(`stripe:${me.id}`, 15, 60_000)) throw new PaymentError("Trop de tentatives. Patientez une minute.", 429);
    const db = getDb();
    if (!db) throw new PaymentError("Base de données non configurée.", 503);
    const api = stripe();
    const body = await req.json();
    let targetId: string;
    let orgId: string;
    let destinationAccountId: string | null = null;
    let applicationFeeAmount: number | null = null;
    let amount: number;
    let currency: string;
    let title: string;
    const kind = body.kind;
    if (kind === "course") {
      if (me.role !== "STUDENT") throw new PaymentError("Réservé aux étudiants.", 403);
      const [course] = await db.select().from(schema.courses).where(eq(schema.courses.id, String(body.courseId ?? ""))).limit(1);
      if (!course?.isPublished) throw new PaymentError("Formation indisponible.", 404);
      orgId = course.orgId;
      const [org] = await db.select().from(schema.organizations).where(eq(schema.organizations.id, orgId)).limit(1);
      if (org?.status !== "ACTIVE") throw new PaymentError("Organisme indisponible.", 403);
      const [connected] = await db.select().from(schema.stripeAccounts).where(eq(schema.stripeAccounts.orgId, orgId)).limit(1);
      if (!connected || !process.env.STRIPE_CONNECT_WEBHOOK_SECRET) throw new PaymentError("Cet organisme n'a pas encore activé le paiement en ligne.", 409);
      const account = await api.accounts.retrieve(connected.accountId);
      if (account.capabilities?.transfers !== "active" || !account.payouts_enabled) throw new PaymentError("Cet organisme doit terminer sa configuration Stripe pour recevoir les reversements.", 409);
      destinationAccountId = connected.accountId;
      const price = prixFormation(course.contentJson);
      amount = price.montant;
      currency = price.devise.toUpperCase();
      stripeAmount(amount, currency);
      applicationFeeAmount = courseSettlement(amount, currency).commission;
      title = course.title;
      // L'index utilisateur/cours évite deux inscriptions concurrentes.
      await db.insert(schema.enrollments).values({ userId: me.id, courseId: course.id, amount, currency })
        .onDuplicateKeyUpdate({ set: { courseId: course.id } });
      const [enrollment] = await db.select().from(schema.enrollments)
        .where(and(eq(schema.enrollments.userId, me.id), eq(schema.enrollments.courseId, course.id))).limit(1);
      targetId = enrollment.id;
    } else if (kind === "subscription") {
      if (me.role !== "PRO_ADMIN" || !me.orgId || me.organization?.status !== "ACTIVE") throw new PaymentError("Organisation active requise.", 403);
      const [sub] = await db.select().from(schema.subscriptions)
        .where(and(eq(schema.subscriptions.id, String(body.subscriptionId ?? "")), eq(schema.subscriptions.orgId, me.orgId))).limit(1);
      if (!sub || sub.status !== "PENDING") throw new PaymentError("Demande d'abonnement en attente introuvable.", 409);
      targetId = sub.id; orgId = me.orgId; amount = sub.amount; currency = sub.currency.toUpperCase();
      title = `AI Darasa — ${sub.plan}`;
      stripeAmount(amount, currency);
    } else throw new PaymentError("Type de paiement inconnu.");

    // Figer la commande AVANT l'appel Stripe : les reprises utilisent les mêmes paramètres.
    await db.insert(schema.stripePayments).values({ targetId, kind, orgId, userId: me.id, accountId: null, destinationAccountId, applicationFeeAmount, amount, currency, title, email: me.email })
      .onDuplicateKeyUpdate({ set: { targetId } });

    const url = await db.transaction(async (tx) => {
      // Sérialise les achats d'abonnements d'une organisation et les tentatives sur une commande.
      await tx.select({ id: schema.organizations.id }).from(schema.organizations).where(eq(schema.organizations.id, orgId)).for("update");
      const [order] = await tx.select().from(schema.stripePayments).where(eq(schema.stripePayments.targetId, targetId)).for("update");
      if (!["pending", "failed"].includes(order.status)) throw new PaymentError("Ce paiement a déjà été traité.", 409);
      if (order.kind === "course" && !order.accountId && (!order.destinationAccountId || order.applicationFeeAmount == null)) {
        throw new PaymentError("Le bénéficiaire de cette commande doit être vérifié.", 409);
      }
      let period: "monthly" | "yearly" | "lifetime" = "lifetime";
      if (kind === "course") {
        const [enrollment] = await tx.select().from(schema.enrollments).where(eq(schema.enrollments.id, targetId)).for("update");
        if (enrollment.paymentConfirmedAt || enrollment.status === "REVOKED") throw new PaymentError("Formation déjà réglée ou accès révoqué.", 409);
      } else {
        const [sub] = await tx.select().from(schema.subscriptions).where(eq(schema.subscriptions.id, targetId)).for("update");
        if (sub.status !== "PENDING") throw new PaymentError("Cette demande n'est plus payable.", 409);
        period = sub.period;
        const other = await tx.select().from(schema.subscriptions).where(and(eq(schema.subscriptions.orgId, orgId), ne(schema.subscriptions.id, targetId)));
        if (other.some((s) => s.status === "ACTIVE" && (!s.expiresAt || s.expiresAt > new Date()))) {
          throw new PaymentError("Vous avez déjà un abonnement actif. Gérez-le avant de souscrire une autre formule.", 409);
        }
        const recurring = await tx.select().from(schema.stripePayments).where(and(eq(schema.stripePayments.orgId, orgId), eq(schema.stripePayments.kind, "subscription"), ne(schema.stripePayments.targetId, targetId)));
        for (const p of recurring) {
          if (p.subscriptionId) {
            const previous = await api.subscriptions.retrieve(p.subscriptionId);
            if (!["canceled", "incomplete_expired"].includes(previous.status)) throw new PaymentError("Un abonnement Stripe existe déjà. Utilisez le portail de facturation.", 409);
          } else if (p.sessionId && p.status === "pending") {
            const previous = await api.checkout.sessions.retrieve(p.sessionId);
            if (previous.status !== "expired") throw new PaymentError("Un paiement est déjà en cours pour une autre demande.", 409);
          }
        }
      }
      const opts = order.accountId ? { stripeAccount: order.accountId } : {};
      let attempt = order.attempt;
      if (order.sessionId) {
        const existing = await api.checkout.sessions.retrieve(order.sessionId, {}, opts);
        if (existing.status === "open" && existing.url) return existing.url;
        if (kind === "subscription" && period !== "lifetime" && existing.subscription) {
          throw new PaymentError("Cet abonnement a déjà été créé dans Stripe. Utilisez le portail de facturation pour régulariser le paiement.", 409);
        }
        if (existing.status === "complete" && order.status !== "failed") throw new PaymentError("Paiement en cours de confirmation. Actualisez la page dans quelques instants.", 409);
        attempt++;
      }
      const metadata = { aidarasa_target: targetId, kind: order.kind };
      const recurring = kind === "subscription" && period !== "lifetime";
      const session = await api.checkout.sessions.create({
        mode: recurring ? "subscription" : "payment",
        client_reference_id: targetId,
        customer_email: order.email,
        metadata,
        ...(recurring ? { subscription_data: { metadata } } : {
          payment_intent_data: {
            metadata,
            ...(order.destinationAccountId ? {
              ...(order.applicationFeeAmount ? { application_fee_amount: order.applicationFeeAmount } : {}),
              transfer_data: { destination: order.destinationAccountId },
            } : {}),
          },
          customer_creation: "always" as const,
        }),
        line_items: [{ quantity: 1, price_data: {
          currency: order.currency.toLowerCase(), unit_amount: stripeAmount(order.amount, order.currency),
          product_data: { name: order.title },
          ...(recurring ? { recurring: { interval: period === "yearly" ? "year" as const : "month" as const } } : {}),
        } }],
        success_url: `${paymentOrigin()}/paiement?target=${targetId}`,
        cancel_url: `${paymentOrigin()}/paiement?target=${targetId}&cancel=1`,
      }, { ...opts, idempotencyKey: `aidarasa-checkout-${targetId}-${attempt}` });
      if (!session.url) throw new Error("Missing checkout URL");
      await tx.update(schema.stripePayments).set({ sessionId: session.id, attempt, status: "pending" }).where(eq(schema.stripePayments.targetId, targetId));
      if (kind === "subscription") await tx.update(schema.subscriptions).set({ method: "stripe" }).where(eq(schema.subscriptions.id, targetId));
      return session.url;
    });
    return NextResponse.json({ url });
  } catch (error) { return paymentError(error); }
}
