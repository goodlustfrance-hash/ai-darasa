"use client";

import * as React from "react";
import { Check, Infinity as InfinityIcon, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DEVISES, LIFETIME, PLANS,
  formaterMontant, moisOfferts, montant,
  type Devise, type Periode, type Plan,
} from "@/lib/plans";
import { cn } from "@/lib/utils";

// ============================================================
// Grille tarifaire des organisations.
//
// Le même composant sert la page publique et l'espace Admin PRO : la
// première appelle à l'inscription, la seconde souscrit réellement. Deux
// grilles séparées auraient fini par afficher deux prix différents.
// ============================================================

export function PricingPlans({
  onChoisir,
  actionLabel = "Choisir cette formule",
  planActuel,
  occupe,
}: {
  /** Absent : les boutons mènent à l'inscription */
  onChoisir?: (plan: Plan, periode: Periode, devise: Devise) => void;
  actionLabel?: string;
  /** Identifiant de la formule déjà souscrite, pour la marquer */
  planActuel?: string | null;
  /** Une souscription est en cours d'envoi */
  occupe?: boolean;
}) {
  const [periode, setPeriode] = React.useState<Periode>("yearly");
  const [devise, setDevise] = React.useState<Devise>("EUR");

  return (
    <div className="space-y-8">
      {/* Sélecteurs */}
      <div className="flex flex-wrap items-center justify-center gap-4">
        <div className="inline-flex rounded-full border border-gray-200 bg-white p-1 shadow-sm">
          {([
            { key: "monthly" as Periode, label: "Mensuel" },
            { key: "yearly" as Periode, label: "Annuel" },
          ]).map((o) => (
            <button
              key={o.key}
              type="button"
              onClick={() => setPeriode(o.key)}
              className={cn(
                "rounded-full px-5 py-2 text-sm font-semibold transition-colors",
                periode === o.key ? "bg-[#0f1f3d] text-white" : "text-gray-600 hover:text-gray-900"
              )}
            >
              {o.label}
            </button>
          ))}
        </div>

        <select
          value={devise}
          onChange={(e) => setDevise(e.target.value as Devise)}
          aria-label="Devise"
          className="h-10 rounded-full border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 shadow-sm"
        >
          {(Object.keys(DEVISES) as Devise[]).map((d) => (
            <option key={d} value={d}>
              {DEVISES[d].label}
            </option>
          ))}
        </select>
      </div>

      {periode === "yearly" && (
        <p className="text-center text-sm text-emerald-600">
          Deux mois offerts sur chaque formule payée à l&apos;année.
        </p>
      )}

      {/* Formules */}
      <div className="grid gap-6 lg:grid-cols-3">
        {PLANS.map((plan) => {
          const prix = montant(plan, periode, devise);
          const actuel = planActuel === plan.id;
          return (
            <div
              key={plan.id}
              className={cn(
                "relative flex flex-col rounded-2xl border bg-white p-6 shadow-sm transition-all",
                plan.vedette
                  ? "border-[#0f1f3d] shadow-lg lg:-translate-y-2"
                  : "border-gray-200 hover:shadow-md"
              )}
            >
              {plan.vedette && (
                <Badge className="absolute -top-3 left-1/2 -translate-x-1/2 bg-[#0f1f3d] text-white">
                  Le plus choisi
                </Badge>
              )}

              <h3 className="text-lg font-extrabold text-[#0f1f3d]">{plan.nom}</h3>
              <p className="mt-1 text-sm text-gray-500">{plan.accroche}</p>

              <div className="mt-5">
                <span className="text-3xl font-extrabold text-[#0f1f3d]">
                  {formaterMontant(prix, devise)}
                </span>
                <span className="ml-1.5 text-sm text-gray-500">
                  {periode === "yearly" ? "par an" : "par mois"}
                </span>
                {periode === "yearly" && moisOfferts(plan, devise) > 0 && (
                  <p className="mt-1 text-xs font-medium text-emerald-600">
                    soit {moisOfferts(plan, devise)} mois offerts
                  </p>
                )}
              </div>

              <ul className="mt-5 flex-1 space-y-2.5">
                {plan.avantages.map((a) => (
                  <li key={a} className="flex items-start gap-2 text-sm text-gray-700">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    {a}
                  </li>
                ))}
              </ul>

              <Button
                className={cn(
                  "mt-6 w-full rounded-full",
                  plan.vedette ? "bg-[#0f1f3d] text-white hover:bg-[#1a3060]" : ""
                )}
                variant={plan.vedette ? "default" : "outline"}
                disabled={actuel || occupe}
                onClick={
                  onChoisir
                    ? () => onChoisir(plan, periode, devise)
                    : () => {
                        window.location.href = `/register?plan=${plan.id}&period=${periode}`;
                      }
                }
              >
                {actuel ? "Formule en cours" : actionLabel}
              </Button>
            </div>
          );
        })}
      </div>

      {/* Licence à vie */}
      <div className="rounded-2xl border-2 border-dashed border-[#0f1f3d]/30 bg-gradient-to-br from-[#0f1f3d] to-[#1a3875] p-8 text-white">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <InfinityIcon className="h-5 w-5" />
              <h3 className="text-xl font-extrabold">{LIFETIME.nom}</h3>
              <Badge className="bg-amber-400 text-[#0f1f3d]">
                <Sparkles className="h-3 w-3" /> Offre unique
              </Badge>
            </div>
            <p className="mt-1 text-sm text-blue-200/80">{LIFETIME.accroche}</p>
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {LIFETIME.avantages.map((a) => (
                <li key={a} className="flex items-start gap-2 text-sm text-blue-100">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  {a}
                </li>
              ))}
            </ul>
          </div>

          <div className="shrink-0 text-right">
            <p className="text-3xl font-extrabold">
              {formaterMontant(LIFETIME.prix[devise], devise)}
            </p>
            <p className="text-xs text-blue-200/70">paiement unique</p>
            <Button
              className="mt-4 rounded-full bg-amber-400 px-6 text-[#0f1f3d] hover:bg-amber-300"
              disabled={occupe}
              onClick={
                onChoisir
                  ? () => onChoisir(PLANS[PLANS.length - 1], "lifetime", devise)
                  : () => {
                      window.location.href = "/register?plan=illimite&period=lifetime";
                    }
              }
            >
              {actionLabel}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
