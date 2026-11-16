"use client";

import * as React from "react";
import { StripeButton } from "@/components/stripe-button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function PaymentsPage() {
  const [state, setState] = React.useState<{ configured: boolean; connected?: boolean; ready: boolean } | null>(null);
  const [error, setError] = React.useState("");
  React.useEffect(() => {
    fetch("/api/stripe/connect", { cache: "no-store" }).then(async (r) => {
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setState(d);
    }).catch((e) => setError(e.message));
  }, []);
  return <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
    <h1 className="text-3xl font-bold">Paiements des formations</h1>
    <Card><CardHeader><CardTitle>Votre compte Stripe</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <p>Vos étudiants règlent vos formations via Stripe. Le prix de chaque formation est intégralement transféré à votre compte connecté, sans commission AI Darasa. Les frais de traitement Stripe restent applicables. Votre abonnement AI Darasa couvre le nombre d’étudiants prévu par votre formule. Les étudiants ne créent pas de formations et accèdent aux formations payantes uniquement après confirmation de leur règlement.</p>
        <p>Pour une vente de 100 €, votre organisme reçoit 100 €, sans commission AI Darasa. Les frais de traitement Stripe sont à la charge d’AI Darasa. Les virements vers votre banque suivent le calendrier de votre compte Stripe.</p>
        {error && <p role="alert" className="text-red-600">{error}</p>}
        {!state && !error && <p>Vérification du compte…</p>}
        {state && (!state.configured ? <p>Le paiement en ligne doit d’abord être activé par l’administrateur de la plateforme.</p> : state.ready ? <>
          <p className="text-emerald-600">Votre organisme peut recevoir les reversements d’AI Darasa.</p>
          <a className="underline" href="https://dashboard.stripe.com" target="_blank" rel="noreferrer">Ouvrir Stripe pour consulter les reversements et virements bancaires</a>
          <p>Pour rembourser une formation, contactez AI Darasa.</p>
        </> : <>
          <p>Stripe vous demandera les informations de votre organisme et votre compte bancaire. Si le lien précédent a expiré, reprenez la configuration ci-dessous.</p>
          <StripeButton endpoint="/api/stripe/connect">{state.connected ? "Terminer la configuration Stripe" : "Connecter mon organisme à Stripe"}</StripeButton>
        </>)}
      </CardContent>
    </Card>
  </div>;
}
