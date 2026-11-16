import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/lib/db";
import { checkPaymentOrigin, PaymentError, paymentError } from "@/lib/stripe";
import { fulfillCheckout } from "@/lib/stripe-fulfillment";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export async function POST(req: Request) {
  try {
    checkPaymentOrigin(req);
    const me = await requireUser();
    if (!rateLimit(`stripe-status:${me.id}`, 30, 60_000)) throw new PaymentError("Patientez avant d'actualiser.", 429);
    const { target } = await req.json();
    const db = getDb()!;
    const [order] = await db.select().from(schema.stripePayments).where(eq(schema.stripePayments.targetId, String(target ?? ""))).limit(1);
    if (!order || (order.userId !== me.id && !(order.kind === "subscription" && me.role === "PRO_ADMIN" && order.orgId === me.orgId))) throw new PaymentError("Paiement introuvable.", 404);
    if (order.sessionId) await fulfillCheckout(order.sessionId, order.accountId);
    const [updated] = await db.select().from(schema.stripePayments).where(eq(schema.stripePayments.targetId, order.targetId)).limit(1);
    return NextResponse.json({ status: updated.status, kind: order.kind, href: order.kind === "course" ? "/student" : "/admin-pro/abonnement" });
  } catch (error) { return paymentError(error); }
}
