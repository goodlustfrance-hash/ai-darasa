"use client";

import * as React from "react";
import { CheckCircle2, Loader2, RefreshCw, XCircle } from "lucide-react";
import { PageTransition } from "@/components/animations";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  CATALOGUE_DEFAUT, fetchCatalogue, formaterMontant, planParId,
  type Catalogue, type Devise,
} from "@/lib/plans";

// Validation des abonnements : tant que les passerelles de paiement ne sont
// pas branchées, c'est ici que l'encaissement est constaté.

interface Ligne {
  id: string;
  org_id: string;
  org_name: string | null;
  plan: string;
  period: "monthly" | "yearly" | "lifetime";
  status: "PENDING" | "ACTIVE" | "EXPIRED" | "CANCELLED";
  amount: number;
  currency: Devise;
  method: string;
  reference: string | null;
  started_at: string | null;
  expires_at: string | null;
  created_at: string;
}

const MOYENS: Record<string, string> = {
  transfer: "Virement",
  mobile_money: "Mobile money",
  card: "Carte bancaire",
  paypal: "PayPal",
};

const STATUTS: Record<Ligne["status"], { label: string; variant: "success" | "warning" | "secondary" }> = {
  ACTIVE: { label: "Actif", variant: "success" },
  PENDING: { label: "En attente", variant: "warning" },
  EXPIRED: { label: "Expiré", variant: "secondary" },
  CANCELLED: { label: "Résilié", variant: "secondary" },
};

function date(v: string | null): string {
  if (!v) return "—";
  const d = new Date(v);
  return Number.isFinite(d.getTime()) ? d.toLocaleDateString("fr-FR") : "—";
}

export default function SubscriptionsPage() {
  const [lignes, setLignes] = React.useState<Ligne[]>([]);
  const [chargement, setChargement] = React.useState(true);
  const [erreur, setErreur] = React.useState<string | null>(null);
  const [enCours, setEnCours] = React.useState<string | null>(null);
  const [catalogue, setCatalogue] = React.useState<Catalogue>(CATALOGUE_DEFAUT);

  const charger = React.useCallback(async () => {
    setChargement(true);
    setErreur(null);
    try {
      const res = await fetch("/api/admin/super/subscriptions", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Chargement impossible.");
      setLignes(data.subscriptions ?? []);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Erreur inattendue.");
    } finally {
      setChargement(false);
    }
  }, []);

  React.useEffect(() => {
    charger();
    fetchCatalogue().then(setCatalogue).catch(() => {});
  }, [charger]);

  async function agir(id: string, action: "activate" | "cancel") {
    setEnCours(id);
    setErreur(null);
    try {
      const res = await fetch("/api/admin/super/subscriptions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Action impossible.");
      await charger();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Erreur inattendue.");
    } finally {
      setEnCours(null);
    }
  }

  const attente = lignes.filter((l) => l.status === "PENDING");
  const autres = lignes.filter((l) => l.status !== "PENDING");

  const revenus = lignes
    .filter((l) => l.status === "ACTIVE")
    .reduce<Record<string, number>>((acc, l) => {
      acc[l.currency] = (acc[l.currency] ?? 0) + l.amount;
      return acc;
    }, {});

  return (
    <PageTransition className="mx-auto max-w-5xl space-y-8 px-4 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Abonnements</h1>
          <p className="mt-1 text-muted-foreground">
            Demandes des organisations et abonnements en cours
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={charger} disabled={chargement}>
          <RefreshCw className={chargement ? "h-4 w-4 animate-spin" : "h-4 w-4"} /> Actualiser
        </Button>
      </div>

      {erreur && (
        <p className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {erreur}
        </p>
      )}

      {Object.keys(revenus).length > 0 && (
        <div className="flex flex-wrap gap-3">
          {Object.entries(revenus).map(([devise, total]) => (
            <div key={devise} className="rounded-xl border bg-card px-5 py-3">
              <p className="text-xs text-muted-foreground">Abonnements actifs</p>
              <p className="text-xl font-bold">{formaterMontant(total, devise as Devise)}</p>
            </div>
          ))}
        </div>
      )}

      <Card className="glass border-0">
        <CardHeader>
          <CardTitle className="text-base">
            À valider {attente.length > 0 && <Badge variant="warning">{attente.length}</Badge>}
          </CardTitle>
          <CardDescription>
            Activez dès que le versement est constaté : l&apos;abonnement démarre
            à cet instant.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {chargement && lignes.length === 0 ? (
            <p className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Chargement…
            </p>
          ) : attente.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">Aucune demande en attente.</p>
          ) : (
            <div className="divide-y">
              {attente.map((l) => (
                <div key={l.id} className="flex flex-wrap items-center gap-3 py-4">
                  <div className="min-w-0 grow basis-full sm:basis-0">
                    <p className="font-semibold">{l.org_name ?? "Organisation supprimée"}</p>
                    <p className="text-xs text-muted-foreground">
                      {planParId(l.plan, catalogue.plans)?.nom ?? l.plan} ·{" "}
                      {l.period === "lifetime" ? "à vie" : l.period === "yearly" ? "annuel" : "mensuel"} ·{" "}
                      {MOYENS[l.method] ?? l.method} · demandé le {date(l.created_at)}
                    </p>
                    {l.reference && (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Référence : <span className="font-mono">{l.reference}</span>
                      </p>
                    )}
                  </div>
                  <span className="font-bold">{formaterMontant(l.amount, l.currency)}</span>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => agir(l.id, "activate")} disabled={enCours === l.id}>
                      {enCours === l.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      Activer
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => agir(l.id, "cancel")}
                      disabled={enCours === l.id}
                    >
                      <XCircle className="h-3.5 w-3.5" /> Refuser
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {autres.length > 0 && (
        <Card className="glass border-0">
          <CardHeader>
            <CardTitle className="text-base">Tous les abonnements</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="divide-y">
              {autres.map((l) => (
                <div key={l.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                  {/* `min-w-0` autorisait ce nom à se comprimer jusqu'à une
                      colonne d'une lettre — « S o f t w a r e 4 u » sur la
                      hauteur d'un écran. La ligne passe déjà à la ligne
                      (flex-wrap) : il suffit de lui donner un plancher. */}
                  <span className="min-w-[10rem] flex-1 font-medium">
                    {l.org_name ?? "Organisation supprimée"}
                  </span>
                  <span className="text-muted-foreground">
                    {planParId(l.plan, catalogue.plans)?.nom ?? l.plan}
                  </span>
                  <span className="text-muted-foreground">
                    {formaterMontant(l.amount, l.currency)}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {l.period === "lifetime"
                      ? "sans échéance"
                      : `jusqu'au ${date(l.expires_at)}`}
                  </span>
                  <Badge variant={STATUTS[l.status].variant} className="text-[10px]">
                    {STATUTS[l.status].label}
                  </Badge>
                  {l.status === "ACTIVE" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => agir(l.id, "cancel")}
                      disabled={enCours === l.id}
                    >
                      Résilier
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </PageTransition>
  );
}
