"use client";

import * as React from "react";
import { CheckCircle2, ClipboardCheck, Clock, Loader2, PenLine, RotateCcw } from "lucide-react";
import { PageTransition } from "@/components/animations";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { REPONSE_MAX } from "@/lib/exercices";
import type { EnvoiExercice } from "@/lib/exercices";
import { chargerEnvoisFormateur, corrigerEnvoi } from "@/lib/exercices-client";
import type { FiltreEnvois } from "@/lib/exercices-client";
import { cn } from "@/lib/utils";

// ============================================================
// Exercices à corriger.
//
// Les réponses que les apprenants ont rendues aux exercices pratiques. Le
// formateur lit la consigne et la réponse, écrit sa correction, puis valide
// ou demande une reprise : l'apprenant est prévenu par courriel et retrouve
// la correction sous l'exercice, dans la leçon.
//
// Les plus anciennes en premier : c'est celui qui attend depuis le plus
// longtemps qu'on sert d'abord.
// ============================================================

const FILTRES: { id: FiltreEnvois; label: string }[] = [
  { id: "attente", label: "À corriger" },
  { id: "corriges", label: "Corrigés" },
  { id: "tous", label: "Tous" },
];

function jour(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

export default function ExercicesPage() {
  const [filtre, setFiltre] = React.useState<FiltreEnvois>("attente");
  const [envois, setEnvois] = React.useState<EnvoiExercice[] | null>(null);
  const [enAttente, setEnAttente] = React.useState(0);
  const [erreur, setErreur] = React.useState<string | null>(null);

  const charger = React.useCallback((f: FiltreEnvois) => {
    setErreur(null);
    chargerEnvoisFormateur(f)
      .then((d) => {
        setEnvois(d.envois);
        setEnAttente(d.enAttente);
      })
      .catch((e) => {
        setEnvois([]);
        setErreur(e instanceof Error ? e.message : "Impossible de charger les réponses.");
      });
  }, []);

  React.useEffect(() => {
    setEnvois(null);
    charger(filtre);
  }, [filtre, charger]);

  /** Une correction vient d'être enregistrée. */
  function corrige(maj: EnvoiExercice, avant: EnvoiExercice) {
    setEnvois((liste) =>
      // La réponse corrigée reste à l'écran, avec son nouvel état : la faire
      // disparaître sous le curseur laisserait douter que la correction soit
      // partie. Elle quittera « À corriger » au prochain chargement.
      // Le serveur ne renvoie pas le nom de l'apprenant : on garde celui qu'on avait.
      (liste ?? []).map((e) =>
        e.id === maj.id ? { ...e, ...maj, apprenant: e.apprenant, formation: e.formation } : e
      )
    );
    if (avant.statut === "SUBMITTED") setEnAttente((n) => Math.max(0, n - 1));
  }

  return (
    <PageTransition className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="flex items-center gap-3 text-3xl font-bold tracking-tight">
          <ClipboardCheck className="h-7 w-7 text-primary" /> Exercices à corriger
        </h1>
        <p className="mt-1 text-muted-foreground">
          Les réponses de vos apprenants aux exercices pratiques. Validez-les ou demandez une
          reprise : ils reçoivent votre correction par courriel et la retrouvent dans la leçon.
        </p>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filtrer les réponses">
        {FILTRES.map((f) => (
          <button
            key={f.id}
            type="button"
            role="tab"
            aria-selected={filtre === f.id}
            onClick={() => setFiltre(f.id)}
            className={cn(
              "inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-colors",
              filtre === f.id
                ? "border-primary/40 bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground"
            )}
          >
            {f.label}
            {f.id === "attente" && enAttente > 0 && (
              <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-bold tabular-nums text-primary-foreground">
                {enAttente}
              </span>
            )}
          </button>
        ))}
      </div>

      {erreur && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive"
        >
          {erreur}
        </div>
      )}

      {envois === null ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Chargement des réponses…
        </p>
      ) : envois.length === 0 && !erreur ? (
        <Card className="glass border-0">
          <CardContent className="space-y-2 p-8 text-center">
            <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500" />
            <p className="font-semibold">
              {filtre === "attente"
                ? "Aucune réponse n'attend votre correction."
                : "Aucune réponse pour le moment."}
            </p>
            <p className="mx-auto max-w-md text-sm text-muted-foreground">
              Dès qu&apos;un apprenant répond à un exercice pratique d&apos;une de vos formations, sa
              réponse arrive ici et vous êtes prévenu par courriel.
            </p>
          </CardContent>
        </Card>
      ) : (
        <ul className="space-y-4">
          {envois.map((e) => (
            <li key={e.id}>
              <FicheEnvoi envoi={e} onCorrige={(maj) => corrige(maj, e)} />
            </li>
          ))}
        </ul>
      )}
    </PageTransition>
  );
}

