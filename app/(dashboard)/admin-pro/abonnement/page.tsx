"use client";

import * as React from "react";
import { Banknote, CheckCircle2, Clock, CreditCard, Loader2, Smartphone, Wallet } from "lucide-react";
import { PageTransition } from "@/components/animations";
import { PricingPlans } from "@/components/pricing-plans";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  CATALOGUE_DEFAUT, fetchCatalogue, formaterMontant, montant, planParId,
  type Catalogue, type Devise, type Periode, type Plan,
} from "@/lib/plans";
import { cn } from "@/lib/utils";
import { redirectToStripe, StripeButton } from "@/components/stripe-button";

// ============================================================
// Abonnement de l'organisation.
//
// Stripe confirme les paiements en ligne ; les autres moyens restent manuels.
// ============================================================

interface Abonnement {
  id: string;
  plan: string;
  period: Periode;
  status: "PENDING" | "ACTIVE" | "EXPIRED" | "CANCELLED";
  amount: number;
  currency: Devise;
  method: string;
  startedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}

const MOYENS = [
  { id: "transfer", label: "Virement bancaire", icon: Banknote, note: "Coordonnées envoyées par email après la demande." },
  { id: "mobile_money", label: "Mobile money", icon: Smartphone, note: "Orange Money, MTN, Wave, Moov." },
  { id: "card", label: "Carte bancaire", icon: CreditCard, note: "Visa, Mastercard." },
  { id: "paypal", label: "PayPal", icon: Wallet, note: "Depuis votre compte PayPal." },
];

const STATUTS: Record<Abonnement["status"], { label: string; variant: "success" | "warning" | "secondary" }> = {
  ACTIVE: { label: "Actif", variant: "success" },
  PENDING: { label: "En attente de validation", variant: "warning" },
  EXPIRED: { label: "Expiré", variant: "secondary" },
  CANCELLED: { label: "Résilié", variant: "secondary" },
};

function formaterDate(v: string | null): string {
  if (!v) return "—";
  const d = new Date(v);
  return Number.isFinite(d.getTime()) ? d.toLocaleDateString("fr-FR") : "—";
}

