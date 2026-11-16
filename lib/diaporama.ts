import { enTexte } from "./normaliser-blocs";
import type { Diapositive } from "./types";

// ============================================================
// Diaporama commenté — ce que le serveur, l'éditeur, le lecteur et les
// exports ont besoin de savoir en commun.
//
// Tout vit ici, en fonctions pures, pour une raison précise : le texte que
// la voix prononce est calculé à quatre endroits (lecteur, éditeur, export
// HTML, pré-génération de l'audio). S'ils divergent, l'audio embarqué dans
// un export ne correspond plus à la diapositive affichée — et rien ne le
// signale.
// ============================================================

/** Une diapositive telle que le modèle la rend. */
export interface DiapoIA {
  titre: string;
  points: string[];
  narration: string;
  image_prompt?: string;
  image_url?: string;
}

/** Au-delà, ce n'est plus un résumé de leçon mais une seconde leçon. */
export const MAX_DIAPOS = 8;

/** Points affichés par diapositive : au-delà, l'écran redevient un texte. */
export const MAX_POINTS = 5;

/** Illustrations demandées par diaporama, quel que soit l'avis du modèle. */
export const MAX_IMAGES_PAR_DIAPORAMA = 2;

let compteur = 0;
function id(prefixe: string): string {
  compteur += 1;
  return `${prefixe}-${Date.now()}-${compteur}-${Math.random().toString(36).slice(2, 6)}`;
}

/** Retire le balisage qu'un modèle glisse malgré la consigne. */
function sansBalisage(texte: string): string {
  return texte
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*[-*•]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Remet à plat et borne ce que le modèle a rendu.
 *
 * Un modèle rend volontiers une chaîne là où l'on attend une liste, vingt
 * diapositives là où cinq suffisent, ou du Markdown dans un texte destiné à
 * être LU À VOIX HAUTE — et une synthèse vocale prononce les astérisques.
 */
export function assainirDiaporama(brut: unknown): DiapoIA[] {
  if (!Array.isArray(brut)) return [];
  const sortie: DiapoIA[] = [];
  let illustrees = 0;

  for (const entree of brut) {
    if (!entree || typeof entree !== "object") continue;
    const e = entree as Record<string, unknown>;

    const titre = sansBalisage(enTexte(e.titre ?? e.title)).slice(0, 120);
    const points = (Array.isArray(e.points) ? e.points : enTexte(e.points).split("\n"))
      .map((p) => sansBalisage(enTexte(p)).slice(0, 160))
      .filter(Boolean)
      .slice(0, MAX_POINTS);
    const narration = sansBalisage(enTexte(e.narration ?? e.commentaire)).slice(0, 1_200);

    // Une diapositive sans titre ni rien à dire n'est qu'un écran vide.
    if (!titre && !narration && points.length === 0) continue;

    let consigne = enTexte(e.image_prompt).trim().slice(0, 600);
    if (consigne && illustrees >= MAX_IMAGES_PAR_DIAPORAMA) consigne = "";
    if (consigne) illustrees += 1;

    sortie.push({
      titre: titre || points[0] || "…",
      points,
      narration,
      ...(consigne ? { image_prompt: consigne } : {}),
    });
    if (sortie.length >= MAX_DIAPOS) break;
  }
  return sortie;
}

/** Diapositives du modèle → diapositives du bloc. */
export function versDiapositives(ia: DiapoIA[]): Diapositive[] {
  return ia.map((d) => ({
    id: id("dia"),
    title: d.titre,
    points: d.points,
    narration: d.narration,
    ...(d.image_url ? { image: d.image_url } : {}),
  }));
}

export function nouvelleDiapositive(): Diapositive {
  return {
    id: id("dia"),
    title: "Titre de la diapositive",
    points: ["Premier point", "Deuxième point"],
    narration: "",
  };
}

/**
 * Ce que la voix dit pour une diapositive.
 *
 * Le commentaire rédigé, s'il existe. À défaut, le titre puis les points :
 * une diapositive ajoutée à la main sans commentaire reste ainsi audible,
 * au lieu de laisser un blanc que l'étudiant prendrait pour une panne.
 */
export function paroleDe(d: Pick<Diapositive, "title" | "points" | "narration">): string {
  const narration = (d.narration ?? "").trim();
  if (narration) return narration;
  return [d.title, ...(d.points ?? [])]
    .map((t) => (t ?? "").trim())
    .filter(Boolean)
    .map((t) => (/[.!?…]$/.test(t) ? t : `${t}.`))
    .join(" ");
}

/** Tout ce que la voix dit sur le diaporama, d'une traite — pour les exports. */
export function paroleDuDiaporama(slides: Diapositive[]): string {
  return slides.map(paroleDe).filter(Boolean).join(" ");
}

/**
 * Durée estimée, en secondes.
 *
 * 150 mots par minute : le débit d'une voix de synthèse à vitesse normale.
 * C'est une estimation affichée avant la lecture, pas un minutage — la
 * lecture réelle suit l'audio, pas cette valeur.
 */
export function dureeEstimee(slides: Diapositive[]): number {
  const mots = slides
    .map(paroleDe)
    .join(" ")
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.round((mots / 150) * 60);
}

/** « 2 min 30 », « 45 s ». */
export function dureeLisible(secondes: number): string {
  if (secondes < 60) return `${Math.max(5, Math.round(secondes / 5) * 5)} s`;
  const m = Math.floor(secondes / 60);
  const s = Math.round((secondes % 60) / 10) * 10;
  return s ? `${m} min ${s}` : `${m} min`;
}
