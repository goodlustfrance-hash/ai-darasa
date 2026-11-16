import "server-only";
import type Stripe from "stripe";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { stripe } from "@/lib/stripe";
import { stripeAmount } from "@/lib/stripe-money";

function objectId(value: string | { id: string } | null): string | null {
  return typeof value === "string" ? value : value?.id ?? null;
}

/** Même traitement depuis le webhook et le retour navigateur authentifié. */
export async function fulfillCheckout(sessionId: string, accountId: string | null) {
  const db = getDb()!;
  const api = stripe();
  const session = await api.checkout.sessions.retrieve(sessionId, {}, accountId ? { stripeAccount: accountId } : {});
  const targetId = session.metadata?.aidarasa_target;
  if (!targetId) return; // Autres intégrations du même compte Stripe.
  let recurringId: string | null = null;
  await db.transaction(async (tx) => {
    const [order] = await tx.select().from(schema.stripePayments).where(eq(schema.stripePayments.targetId, targetId)).for("update");
    if (!order) throw new Error("Payment order missing");
    if (!order.sessionId || order.accountId !== accountId || session.metadata?.kind !== order.kind) throw new Error("Payment scope mismatch");
    if (order.sessionId !== session.id) return; // Notification tardive d'une tentative expirée/échouée.
    if (session.currency?.toUpperCase() !== order.currency || session.amount_total !== stripeAmount(order.amount, order.currency)) throw new Error("Payment amount mismatch");
    if (session.status !== "complete") return;
    if (order.destinationAccountId && session.payment_status === "paid") {
      const intentId = objectId(session.payment_intent);
      if (!intentId || accountId || order.kind !== "course") throw new Error("Destination payment mismatch");
      const intent = await api.paymentIntents.retrieve(intentId);
      if (objectId(intent.transfer_data?.destination ?? null) !== order.destinationAccountId ||
          (intent.application_fee_amount ?? 0) !== order.applicationFeeAmount ||
          intent.amount !== session.amount_total || intent.currency !== session.currency || intent.status !== "succeeded") {
        throw new Error("Destination allocation mismatch");
      }
    }
    recurringId = objectId(session.subscription);
    await tx.update(schema.stripePayments).set({
      customerId: objectId(session.customer), subscriptionId: recurringId, paymentIntentId: objectId(session.payment_intent),
    }).where(eq(schema.stripePayments.targetId, targetId));
    if (session.payment_status !== "paid" || recurringId || !["pending", "failed"].includes(order.status)) return;
    const now = new Date();
    if (order.kind === "course") {
      const [enrollment] = await tx.select().from(schema.enrollments).where(eq(schema.enrollments.id, targetId)).for("update");
      if (!enrollment || enrollment.userId !== order.userId) throw new Error("Enrollment missing");
      await tx.update(schema.enrollments).set({
        // Une révocation administrative intervenue pendant Checkout reste respectée.
        status: enrollment.status === "REVOKED" ? "REVOKED" : "APPROVED",
        amount: order.amount, currency: order.currency, paymentMethod: "stripe",
        paymentReference: session.id, paymentDeclaredAt: now, paymentConfirmedAt: now,
        grantedAt: enrollment.grantedAt ?? now,
      }).where(eq(schema.enrollments.id, targetId));
    } else {
      const [sub] = await tx.select().from(schema.subscriptions).where(eq(schema.subscriptions.id, targetId)).for("update");
      if (!sub || sub.period !== "lifetime") throw new Error("Unexpected one-time subscription");
      await tx.update(schema.subscriptions).set({
        status: sub.status === "CANCELLED" ? "CANCELLED" : "ACTIVE", method: "stripe", reference: session.id,
        startedAt: sub.startedAt ?? now, expiresAt: null,
      }).where(eq(schema.subscriptions.id, targetId));
    }
    await tx.update(schema.stripePayments).set({ status: "paid" }).where(eq(schema.stripePayments.targetId, targetId));
    await tx.insert(schema.auditLog).values({ action: "stripe.paid", targetType: order.kind, targetId, metadata: {
      sessionId: session.id, amount: order.amount, currency: order.currency,
      destinationAccountId: order.destinationAccountId ?? null,
      commissionMinor: order.applicationFeeAmount ?? null,
      organizationMinor: order.destinationAccountId ? session.amount_total! - order.applicationFeeAmount! : null,
    } });
  });
  if (recurringId) await syncSubscription(recurringId);
}