export default function AbonnementPage() {
  const [actif, setActif] = React.useState<Abonnement | null>(null);
  const [attente, setAttente] = React.useState<Abonnement | null>(null);
  const [historique, setHistorique] = React.useState<Abonnement[]>([]);
  const [chargement, setChargement] = React.useState(true);
  const [erreur, setErreur] = React.useState<string | null>(null);
  // Les noms des formules viennent du catalogue publié, pas du code : le
  // Super Admin les renomme et en ajoute.
  const [catalogue, setCatalogue] = React.useState<Catalogue>(CATALOGUE_DEFAUT);

  // Formule retenue, en attente de confirmation du moyen de paiement
  const [choix, setChoix] = React.useState<{ plan: Plan; periode: Periode; devise: Devise } | null>(null);
  const [moyen, setMoyen] = React.useState("transfer");
  const [reference, setReference] = React.useState("");
  const [envoi, setEnvoi] = React.useState(false);
  const [stripeEnabled, setStripeEnabled] = React.useState(false);

  const charger = React.useCallback(async () => {
    setChargement(true);
    setErreur(null);
    try {
      const res = await fetch("/api/admin/subscription", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Chargement impossible.");
      setActif(data.subscription ?? null);
      setAttente(data.pending ?? null);
      setHistorique(data.history ?? []);
      setStripeEnabled(Boolean(data.stripeEnabled));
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


  /** Moyen de règlement d'une demande déjà déposée — la formule ne bouge pas. */
  async function majMoyen(id: string) {
    setEnvoi(true);
    setErreur(null);
    try {
      const res = await fetch("/api/admin/subscription", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ method: id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Enregistrement impossible.");
      await charger();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Erreur inattendue.");
    } finally {
      setEnvoi(false);
    }
  }

  async function souscrire() {
    if (!choix) return;
    setEnvoi(true);
    setErreur(null);
    try {
      const res = await fetch("/api/admin/subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan: choix.plan.id,
          period: choix.periode,
          currency: choix.devise,
          method: moyen,
          reference,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Souscription impossible.");
      setChoix(null);
      setReference("");
      await charger();
      if (moyen === "card" && stripeEnabled) {
        await redirectToStripe("/api/stripe/checkout", { kind: "subscription", subscriptionId: data.subscriptionId });
      }
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Erreur inattendue.");
    } finally {
      setEnvoi(false);
    }
  }

  if (chargement) {
    return (
      <PageTransition className="mx-auto max-w-5xl px-4 py-8">
        <Card className="glass border-0">
          <CardContent className="flex items-center gap-3 p-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Chargement de votre abonnement…
          </CardContent>
        </Card>
      </PageTransition>
    );
  }

  return (
    <PageTransition className="mx-auto max-w-5xl space-y-8 px-4 py-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Mon abonnement</h1>
        <p className="mt-1 text-muted-foreground">
          Ce que votre organisation paie pour diffuser ses formations. Les frais
          d&apos;IA restent à part : ils passent par vos propres clés.
        </p>
      </div>

      {erreur && (
        <p className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {erreur}
        </p>
      )}

      {/* État courant */}
      {stripeEnabled && historique.some((h) => h.method === "stripe") && (
        <StripeButton endpoint="/api/stripe/portal">Gérer la facturation et la résiliation</StripeButton>
      )}
      {(actif || attente) && (
        <Card className={cn("border-0", actif ? "glass" : "border border-amber-300 bg-amber-50")}>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center gap-3">
              <CardTitle className="text-lg">
                {actif ? planParId(actif.plan, catalogue.plans)?.nom ?? actif.plan : "Demande en cours"}
              </CardTitle>
              <Badge variant={STATUTS[(actif ?? attente)!.status].variant}>
                {STATUTS[(actif ?? attente)!.status].label}
              </Badge>
            </div>
            <CardDescription>
              {actif ? (
                actif.period === "lifetime" ? (
                  <>Licence à vie — aucune échéance. Depuis le {formaterDate(actif.startedAt)}.</>
                ) : (
                  <>
                    {formaterMontant(actif.amount, actif.currency)}{" "}
                    {actif.period === "yearly" ? "par an" : "par mois"} — prochaine
                    échéance le {formaterDate(actif.expiresAt)}.
                  </>
                )
              ) : (
                <>
                  {formaterMontant(attente!.amount, attente!.currency)} — nous validons
                  votre paiement puis l&apos;abonnement démarre.
                </>
              )}
            </CardDescription>
          </CardHeader>
          {attente && (
            <CardContent className="space-y-4">
              {stripeEnabled && <StripeButton endpoint="/api/stripe/checkout" body={{ kind: "subscription", subscriptionId: attente.id }}>Payer avec Stripe</StripeButton>}
              <p className="flex items-start gap-2 text-sm text-amber-900">
                <Clock className="mt-0.5 h-4 w-4 shrink-0" />
                {stripeEnabled
                  ? "Votre demande est enregistrée. Payez avec Stripe pour une activation automatique, ou indiquez un règlement externe pour une validation manuelle."
                  : "Votre demande est enregistrée. Indiquez votre moyen de règlement pour une validation manuelle après réception."}
              </p>

              {/* Une formule choisie à l'inscription arrivait ici figée : la
                  grille est verrouillée tant qu'une demande est en attente, et
                  rien ne permettait de dire comment on payait. */}
              <div>
                <p className="mb-2 text-sm font-medium text-amber-900">
                  Comment réglez-vous ?
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {MOYENS.map((m) => {
                    const Icon = m.icon;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => majMoyen(m.id)}
                        disabled={envoi}
                        className={cn(
                          "flex items-start gap-3 rounded-lg border-2 bg-white/60 p-3 text-left transition-colors",
                          attente.method === m.id
                            ? "border-primary bg-primary/5"
                            : "border-border hover:border-primary/40"
                        )}
                      >
                        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                        <span className="min-w-0">
                          <span className="block text-sm font-medium">{m.label}</span>
                          <span className="block text-[11px] text-muted-foreground">{m.note}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          )}
        </Card>
      )}

      {/* Confirmation du moyen de paiement */}
      {choix ? (
        <Card className="glass border-primary/20">
          <CardHeader>
            <CardTitle>
              {choix.plan.nom} ·{" "}
              {choix.periode === "lifetime"
                ? "licence à vie"
                : choix.periode === "yearly"
                  ? "abonnement annuel"
                  : "abonnement mensuel"}
            </CardTitle>
            <CardDescription>
              Montant à régler :{" "}
              <strong>
                {formaterMontant(
                  montant(choix.plan, choix.periode, choix.devise, catalogue.lifetime.prix),
                  choix.devise
                )}
              </strong>
              {choix.periode === "lifetime" && " — paiement unique, aucune échéance"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div>
              <p className="mb-2 text-sm font-medium">Comment souhaitez-vous régler ?</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {MOYENS.map((m) => {
                  const Icon = m.icon;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMoyen(m.id)}
                      className={cn(
                        "flex items-start gap-3 rounded-lg border-2 p-3 text-left transition-colors",
                        moyen === m.id ? "border-primary bg-primary/5" : "border-border hover:border-primary/40"
                      )}
                    >
                      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">{m.label}</span>
                        <span className="block text-[11px] text-muted-foreground">{m.note}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-sm font-medium">Référence du paiement (optionnel)</p>
              <Input
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Numéro de transaction, nom du titulaire…"
              />
              <p className="text-[11px] text-muted-foreground">
                Elle nous permet de rapprocher votre versement plus vite.
              </p>
            </div>

            {moyen === "card" && stripeEnabled && (
              <p className="text-sm text-muted-foreground">
                {choix.periode === "lifetime" ? "Paiement unique sécurisé sur Stripe." : "L’abonnement se renouvelle automatiquement. Vous pourrez le résilier depuis le portail de facturation."}
              </p>
            )}

            <div className="flex flex-wrap gap-3">
              <Button onClick={souscrire} disabled={envoi}>
                {envoi ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                {envoi ? "Envoi…" : moyen === "card" && stripeEnabled ? "Continuer vers Stripe" : "Confirmer la demande"}
              </Button>
              <Button variant="outline" onClick={() => setChoix(null)} disabled={envoi}>
                Changer de formule
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <PricingPlans
          planActuel={actif?.plan ?? null}
          actionLabel={actif ? "Passer à cette formule" : "Souscrire"}
          occupe={Boolean(attente)}
          onChoisir={(plan, periode, devise) => {
            setChoix({ plan, periode, devise });
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      )}

      {attente && !choix && (
        <p className="text-center text-sm text-muted-foreground">
          Une demande est déjà en attente : elle doit être validée ou annulée avant
          d&apos;en créer une autre.
        </p>
      )}

      {/* Historique */}
      {historique.length > 0 && (
        <Card className="glass border-0">
          <CardHeader>
            <CardTitle className="text-base">Historique</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="divide-y">
              {historique.map((h) => (
                <div key={h.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                  <span className="font-medium">{planParId(h.plan, catalogue.plans)?.nom ?? h.plan}</span>
                  <span className="text-muted-foreground">
                    {h.period === "lifetime" ? "à vie" : h.period === "yearly" ? "annuel" : "mensuel"}
                  </span>
                  <span className="text-muted-foreground">
                    {formaterMontant(h.amount, h.currency)}
                  </span>
                  <span className="ml-auto text-xs text-muted-foreground">
                    {formaterDate(h.createdAt)}
                  </span>
                  <Badge variant={STATUTS[h.status].variant} className="text-[10px]">
                    {STATUTS[h.status].label}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </PageTransition>
  );
}
