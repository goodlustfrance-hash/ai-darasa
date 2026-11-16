import "server-only";
import Stripe from "stripe";
import { NextResponse } from "next/server";
import { AuthError } from "@/lib/auth";

export class PaymentError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export function stripeConfigured() {
  return Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET);
}

export function stripe() {
  if (!stripeConfigured()) throw new PaymentError("Le paiement Stripe n'est pas encore configuré.", 503);
  return new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: "2026-08-26.dahlia", maxNetworkRetries: 2, timeout: 15_000 });
}

export function paymentOrigin() {
  const raw = process.env.NEXT_PUBLIC_APP_URL;
  if (!raw) throw new PaymentError("Adresse publique du site non configurée.", 503);
  const url = new URL(raw);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) {
    throw new PaymentError("Le paiement exige une adresse HTTPS.", 503);
  }
  return url.origin;
}

export function checkPaymentOrigin(req: Request) {
  if (req.headers.get("origin") !== paymentOrigin()) throw new PaymentError("Origine de la requête refusée.", 403);
}

export function paymentError(error: unknown) {
  if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: 401 });
  if (error instanceof PaymentError) return NextResponse.json({ error: error.message }, { status: error.status });
  // Ne pas exposer les réponses Stripe (identifiants, informations de facturation).
  if (error instanceof Stripe.errors.StripeError) {
    console.error("[Stripe] Échec", { type: error.type, code: error.code, status: error.statusCode, requestId: error.requestId });
    return NextResponse.json({ error: `Paiement indisponible. Contactez AI Darasa${error.requestId ? ` avec la référence ${error.requestId}` : ""}.` }, { status: 502 });
  }
  console.error("[Stripe] Échec", error instanceof Error ? error.name : "unknown");
  return NextResponse.json({ error: "Paiement indisponible. Réessayez dans quelques instants." }, { status: 500 });
}
