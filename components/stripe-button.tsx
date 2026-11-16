"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";

export async function redirectToStripe(endpoint: string, body: Record<string, unknown> = {}) {
  const res = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Paiement indisponible.");
  const url = new URL(data.url);
  if (url.protocol !== "https:" || !(url.hostname === "stripe.com" || url.hostname.endsWith(".stripe.com"))) throw new Error("Adresse de paiement invalide.");
  window.location.assign(url.href);
}

export function StripeButton({ endpoint, body, children }: { endpoint: string; body?: Record<string, unknown>; children: React.ReactNode }) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  return <div className="space-y-2">
    <Button disabled={busy} onClick={async () => {
      setBusy(true); setError("");
      try { await redirectToStripe(endpoint, body); }
      catch (e) { setError(e instanceof Error ? e.message : "Paiement indisponible."); setBusy(false); }
    }}>{busy ? "Redirection…" : children}</Button>
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
  </div>;
}
