import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { requireProAdmin } from "@/lib/auth";
import { getDb, schema } from "@/lib/db";
import { checkPaymentOrigin, PaymentError, paymentError, paymentOrigin, stripe } from "@/lib/stripe";

export const runtime = "nodejs";
export async function POST(req: Request) {
  try {
    checkPaymentOrigin(req);
    const me = await requireProAdmin();
    if (!me.orgId || me.organization?.status !== "ACTIVE") throw new PaymentError("Organisation active requise.", 403);
    const rows = await getDb()!.select().from(schema.stripePayments)
      .where(and(eq(schema.stripePayments.orgId, me.orgId), eq(schema.stripePayments.kind, "subscription")))
      .orderBy(desc(schema.stripePayments.createdAt));
    const order = rows.find((r) => r.customerId && r.subscriptionId) ?? rows.find((r) => r.customerId);
    if (!order?.customerId) throw new PaymentError("Aucun compte de facturation Stripe pour cette organisation.", 404);
    const portal = await stripe().billingPortal.sessions.create({ customer: order.customerId, return_url: `${paymentOrigin()}/admin-pro/abonnement` });
    return NextResponse.json({ url: portal.url });
  } catch (error) { return paymentError(error); }
}
