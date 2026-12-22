"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Loader2, MailWarning } from "lucide-react";

// ============================================================
// Page d'atterrissage du lien de confirmation.
//
// La confirmation part d'ICI, en POST, et non du simple chargement du lien :
// les antivirus et les prévisualiseurs de messagerie suivent les liens tout
// seuls, et consommeraient le jeton avant que la personne n'ait rien cliqué.
// ============================================================

type Etat =
  | { phase: "encours" }
  | { phase: "ok"; message: string; destination?: string }
  | { phase: "echec"; message: string; expire: boolean };

function Contenu() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [etat, setEtat] = React.useState<Etat>({ phase: "encours" });
  const [renvoi, setRenvoi] = React.useState<string | null>(null);
  const [email, setEmail] = React.useState("");

  React.useEffect(() => {
    if (!token) {
      setEtat({ phase: "echec", message: "Lien incomplet.", expire: false });
      return;
    }
    let annule = false;
    fetch("/api/auth/verify-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (r) => ({ ok: r.ok, data: await r.json() }))
      .then(({ ok, data }) => {
        if (annule) return;
        if (ok && data.ok) setEtat({ phase: "ok", message: data.message, destination: data.destination });
        else if (data.motif === "deja") setEtat({ phase: "ok", message: data.error });
        else
          setEtat({
            phase: "echec",
            message: data.error ?? "Confirmation impossible.",
            expire: data.motif === "expire",
          });
      })
      .catch(() => {
        if (!annule) {
          setEtat({ phase: "echec", message: "Confirmation impossible pour l'instant.", expire: false });
        }
      });
    return () => {
      annule = true;
    };
  }, [token]);

  async function demanderNouveauLien(e: React.FormEvent) {
    e.preventDefault();
    setRenvoi("envoi");
    const r = await fetch("/api/auth/verify-email", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const d = await r.json().catch(() => ({}));
    setRenvoi(d.message ?? d.error ?? "Demande enregistrée.");
  }

  return (
    <main className="mx-auto flex min-h-[70vh] max-w-lg flex-col justify-center px-4 py-12">
      <div className="campus-retour rounded-2xl border border-border bg-card p-8 text-center shadow-sm">
        <img src="/images/premium/toque.webp" alt="" />
        {etat.phase === "encours" && (
          <>
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-muted-foreground" />
            <p className="mt-4 text-muted-foreground">Confirmation en cours…</p>
          </>
        )}

        {etat.phase === "ok" && (
          <>
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
            <h1 className="mt-4 text-2xl font-bold">Adresse confirmée</h1>
            <p className="mt-2 text-muted-foreground">{etat.message}</p>
            <Link
              href={etat.destination ?? "/login"}
              className="mt-6 inline-block rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground"
            >
              {etat.destination === "/student" ? "Mes formations" : etat.destination ? "Accéder à ma formation" : "Aller à la connexion"}
            </Link>
          </>
        )}

        {etat.phase === "echec" && (
          <>
            <MailWarning className="mx-auto h-10 w-10 text-amber-500" />
            <h1 className="mt-4 text-2xl font-bold">Confirmation impossible</h1>
            <p className="mt-2 text-muted-foreground">{etat.message}</p>

            <form onSubmit={demanderNouveauLien} className="mt-6 space-y-3 text-left">
              <label className="block text-sm font-medium" htmlFor="email">
                Recevoir un nouveau lien
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="votre@email.com"
                className="w-full rounded-lg border border-input bg-background px-3 py-2"
              />
              <button
                type="submit"
                disabled={renvoi === "envoi"}
                className="w-full rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground disabled:opacity-60"
              >
                {renvoi === "envoi" ? "Envoi…" : "M'envoyer un nouveau lien"}
              </button>
              {renvoi && renvoi !== "envoi" && (
                <p className="text-sm text-muted-foreground">{renvoi}</p>
              )}
            </form>
          </>
        )}
      </div>
    </main>
  );
}

export default function VerifyEmailPage() {
  // `useSearchParams` impose une frontière de Suspense au pré-rendu.
  return (
    <React.Suspense
      fallback={
        <main className="flex min-h-[70vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </main>
      }
    >
      <Contenu />
    </React.Suspense>
  );
}