/** Relire l'état courant sous verrou évite qu'un ancien événement annule un renouvellement. */
export async function syncSubscription(subscriptionId: string) {
  const api = stripe();
  const initial = await api.subscriptions.retrieve(subscriptionId);
  const targetId = initial.metadata.aidarasa_target;
  if (!targetId || initial.metadata.kind !== "subscription") return;
  const db = getDb()!;
  await db.transaction(async (tx) => {
    const [order] = await tx.select().from(schema.stripePayments).where(eq(schema.stripePayments.targetId, targetId)).for("update");
    if (!order || order.kind !== "subscription" || order.accountId || !order.sessionId) throw new Error("Subscription order missing");
    if (order.subscriptionId && order.subscriptionId !== subscriptionId) throw new Error("Subscription mismatch");
    const checkout = await api.checkout.sessions.retrieve(order.sessionId);
    if (objectId(checkout.subscription) !== subscriptionId) throw new Error("Subscription checkout not ready");
    const current = await api.subscriptions.retrieve(subscriptionId, { expand: ["latest_invoice"] });
    const [local] = await tx.select().from(schema.subscriptions).where(eq(schema.subscriptions.id, targetId)).for("update");
    if (!local) throw new Error("Local subscription missing");
    const invoice = typeof current.latest_invoice === "object" ? current.latest_invoice : null;
    const item = current.items.data[0];
    if (current.items.data.length !== 1 || !item || item.price.unit_amount !== stripeAmount(order.amount, order.currency) || item.price.currency.toUpperCase() !== order.currency || item.quantity !== 1) {
      throw new Error("Subscription price mismatch");
    }
    await tx.update(schema.stripePayments).set({ subscriptionId, customerId: objectId(current.customer) }).where(eq(schema.stripePayments.targetId, targetId));
    let status = local.status;
    let expiresAt = local.expiresAt;
    let startedAt = local.startedAt;
    if (["canceled", "incomplete_expired"].includes(current.status)) status = "CANCELLED";
    else if (["unpaid", "paused"].includes(current.status)) status = "EXPIRED";
    else if (current.status === "active" && invoice?.status === "paid" && local.status !== "CANCELLED" && order.status !== "refunded") {
      status = "ACTIVE";
      expiresAt = new Date(item.current_period_end * 1000);
      startedAt ??= new Date(current.start_date * 1000);
      await tx.update(schema.stripePayments).set({ status: "paid" }).where(eq(schema.stripePayments.targetId, targetId));
    } else if (expiresAt && expiresAt <= new Date()) status = "EXPIRED";
    // Une facture impayée n'étend jamais la période déjà payée.
    await tx.update(schema.subscriptions).set({ status, startedAt, expiresAt, method: "stripe", reference: subscriptionId }).where(eq(schema.subscriptions.id, targetId));
    if (status !== local.status || expiresAt?.getTime() !== local.expiresAt?.getTime()) {
      await tx.insert(schema.auditLog).values({ action: "stripe.subscription.synced", targetType: "subscription", targetId, metadata: { subscriptionId, status, expiresAt: expiresAt?.toISOString() ?? null } });
    }
  });
}

async function refundPayment(charge: Stripe.Charge, accountId: string | null) {
  // Remboursement intégral des achats unitaires. Un remboursement partiel conserve l'accès.
  if (!charge.refunded) return;
  const intentId = objectId(charge.payment_intent);
  if (!intentId) return;
  const db = getDb()!;
  await db.transaction(async (tx) => {
    const [order] = await tx.select().from(schema.stripePayments).where(eq(schema.stripePayments.paymentIntentId, intentId)).for("update");
    if (!order || order.accountId !== accountId || order.status === "refunded") return;
    await tx.update(schema.stripePayments).set({ status: "refunded" }).where(eq(schema.stripePayments.targetId, order.targetId));
    if (order.kind === "course") {
      await tx.update(schema.enrollments).set({ status: "REVOKED", paymentConfirmedAt: null }).where(eq(schema.enrollments.id, order.targetId));
    } else {
      await tx.update(schema.subscriptions).set({ status: "CANCELLED" }).where(eq(schema.subscriptions.id, order.targetId));
    }
    await tx.insert(schema.auditLog).values({ action: "stripe.refunded", targetType: order.kind, targetId: order.targetId, metadata: { chargeId: charge.id } });
  });
}

export async function handleStripeEvent(event: Stripe.Event) {
  const accountId = event.account ?? null;
  if (["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(event.type)) {
    await fulfillCheckout((event.data.object as Stripe.Checkout.Session).id, accountId);
  } else if (event.type === "checkout.session.async_payment_failed") {
    const session = await stripe().checkout.sessions.retrieve((event.data.object as Stripe.Checkout.Session).id, {}, accountId ? { stripeAccount: accountId } : {});
    if (session.payment_status === "paid") { await fulfillCheckout(session.id, accountId); return; }
    const targetId = session.metadata?.aidarasa_target;
    if (!targetId) return;
    const db = getDb()!;
    await db.transaction(async (tx) => {
      const [order] = await tx.select().from(schema.stripePayments).where(eq(schema.stripePayments.targetId, targetId)).for("update");
      if (!order || order.accountId !== accountId) throw new Error("Payment scope mismatch");
      if (order.sessionId === session.id && order.status === "pending") {
        await tx.update(schema.stripePayments).set({ status: "failed" }).where(eq(schema.stripePayments.targetId, targetId));
      }
    });
  } else if (!accountId && ["customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"].includes(event.type)) {
    await syncSubscription((event.data.object as Stripe.Subscription).id);
  } else if (!accountId && ["invoice.paid", "invoice.payment_failed"].includes(event.type)) {
    const invoice = event.data.object as Stripe.Invoice;
    const id = objectId(invoice.parent?.subscription_details?.subscription ?? null);
    if (id) await syncSubscription(id);
  } else if (event.type === "charge.refunded") {
    const charge = await stripe().charges.retrieve((event.data.object as Stripe.Charge).id, {}, accountId ? { stripeAccount: accountId } : {});
    // Un remboursement peut précéder la livraison du webhook Checkout.
    const intentId = objectId(charge.payment_intent);
    if (intentId) {
      const sessions = await stripe().checkout.sessions.list({ payment_intent: intentId, limit: 1 }, accountId ? { stripeAccount: accountId } : {});
      if (sessions.data[0]?.metadata?.aidarasa_target) await fulfillCheckout(sessions.data[0].id, accountId);
    }
    await refundPayment(charge, accountId);
  }
}
