"use client";

import * as React from "react";
import { Check, Infinity as InfinityIcon, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  CATALOGUE_DEFAUT, DEVISES,
  fetchCatalogue, formaterMontant, moisOfferts, montant,
  type Catalogue, type Devise, type Periode, type Plan,
} from "@/lib/plans";
import { cn } from "@/lib/utils";

// ============================================================
// Grille tarifaire des organisations.
//
// Le même composant sert la page publique et l'espace Admin PRO : la
// première appelle à l'inscription, la seconde souscrit réellement. Deux
// grilles séparées auraient fini par afficher deux prix différents.
//
// Le contenu vient du catalogue publié par le Super Admin ; les valeurs du
// code ne servent que de point de départ.
// ============================================================

export function PricingPlans({
  onChoisir,
  actionLabel,
  planActuel,
  occupe,
  catalogue: fourni,
}: {
  /** Absent : les boutons mènent à l'inscription */
  onChoisir?: (plan: Plan, periode: Periode, devise: Devise) => void;
  /** Remplace le libellé de bouton du catalogue */
  actionLabel?: string;
  /** Identifiant de la formule déjà souscrite, pour la marquer */
  planActuel?: string | null;
  /** Une souscription est en cours d'envoi */
  occupe?: boolean;
  /** Aperçu de l'éditeur : catalogue en cours d'édition, non publié */
  catalogue?: Catalogue;
}) {
  const [periode, setPeriode] = React.useState<Periode>("yearly");
  const [devise, setDevise] = React.useState<Devise>("EUR");
  const [charge, setCharge] = React.useState<Catalogue>(CATALOGUE_DEFAUT);

  React.useEffect(() => {
    if (fourni) return; // l'éditeur pilote l'aperçu lui-même
    fetchCatalogue().then(setCharge).catch(() => {});
  }, [fourni]);

  const cat = fourni ?? charge;
  const libelle = actionLabel ?? cat.textes.bouton;

  return (
    <div className="space-y-8">
      {/* Sélecteurs */}
      <div className="flex flex-wrap items-center justify-center gap-4">
        <div className="inline-flex rounded-full border border-gray-200 bg-white p-1 shadow-sm">
          {([
            { key: "monthly" as Periode, label: cat.textes.mensuel },
            { key: "yearly" as Periode, label: cat.textes.annuel },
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

      {periode === "yearly" && cat.textes.economie && (
        <p className="text-center text-sm text-emerald-600">{cat.textes.economie}</p>
      )}

      {/* Formules */}
      <div
        className={cn(
          "grid gap-6",
          cat.plans.length >= 3 ? "lg:grid-cols-3" : cat.plans.length === 2 ? "sm:grid-cols-2" : ""
        )}
      >
        {cat.plans.map((plan) => {
          const prix = montant(plan, periode, devise, cat.lifetime.prix);
          const actuel = planActuel === plan.id;
          return (
            <div
              key={plan.id}
              className={cn(
                "relative flex flex-col rounded-t-lg rounded-b-3xl border border-t-4 bg-white p-7 shadow-lg shadow-slate-900/5 transition-all",
                plan.vedette
                  ? "border-[#0f1f3d] border-t-[#ff883c] shadow-lg lg:-translate-y-2"
                  : "border-gray-200 border-t-[#0f1f3d] hover:shadow-md"
              )}
            >
              {plan.vedette && cat.textes.vedette && (
                <Badge className="absolute -top-3 left-1/2 -translate-x-1/2 bg-[#0f1f3d] text-white">
                  {cat.textes.vedette}
                </Badge>
              )}

              <h3 className="text-lg font-extrabold text-[#0f1f3d]">{plan.nom}</h3>
              <p className="mt-1 text-sm text-gray-500">{plan.accroche}</p>

              <div className="mt-5">
                <span className="text-3xl font-extrabold text-[#0f1f3d]">
                  {formaterMontant(prix, devise)}
                </span>
                <span className="ml-1.5 text-sm text-gray-500">
                  {periode === "yearly" ? "/ an" : "/ mois"}
                </span>
                {periode === "yearly" && moisOfferts(plan, devise) > 0 && (
                  <p className="mt-1 text-xs font-medium text-emerald-600">
                    soit {moisOfferts(plan, devise)} mois offerts
                  </p>
                )}
              </div>

              <ul className="mt-5 flex-1 space-y-2.5">
                {plan.avantages.map((a, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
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
                        // La devise voyage avec la formule : sans elle, une
                        // organisation qui compare en FCFA se retrouvait
                        // devant un montant en euros à l'inscription.
                        window.location.href = `/register?plan=${plan.id}&period=${periode}&currency=${devise}`;
                      }
                }
              >
                {actuel ? "Formule en cours" : libelle}
              </Button>
            </div>
          );
        })}
      </div>

      {/* Licence à vie */}
      {cat.lifetime.actif && (
        <div className="rounded-3xl border border-[#0f1f3d]/30 bg-gradient-to-br from-[#0f1f3d] to-[#1a3875] p-6 text-white sm:p-8">
          {/* `flex-wrap` ne suffisait pas : avec `flex-1 min-w-0`, la colonne
              de gauche se comprimait à une centaine de pixels au lieu de
              passer à la ligne — « À vie » tombait un mot par ligne et le
              prix venait chevaucher le bouton. Les deux blocs s'empilent
              donc franchement sous 640 px. */}
          <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <InfinityIcon className="h-5 w-5 shrink-0" />
                <h3 className="break-words text-xl font-extrabold">{cat.lifetime.nom}</h3>
                <Badge className="bg-amber-400 text-[#0f1f3d]">
                  <Sparkles className="h-3 w-3" /> {cat.textes.paiementUnique}
                </Badge>
              </div>
              <p className="mt-1 text-sm text-blue-200/80">{cat.lifetime.accroche}</p>
              <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                {cat.lifetime.avantages.map((a, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-blue-100">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                    {a}
                  </li>
                ))}
              </ul>
            </div>

            <div className="shrink-0 text-left sm:text-right">
              <p className="text-3xl font-extrabold">
                {formaterMontant(cat.lifetime.prix[devise], devise)}
              </p>
              <p className="text-xs text-blue-200/70">{cat.textes.paiementUnique}</p>
              <Button
                className="mt-4 w-full rounded-full bg-amber-400 px-6 text-[#0f1f3d] hover:bg-amber-300 sm:w-auto"
                disabled={occupe}
                onClick={
                  onChoisir
                    ? () => onChoisir(cat.plans[cat.plans.length - 1], "lifetime", devise)
                    : () => {
                        const dernier = cat.plans[cat.plans.length - 1];
                        window.location.href = `/register?plan=${dernier?.id ?? ""}&period=lifetime&currency=${devise}`;
                      }
                }
              >
                {libelle}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
