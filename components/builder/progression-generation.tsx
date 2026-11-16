"use client";

import * as React from "react";
import { Check, Loader2, Minus, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  LIBELLES,
  PHASES,
  dureeHumaine,
  pourcentage,
  restantHumain,
  tempsRestant,
  type Etats,
  type Phase,
} from "@/lib/progression-generation";
import { cn } from "@/lib/utils";

// ============================================================
// L'écran d'attente de la génération.
//
// Il répond à trois questions, dans cet ordre : où en est-on (le
// pourcentage), combien de temps encore (l'estimation), et que se passe-t-il
// à l'instant (l'étape, et l'IA qui travaille). La troisième compte autant
// que les deux autres : c'est elle qui distingue une attente d'une panne.
//
// Le calcul vit dans lib/progression-generation.ts ; ici, seulement
// l'affichage et l'horloge.
// ============================================================

export function ProgressionGeneration({
  etats,
  debut,
  action,
  via,
  onArreter,
  arretDemande,
}: {
  etats: Etats;
  /** Instant du lancement. */
  debut: number;
  /** Ce qui se passe à l'instant, en clair. */
  action: string;
  /** L'IA qui répond en ce moment — « OpenRouter — anthropic/claude-sonnet-5.5 ». */
  via?: string | null;
  onArreter?: () => void;
  arretDemande?: boolean;
}) {
  // Une horloge propre à l'écran : le pourcentage et le temps écoulé
  // avancent même quand aucune réponse n'arrive.
  const [maintenant, setMaintenant] = React.useState(() => Date.now());
  React.useEffect(() => {
    const t = window.setInterval(() => setMaintenant(Date.now()), 500);
    return () => window.clearInterval(t);
  }, []);

  const pct = pourcentage(etats, maintenant);
  const restant = tempsRestant(debut, pct, maintenant);
  const ecoule = Math.max(0, (maintenant - debut) / 1000);
  const visibles = PHASES.filter((p) => etats[p].etat !== "saute");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="flex items-baseline gap-3">
          <span className="text-5xl font-bold tabular-nums tracking-tight text-primary" aria-hidden>
            {pct}
            <span className="text-2xl font-semibold">&nbsp;%</span>
          </span>
          <span className="text-sm text-muted-foreground">
            {restant != null ? `${restantHumain(restant)} restantes` : "estimation en cours…"}
          </span>
        </div>
        <span className="text-xs tabular-nums text-muted-foreground">
          écoulé : {dureeHumaine(ecoule)}
        </span>
      </div>

      <div
        role="progressbar"
        aria-label="Avancement de la génération du cours"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-valuetext={`${pct} pour cent — ${action}`}
        className="h-2.5 w-full overflow-hidden rounded-full bg-secondary"
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-[hsl(var(--brand-primary))] to-[hsl(var(--brand-secondary))] transition-[width] duration-500 ease-out motion-reduce:transition-none"
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Ce qui se passe à l'instant. `aria-live` : un lecteur d'écran
          l'annonce quand l'étape change, sans relire le pourcentage toutes
          les demi-secondes. */}
      <div className="min-h-[2.5rem]" aria-live="polite">
        <p className="text-sm font-medium">{action}</p>
        {via && <p className="mt-0.5 truncate text-xs text-muted-foreground">Par {via}</p>}
      </div>

      <ol className="grid gap-1.5 sm:grid-cols-2">
        {visibles.map((phase) => (
          <Etape key={phase} phase={phase} etats={etats} />
        ))}
      </ol>

      {onArreter && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <p className="min-w-0 flex-1 basis-56 text-xs text-muted-foreground">
            Vous pouvez laisser cet onglet ouvert et travailler ailleurs. Rien n&apos;est
            enregistré tant que vous n&apos;ouvrez pas le cours dans l&apos;éditeur.
          </p>
          <Button variant="outline" size="sm" onClick={onArreter} disabled={arretDemande}>
            <Square className="h-3.5 w-3.5" />
            {arretDemande ? "Arrêt en cours…" : "Arrêter"}
          </Button>
        </div>
      )}
    </div>
  );
}

function Etape({ phase, etats }: { phase: Phase; etats: Etats }) {
  const e = etats[phase];
  const fini = e.etat === "fini";
  const enCours = e.etat === "encours";
  // Le compteur n'a de sens que pour les étapes faites de plusieurs unités.
  const compteur = e.total > 1 ? `${Math.min(e.total, Math.floor(e.fait))} / ${e.total}` : null;

  return (
    <li
      className={cn(
        "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm",
        enCours && "bg-primary/5",
        !fini && !enCours && "text-muted-foreground"
      )}
    >
      <span
        className={cn(
          "flex h-5 w-5 shrink-0 items-center justify-center rounded-full",
          fini && "bg-emerald-500 text-white",
          enCours && "text-primary",
          !fini && !enCours && "border border-border"
        )}
        aria-hidden
      >
        {fini ? (
          <Check className="h-3 w-3" strokeWidth={3} />
        ) : enCours ? (
          <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
        ) : (
          <Minus className="h-3 w-3 opacity-0" />
        )}
      </span>
      <span className={cn("min-w-0 flex-1 truncate", enCours && "font-medium")}>{LIBELLES[phase]}</span>
      {compteur && <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{compteur}</span>}
      <span className="sr-only">
        {fini ? "terminé" : enCours ? "en cours" : "à venir"}
      </span>
    </li>
  );
}
