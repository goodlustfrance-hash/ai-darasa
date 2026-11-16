import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { isDbConfigured } from "@/lib/db";
import { stripe, stripeConfigured } from "@/lib/stripe";
import { handleStripeEvent } from "@/lib/stripe-fulfillment";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!isDbConfigured() || !stripeConfigured()) return NextResponse.json({ error: "Stripe indisponible." }, { status: 503 });
  const signature = req.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Signature requise." }, { status: 400 });
  const raw = await req.text();
  let event: Stripe.Event | undefined;
  for (const [secret, connected] of [[process.env.STRIPE_WEBHOOK_SECRET, false], [process.env.STRIPE_CONNECT_WEBHOOK_SECRET, true]] as const) {
    if (!secret) continue;
    try {
      const candidate = stripe().webhooks.constructEvent(raw, signature, secret);
      // Le secret Connect ne peut pas signer un événement du compte plateforme.
      if (Boolean(candidate.account) === connected) { event = candidate; break; }
    } catch { /* Essayer le second endpoint, sans journaliser le corps. */ }
  }
  if (!event) return NextResponse.json({ error: "Signature invalide." }, { status: 400 });
  try {
    await handleStripeEvent(event);
    return NextResponse.json({ received: true });
  } catch {
    console.error("[Stripe] Webhook à réessayer", event.id, event.type);
    return NextResponse.json({ error: "Traitement à réessayer." }, { status: 500 });
  }
}
