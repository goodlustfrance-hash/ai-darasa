"use client";

import * as React from "react";
import { CheckCircle2, Clock, Eye, Loader2, PenLine, RotateCcw, Send } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { REPONSE_MAX, REPONSE_MIN, suiteAttendue } from "@/lib/exercices";
import type { EnvoiExercice } from "@/lib/exercices";
import { cn } from "@/lib/utils";

// ============================================================
// La réponse de l'apprenant à un exercice, sous sa consigne.
//
// Quatre moments, un seul encadré :
//   - rien d'envoyé       : il écrit, il envoie ;
//   - envoyé, pas corrigé : il relit sa réponse et peut encore la modifier ;
//   - reprise demandée    : il lit la correction et rend une nouvelle version ;
//   - validé              : sa réponse et la correction restent là, à relire.
//
// Le formateur qui relit sa formation voit le même encadré, inerte : il sait
// ainsi ce que l'apprenant aura sous les yeux, sans pouvoir s'envoyer une
// réponse à lui-même.
// ============================================================

function jour(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

/** Le texte saisi est gardé sur l'appareil tant qu'il n'est pas envoyé. */
const cleBrouillon = (blockId: string) => `ai-darasa-brouillon-exercice-${blockId}`;

function lireBrouillon(blockId: string): string {
  try {
    return localStorage.getItem(cleBrouillon(blockId)) ?? "";
  } catch {
    return "";
  }
}

function garderBrouillon(blockId: string, texte: string) {
  try {
    if (texte) localStorage.setItem(cleBrouillon(blockId), texte);
    else localStorage.removeItem(cleBrouillon(blockId));
  } catch {}
}

export function ReponseExercice({
  blockId,
  role,
  envois,
  onEnvoyer,
}: {
  blockId: string;
  role: "apprenant" | "formateur";
  /** Les envois de CET exercice, du plus ancien au plus récent. */
  envois: EnvoiExercice[];
  onEnvoyer: (reponse: string) => Promise<void>;
}) {
  const dernier = envois[envois.length - 1] ?? null;
  const anciens = envois.slice(0, -1);
  const suite = suiteAttendue(dernier);

  // « modifier » : la réponse est partie, on la montre ; le champ ne revient
  // que si l'apprenant le demande.
  const [edition, setEdition] = React.useState(false);
  const [texte, setTexte] = React.useState("");
  const [envoi, setEnvoi] = React.useState(false);
  const [erreur, setErreur] = React.useState<string | null>(null);
  const [vientDEnvoyer, setVientDEnvoyer] = React.useState(false);

  // Le brouillon n'est lu qu'une fois monté : le serveur ne le connaît pas, et
  // l'afficher dès le premier rendu ferait diverger les deux.
  //
  // Après une demande de reprise, on repart de la réponse précédente : c'est
  // elle qu'il faut corriger, pas une page blanche.
  const idDernier = dernier?.id;
  const precedente = suite === "reprendre" ? dernier?.reponse ?? "" : "";
  React.useEffect(() => {
    setTexte(lireBrouillon(blockId) || precedente);
    // `precedente` suit `idDernier` : le relire à chaque frappe effacerait la saisie.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blockId, idDernier]);

  const champVisible = role === "apprenant" && (suite === "premier" || suite === "reprendre" || edition);

  function saisir(v: string) {
    setTexte(v);
    setErreur(null);
    setVientDEnvoyer(false);
    garderBrouillon(blockId, v);
  }

  async function envoyer() {
    const propre = texte.trim();
    if (propre.length < REPONSE_MIN || envoi) return;
    setEnvoi(true);
    setErreur(null);
    try {
      await onEnvoyer(propre);
      garderBrouillon(blockId, "");
      setTexte("");
      setEdition(false);
      setVientDEnvoyer(true);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Votre réponse n'a pas pu être envoyée.");
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <section
      aria-label="Votre réponse à l'exercice"
      className="mx-auto mt-4 max-w-3xl space-y-4 rounded-xl border-2 border-primary/20 bg-background/60 p-5 backdrop-blur"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-base font-bold">
          <PenLine className="h-4 w-4 text-primary" />
          Votre réponse
        </h3>
        {role === "formateur" ? (
          <Badge variant="secondary" className="gap-1">
            <Eye className="h-3 w-3" /> Aperçu formateur
          </Badge>
        ) : dernier?.statut === "VALIDATED" ? (
          <Badge variant="success" className="gap-1">
            <CheckCircle2 className="h-3 w-3" /> Validé par votre formateur
          </Badge>
        ) : dernier?.statut === "TO_REVISE" ? (
          <Badge variant="warning" className="gap-1">
            <RotateCcw className="h-3 w-3" /> À reprendre
          </Badge>
        ) : dernier ? (
          <Badge className="gap-1">
            <Clock className="h-3 w-3" /> En attente de correction
          </Badge>
        ) : null}
      </header>

      {role === "formateur" && (
        <p className="text-sm text-muted-foreground">
          Vos apprenants écrivent leur réponse ici et vous l&apos;envoient. Vous la retrouvez dans
          « Exercices à corriger », où vous la validez ou demandez une reprise.
        </p>
      )}

      {/* Ce qui a été rendu, et ce que le formateur en a dit. */}
      {dernier && !edition && (
        <div className="space-y-3">
          <div className="rounded-lg border bg-card p-4">
            <p className="mb-1.5 text-xs font-semibold text-muted-foreground">
              {/* Deux éléments et non un seul texte : la traduction reconnaît
                  chaque phrase à part, pas leur mise bout à bout. */}
              <span>Envoyée le {jour(dernier.envoye_le)}</span>
              {dernier.tentative > 1 && <span> · version {dernier.tentative}</span>}
            </p>
            <p className="whitespace-pre-wrap text-sm leading-relaxed" data-no-translate>
              {dernier.reponse}
            </p>
          </div>

          {dernier.statut !== "SUBMITTED" && (
            <Correction envoi={dernier} />
          )}

          {dernier.statut === "SUBMITTED" && role === "apprenant" && (
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm text-muted-foreground" role="status">
                {vientDEnvoyer
                  ? "Réponse envoyée. Votre formateur est prévenu : sa correction apparaîtra ici."
                  : "Votre formateur n'a pas encore corrigé cette réponse."}
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setTexte(dernier.reponse);
                  setEdition(true);
                }}
              >
                <PenLine /> Modifier ma réponse
              </Button>
            </div>
          )}
        </div>
      )}

      {champVisible && (
        <div className="space-y-2">
          <label htmlFor={`reponse-${blockId}`} className="text-sm font-medium">
            {suite === "reprendre"
              ? "Votre nouvelle version"
              : edition
                ? "Modifiez votre réponse"
                : "Écrivez votre réponse"}
          </label>
          <Textarea
            id={`reponse-${blockId}`}
            value={texte}
            onChange={(e) => saisir(e.target.value)}
            maxLength={REPONSE_MAX}
            rows={7}
            placeholder="Répondez à l'exercice étape par étape. Votre formateur lira votre réponse et vous enverra sa correction."
            className="min-h-[10rem] resize-y bg-card text-base leading-relaxed"
            data-no-translate
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="gradient"
              onClick={envoyer}
              disabled={envoi || texte.trim().length < REPONSE_MIN}
            >
              {envoi ? <Loader2 className="animate-spin" /> : <Send />}
              {envoi ? "Envoi…" : "Envoyer à mon formateur"}
            </Button>
            {edition && (
              <Button
                variant="ghost"
                onClick={() => {
                  setEdition(false);
                  setTexte("");
                  garderBrouillon(blockId, "");
                }}
              >
                Annuler
              </Button>
            )}
            {texte.length > REPONSE_MAX * 0.9 && (
              <span className="text-xs tabular-nums text-muted-foreground">
                {texte.length} / {REPONSE_MAX}
              </span>
            )}
          </div>
          {erreur && (
            <p role="alert" className="text-sm text-destructive">
              {erreur}
            </p>
          )}
        </div>
      )}

      {role === "formateur" && (
        <Textarea
          disabled
          rows={4}
          aria-label="Champ de réponse, tel que le voit l'apprenant"
          placeholder="Répondez à l'exercice étape par étape. Votre formateur lira votre réponse et vous enverra sa correction."
          className="min-h-[7rem] bg-card"
        />
      )}

      {anciens.length > 0 && (
        <details className="rounded-lg border bg-card/60">
          <summary className="cursor-pointer px-4 py-2.5 text-sm font-medium text-muted-foreground hover:text-foreground">
            Vos versions précédentes ({anciens.length})
          </summary>
          <div className="space-y-4 border-t p-4">
            {[...anciens].reverse().map((a) => (
              <div key={a.id} className="space-y-2">
                <p className="text-xs font-semibold text-muted-foreground">
                  Version {a.tentative} · {jour(a.envoye_le)}
                </p>
                <p className="whitespace-pre-wrap text-sm leading-relaxed" data-no-translate>
                  {a.reponse}
                </p>
                {a.statut !== "SUBMITTED" && <Correction envoi={a} />}
              </div>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}

/** Le retour du formateur sur une réponse. */
function Correction({ envoi }: { envoi: EnvoiExercice }) {
  const valide = envoi.statut === "VALIDATED";
  return (
    <div
      className={cn(
        "rounded-lg border-l-4 p-4",
        valide
          ? "border-emerald-500 bg-emerald-500/10"
          : "border-amber-500 bg-amber-500/10"
      )}
    >
      <p
        className={cn(
          "text-sm font-semibold",
          valide ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"
        )}
      >
        {valide ? "Correction de votre formateur" : "Votre formateur vous demande une reprise"}
        {envoi.corrige_le && (
          <span className="ml-2 text-xs font-normal opacity-80">{jour(envoi.corrige_le)}</span>
        )}
      </p>
      {envoi.correction ? (
        <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed" data-no-translate>
          {envoi.correction}
        </p>
      ) : (
        <p className="mt-1.5 text-sm text-muted-foreground">
          Votre réponse est validée, sans commentaire.
        </p>
      )}
    </div>
  );
}
