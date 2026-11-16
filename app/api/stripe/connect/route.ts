import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { requireProAdmin } from "@/lib/auth";
import { getDb, schema } from "@/lib/db";
import { checkPaymentOrigin, PaymentError, paymentError, paymentOrigin, stripe, stripeConfigured } from "@/lib/stripe";

export const runtime = "nodejs";

async function context() {
  const me = await requireProAdmin();
  if (!me.orgId || me.organization?.status !== "ACTIVE") throw new PaymentError("Organisation active requise.", 403);
  const db = getDb();
  if (!db) throw new PaymentError("Base de données non configurée.", 503);
  return { me, db, orgId: me.orgId };
}

export async function GET() {
  try {
    const { db, orgId } = await context();
    if (!stripeConfigured() || !process.env.STRIPE_CONNECT_WEBHOOK_SECRET) return NextResponse.json({ configured: false, ready: false });
    const [row] = await db.select().from(schema.stripeAccounts).where(eq(schema.stripeAccounts.orgId, orgId)).limit(1);
    if (!row) return NextResponse.json({ configured: true, connected: false, ready: false });
    const account = await stripe().accounts.retrieve(row.accountId);
    return NextResponse.json({ configured: true, connected: true, ready: account.capabilities?.transfers === "active" && account.payouts_enabled });
  } catch (error) { return paymentError(error); }
}

export async function POST(req: Request) {
  try {
    checkPaymentOrigin(req);
    const { me, db, orgId } = await context();
    if (!process.env.STRIPE_CONNECT_WEBHOOK_SECRET) throw new PaymentError("Stripe Connect n'est pas encore configuré.", 503);
    const api = stripe();
    const accountId = await db.transaction(async (tx) => {
      await tx.select({ id: schema.organizations.id }).from(schema.organizations).where(eq(schema.organizations.id, orgId)).for("update");
      const [row] = await tx.select().from(schema.stripeAccounts).where(eq(schema.stripeAccounts.orgId, orgId)).limit(1);
      if (row) return row.accountId;
      // Standard : l'organisme garde son Dashboard et la maîtrise de ses paiements.
      const account = await api.accounts.create({ type: "standard", metadata: { aidarasa_org: orgId } }, { idempotencyKey: `aidarasa-account-${orgId}` });
      await tx.insert(schema.stripeAccounts).values({ orgId, accountId: account.id });
      await tx.insert(schema.auditLog).values({ actorId: me.id, action: "stripe.connected", targetType: "organization", targetId: orgId });
      return account.id;
    });
    const link = await api.accountLinks.create({
      account: accountId, type: "account_onboarding",
      refresh_url: `${paymentOrigin()}/admin-pro/paiements?refresh=1`,
      return_url: `${paymentOrigin()}/admin-pro/paiements`,
    });
    return NextResponse.json({ url: link.url });
  } catch (error) { return paymentError(error); }
}