function FicheEnvoi({
  envoi,
  onCorrige,
}: {
  envoi: EnvoiExercice;
  onCorrige: (maj: EnvoiExercice) => void;
}) {
  const dejaCorrige = envoi.statut !== "SUBMITTED";
  // Une réponse déjà corrigée se relit ; on ne rouvre le champ que sur demande.
  const [ouvert, setOuvert] = React.useState(!dejaCorrige);
  const [correction, setCorrection] = React.useState(envoi.correction ?? "");
  const [enCours, setEnCours] = React.useState<"VALIDATED" | "TO_REVISE" | null>(null);
  const [erreur, setErreur] = React.useState<string | null>(null);

  async function decider(statut: "VALIDATED" | "TO_REVISE") {
    if (enCours) return;
    if (statut === "TO_REVISE" && !correction.trim()) {
      setErreur("Indiquez à l'apprenant ce qu'il doit reprendre.");
      return;
    }
    setEnCours(statut);
    setErreur(null);
    try {
      onCorrige(await corrigerEnvoi(envoi.id, statut, correction));
      setOuvert(false);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "La correction n'a pas pu être enregistrée.");
    } finally {
      setEnCours(null);
    }
  }

  return (
    <Card className="glass border-0">
      <CardContent className="space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-semibold" data-no-translate>
              {envoi.apprenant?.nom ?? "Apprenant"}
            </p>
            <p className="text-sm text-muted-foreground" data-no-translate>
              {envoi.formation} › {envoi.lecon}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {/* Deux éléments et non un seul texte : la traduction reconnaît
                  chaque phrase à part, pas leur mise bout à bout. */}
              <span>Reçue le {jour(envoi.envoye_le)}</span>
              {envoi.tentative > 1 && <span> · version {envoi.tentative}, après reprise</span>}
            </p>
          </div>
          {envoi.statut === "VALIDATED" ? (
            <Badge variant="success" className="gap-1">
              <CheckCircle2 className="h-3 w-3" /> Validé
            </Badge>
          ) : envoi.statut === "TO_REVISE" ? (
            <Badge variant="warning" className="gap-1">
              <RotateCcw className="h-3 w-3" /> Reprise demandée
            </Badge>
          ) : (
            <Badge className="gap-1">
              <Clock className="h-3 w-3" /> À corriger
            </Badge>
          )}
        </div>

        <details className="rounded-lg border bg-card/60">
          <summary className="cursor-pointer px-4 py-2.5 text-sm font-medium text-muted-foreground hover:text-foreground">
            Voir la consigne de l&apos;exercice
          </summary>
          <p
            className="whitespace-pre-wrap border-t px-4 py-3 text-sm leading-relaxed text-foreground/85"
            data-no-translate
          >
            {envoi.consigne}
          </p>
        </details>

        <div className="rounded-lg border-l-4 border-primary/50 bg-secondary/40 p-4">
          <p className="mb-1.5 text-xs font-semibold text-muted-foreground">Sa réponse</p>
          <p className="whitespace-pre-wrap text-sm leading-relaxed" data-no-translate>
            {envoi.reponse}
          </p>
        </div>

        {dejaCorrige && !ouvert ? (
          <div className="space-y-3">
            <div
              className={cn(
                "rounded-lg border-l-4 p-4",
                envoi.statut === "VALIDATED"
                  ? "border-emerald-500 bg-emerald-500/10"
                  : "border-amber-500 bg-amber-500/10"
              )}
            >
              <p className="mb-1.5 text-xs font-semibold text-muted-foreground">
                Votre correction · {jour(envoi.corrige_le)}
              </p>
              <p className="whitespace-pre-wrap text-sm leading-relaxed" data-no-translate>
                {envoi.correction || "—"}
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setOuvert(true)}>
              <PenLine /> Modifier ma correction
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <label htmlFor={`correction-${envoi.id}`} className="text-sm font-medium">
              Votre correction
            </label>
            <Textarea
              id={`correction-${envoi.id}`}
              value={correction}
              onChange={(e) => {
                setCorrection(e.target.value);
                setErreur(null);
              }}
              maxLength={REPONSE_MAX}
              rows={5}
              placeholder="Ce qui est juste, ce qui manque, ce qu'il faut revoir. L'apprenant lira ce texte sous sa réponse."
              className="min-h-[8rem] resize-y bg-card text-base leading-relaxed"
              data-no-translate
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="gradient" onClick={() => decider("VALIDATED")} disabled={Boolean(enCours)}>
                {enCours === "VALIDATED" ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}
                Valider la réponse
              </Button>
              <Button variant="outline" onClick={() => decider("TO_REVISE")} disabled={Boolean(enCours)}>
                {enCours === "TO_REVISE" ? <Loader2 className="animate-spin" /> : <RotateCcw />}
                Demander une reprise
              </Button>
              {dejaCorrige && (
                <Button variant="ghost" onClick={() => setOuvert(false)} disabled={Boolean(enCours)}>
                  Annuler
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Valider clôt l&apos;exercice. Demander une reprise invite l&apos;apprenant à envoyer une
              nouvelle version — votre correction lui dit quoi revoir.
            </p>
            {erreur && (
              <p role="alert" className="text-sm text-destructive">
                {erreur}
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
