// ============================================================
// Où en est la génération d'un cours.
//
// L'écran n'affichait qu'une phrase et, pendant la rédaction des leçons
// seulement, une barre. Pendant le plan — l'étape où la génération butait —
// rien ne bougeait : impossible de distinguer un travail en cours d'une
// requête morte.
//
// Ce module calcule un POURCENTAGE global et un temps restant à partir de
// l'avancement de chaque étape. Il ne sait rien de l'interface : des
// nombres en entrée, des nombres en sortie, vérifiables sans navigateur.
// ============================================================

export type Phase = "ressources" | "qcm" | "plan" | "lecons" | "images" | "videos";

export const PHASES: Phase[] = ["ressources", "qcm", "plan", "lecons", "images", "videos"];

export interface EtatPhase {
  /** Unités terminées. Peut être fractionnaire : une leçon écrite mais pas encore mise en diapositives. */
  fait: number;
  total: number;
  etat: "attente" | "encours" | "fini" | "saute";
  /** Instant où l'étape a commencé — pour faire avancer celles qui n'ont qu'une unité. */
  debut?: number;
}

export type Etats = Record<Phase, EtatPhase>;

export const LIBELLES: Record<Phase, string> = {
  ressources: "Lecture de vos ressources",
  qcm: "Relevé des QCM de votre support",
  plan: "Plan du cours",
  lecons: "Rédaction des leçons",
  images: "Illustrations",
  videos: "Démonstrations vidéo",
};

/**
 * Part de chaque étape dans le total.
 *
 * Mesurée, pas devinée : sur un cours de douze leçons, la rédaction occupe
 * l'essentiel du temps, les illustrations viennent ensuite. Une barre qui
 * donnerait le même poids à chaque étape passerait de 0 à 50 % en vingt
 * secondes puis resterait dix minutes sur la suivante.
 */
const POIDS: Record<Phase, number> = {
  ressources: 5,
  qcm: 5,
  plan: 8,
  lecons: 62,
  images: 15,
  videos: 5,
};

/**
 * Durée habituelle des étapes faites d'UN seul appel, en secondes.
 *
 * Sans elle, la barre resterait immobile pendant tout le plan puis sauterait
 * d'un coup. On la fait donc progresser avec le temps, sans jamais atteindre
 * le bout : c'est la réponse du serveur qui termine l'étape, pas l'horloge.
 */
const DUREE_ATTENDUE: Partial<Record<Phase, number>> = { plan: 25 };

export function etatsInitiaux(): Etats {
  const vide = (): EtatPhase => ({ fait: 0, total: 1, etat: "attente" });
  return {
    ressources: vide(),
    qcm: vide(),
    plan: vide(),
    lecons: vide(),
    images: vide(),
    videos: vide(),
  };
}

/** Avancement d'une étape, de 0 à 1. */
export function fraction(phase: Phase, e: EtatPhase, maintenant: number): number {
  if (e.etat === "fini") return 1;
  if (e.etat !== "encours") return 0;
  const reel = e.total > 0 ? Math.min(1, e.fait / e.total) : 0;

  const attendue = DUREE_ATTENDUE[phase];
  if (attendue && e.total <= 1 && e.debut) {
    const ecoule = Math.max(0, (maintenant - e.debut) / 1000);
    // Approche 90 % sans l'atteindre : rapide au début, de plus en plus lent.
    return Math.max(reel, 0.9 * (1 - Math.exp(-ecoule / attendue)));
  }
  return reel;
}

/**
 * Pourcentage global, de 0 à 100.
 *
 * Les étapes sautées (pas de QCM dans le support, pas de vidéo demandée)
 * sortent du total : leur poids est redistribué, la barre ne garde pas un
 * trou qu'aucun travail ne viendra combler.
 */
export function pourcentage(etats: Etats, maintenant: number): number {
  let total = 0;
  let acquis = 0;
  for (const phase of PHASES) {
    const e = etats[phase];
    if (e.etat === "saute") continue;
    total += POIDS[phase];
    acquis += POIDS[phase] * fraction(phase, e, maintenant);
  }
  if (total === 0) return 0;
  // 100 n'est rendu que lorsque TOUT est fini : 99,6 ne s'arrondit pas à 100.
  const pct = (acquis / total) * 100;
  const toutFini = PHASES.every((p) => etats[p].etat === "fini" || etats[p].etat === "saute");
  return toutFini ? 100 : Math.min(99, Math.floor(pct));
}

/**
 * Temps restant estimé, en secondes — ou `null` tant qu'on n'en sait pas assez.
 *
 * Simple règle de trois sur le temps écoulé. Elle est muette en dessous de
 * 8 % : extrapoler dix minutes à partir de quinze secondes donne un chiffre
 * qui change du simple au triple d'une seconde à l'autre, et un chiffre qui
 * saute rassure moins que pas de chiffre.
 */
export function tempsRestant(debut: number, pct: number, maintenant: number): number | null {
  if (pct < 8 || pct >= 100) return null;
  const ecoule = (maintenant - debut) / 1000;
  if (ecoule < 10) return null;
  return Math.max(5, Math.round((ecoule * (100 - pct)) / pct));
}

/** « 45 s », « 2 min », « 3 min 30 ». */
export function dureeHumaine(secondes: number): string {
  const s = Math.max(0, Math.round(secondes));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  const r = Math.round((s % 60) / 10) * 10;
  if (r === 60) return `${m + 1} min`;
  return r ? `${m} min ${r}` : `${m} min`;
}

/** Temps restant arrondi pour l'affichage : une estimation ne se donne pas à la seconde. */
export function restantHumain(secondes: number): string {
  if (secondes < 20) return "quelques secondes";
  if (secondes < 50) return "moins d'une minute";
  const minutes = Math.max(1, Math.round(secondes / 60));
  return `environ ${minutes} min`;
}
