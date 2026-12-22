"use client";

import * as React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function PaymentReturnPage() {
  const [message, setMessage] = React.useState("Vérification de votre paiement…");
  const [href, setHref] = React.useState("/login");
  const [retry, setRetry] = React.useState(0);
  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const target = params.get("target");
    if (!target) { setMessage("Référence de paiement manquante."); return; }
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    let attempts = 0;
    async function check() {
      try {
        const res = await fetch("/api/stripe/status", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ target }) });
        const data = await res.json();
        if (stopped) return;
        if (res.status === 401) setHref(`/login?next=${encodeURIComponent(`/paiement?target=${target}`)}`);
        if (!res.ok) throw new Error(data.error ?? "Vérification indisponible.");
        setHref(data.href);
        if (data.status === "paid") setMessage("Votre paiement a été confirmé. Retrouvez votre accès dans votre espace.");
        else if (data.status === "refunded") setMessage("Ce paiement a été remboursé.");
        else if (data.status === "failed") setMessage("Le paiement a échoué. Vous pouvez réessayer depuis votre espace.");
        else {
          setMessage(params.has("cancel") ? "Vous avez quitté le paiement. Vous pouvez le reprendre depuis votre espace." : "Le paiement attend la confirmation de Stripe. Votre accès s’ouvrira après confirmation.");
          if (!params.has("cancel") && ++attempts < 10) timer = setTimeout(check, 3000);
        }
      } catch (e) { if (!stopped) setMessage(e instanceof Error ? e.message : "Vérification indisponible."); }
    }
    check();
    return () => { stopped = true; clearTimeout(timer); };
  }, [retry]);
  return <main className="campus-retour mx-auto max-w-xl space-y-6 px-6 py-20">
    <img src="/images/premium/livres.webp" alt="" />
    <h1 className="text-3xl font-bold">Votre paiement</h1>
    <p role="status">{message}</p>
    <div className="flex flex-wrap gap-3">
      <Button asChild><Link href={href}>Revenir à mon espace</Link></Button>
      <Button variant="outline" onClick={() => setRetry((r) => r + 1)}>Actualiser</Button>
    </div>
  </main>;
}
