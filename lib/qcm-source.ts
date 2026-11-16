import { enTexte } from "./normaliser-blocs";

// ============================================================
// Les QCM que le formateur a DÉJÀ écrits.
//
// Un support de formation se termine souvent par ses propres questions
// d'évaluation — parfois avec leur corrigé. La génération les ignorait :
// elle inventait deux questions par leçon pendant que celles du formateur,
// validées, parfois réglementaires, restaient dans son PDF.
//
// Trois étapes, dont seule la deuxième appelle une IA :
//
//   1. repérer les passages du support qui ressemblent à des QCM
//      (`zonesQcm`) — sans IA, donc sans coût quand il n'y en a pas ;
//   2. les faire relever tels quels par un modèle (route /api/ai/qcm-source) ;
//   3. les répartir dans les leçons (`repartirQcm`), sans en perdre aucune.
//
// Fonctions pures : elles servent au navigateur comme au serveur, et se
// vérifient sans réseau.
// ============================================================

export interface QcmSource {
  id: string;
  question: string;
  options: string[];
  correct_index: number;
  explanation: string;
  /**
   * Le support ne donnait pas la bonne réponse : c'est l'IA qui l'a déduite.
   * Le formateur doit la relire — une question du support avec une réponse
   * fausse serait pire qu'une question inventée.
   */
  a_verifier?: boolean;
}

/** Une question de quiz telle que la leçon la porte. */
export interface QuestionQuiz {
  question: string;
  options: string[];
  correct_index: number;
  explanation: string;
  a_verifier?: boolean;
}

/** Taille d'un passage envoyé au modèle : assez pour une quinzaine de questions. */
export const TAILLE_ZONE = 12_000;
/** Au-delà, on ne relève plus : quatre appels couvrent déjà une soixantaine de questions. */
export const MAX_ZONES = 4;
/** Questions du support reprises par leçon, au plus. */
export const MAX_PAR_LECON = 6;
/** Une leçon a au moins deux questions ; l'IA complète si le support en donne moins. */
const MIN_PAR_LECON = 2;

// ── 1. Repérage ────────────────────────────────────────────────────────

/** Une ligne qui a l'air d'une proposition de réponse : « A) … », « b. … », « ☐ … ». */
const LIGNE_OPTION = /^\s*(?:[A-Ha-h]\s?[).:\-–]|\(\s?[A-Ha-h]\s?\)|[☐□▢○◯●◻☑✓✔]|\[\s?[xX ]?\s?\])\s*\S/;

/** Un corrigé : « Réponses : », « Corrigé », ou une suite « 1-B, 2-A, 3-D ». */
const TITRE_CORRIGE = /^\s*(?:r[ée]ponses?|corrig[ée]s?|solutions?|answers?|answer key|grille de correction)\b/i;
const SUITE_CORRIGE = /(?:\b\d{1,3}\s*[-.:)–]\s*[A-Ha-h]\b[\s,;/|]*){3,}/;

/**
 * Passages du support qui contiennent vraisemblablement des QCM.
 *
 * Le critère est volontairement simple : des propositions de réponse
 * regroupées. Il laisse passer des faux positifs — une liste « a) b) c) »
 * ordinaire — et ce n'est pas grave : le modèle qui lit le passage rend
 * alors une liste vide. Il ne doit en revanche pas MANQUER un vrai QCM,
 * d'où un seuil bas.
 *
 * Rend une liste vide quand rien n'y ressemble : aucun appel n'est alors
 * lancé, et la génération ne coûte pas un centime de plus.
 */
export function zonesQcm(texte: string): string[] {
  const lignes = (texte ?? "").split(/\r?\n/);
  if (lignes.length < 4) return [];

  const options: number[] = [];
  const corriges: number[] = [];
  lignes.forEach((l, i) => {
    if (LIGNE_OPTION.test(l)) options.push(i);
    if (TITRE_CORRIGE.test(l) || SUITE_CORRIGE.test(l)) corriges.push(i);
  });
  if (options.length < 4) return [];

  // Regroupe les propositions proches : un QCM enchaîne ses questions, une
  // liste isolée au milieu d'un chapitre reste seule.
  const grappes: [number, number][] = [];
  let debut = options[0];
  let precedent = options[0];
  let compte = 1;
  const clore = () => {
    // Quatre propositions au moins : deux questions, ou une seule à quatre choix.
    if (compte >= 4) grappes.push([debut, precedent]);
  };
  for (const i of options.slice(1)) {
    if (i - precedent <= 14) {
      compte += 1;
    } else {
      clore();
      debut = i;
      compte = 1;
    }
    precedent = i;
  }
  clore();
  if (!grappes.length) return [];

  // Le corrigé est souvent À PART, en fin de document : on le joint à chaque
  // passage, sans quoi le modèle relèverait les questions sans leurs réponses.
  const corrige = corriges
    .map((i) => lignes.slice(i, i + 12).join("\n"))
    .join("\n")
    .slice(0, 1_800);

  const zones: string[] = [];
  for (const [a, b] of grappes) {
    // L'énoncé précède sa première proposition ; l'explication suit la dernière.
    const passage = lignes.slice(Math.max(0, a - 6), Math.min(lignes.length, b + 10)).join("\n");
    for (let pos = 0; pos < passage.length; pos += TAILLE_ZONE) {
      const morceau = passage.slice(pos, pos + TAILLE_ZONE).trim();
      if (!morceau) continue;
      const dejaJoint = corrige && morceau.includes(corrige.slice(0, 60));
      zones.push(
        corrige && !dejaJoint
          ? `${morceau}\n\n--- CORRIGÉ TROUVÉ AILLEURS DANS LE SUPPORT ---\n${corrige}`
          : morceau
      );
      if (zones.length >= MAX_ZONES) return zones;
    }
  }
  return zones;
}

// ── 2. Lecture de ce que le modèle a relevé ────────────────────────────

function cle(question: string): string {
  return question
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Retire « A) », « b. », « ☐ » en tête d'une proposition : le lecteur met ses propres lettres. */
function sansPuce(option: string): string {
  return option.replace(/^\s*(?:[A-Ha-h]\s?[).:\-–]|\(\s?[A-Ha-h]\s?\)|[☐□▢○◯●◻☑✓✔]|\[\s?[xX ]?\s?\])\s*/, "").trim();
}

/**
 * Remet au contrat ce que le modèle a rendu, et écarte les doublons.
 *
 * `prefixe` rend les identifiants uniques d'un passage à l'autre.
 * `dejaVues` porte les questions des passages précédents : deux passages se
 * recouvrent, et le corrigé joint à chacun répète les mêmes questions.
 */
export function assainirQcm(brut: unknown, prefixe: string, dejaVues: Set<string> = new Set()): QcmSource[] {
  if (!Array.isArray(brut)) return [];
  const sortie: QcmSource[] = [];

  for (const entree of brut) {
    if (!entree || typeof entree !== "object") continue;
    const e = entree as Record<string, unknown>;

    const question = enTexte(e.question).trim().slice(0, 600);
    const options = (Array.isArray(e.options) ? e.options : [])
      .map((o) => sansPuce(enTexte(o)).slice(0, 300))
      .filter(Boolean)
      .slice(0, 8);
    // Une question sans au moins deux propositions n'est pas un QCM.
    if (question.length < 8 || options.length < 2) continue;

    const empreinte = cle(question);
    if (dejaVues.has(empreinte)) continue;
    dejaVues.add(empreinte);

    const indice = Number(e.correct_index);
    const indiceValide = Number.isInteger(indice) && indice >= 0 && indice < options.length;
    // « reponse_indiquee: false » : le modèle dit lui-même qu'il a déduit.
    // Un indice hors bornes revient au même — on ne sait pas.
    const deduite = e.reponse_indiquee === false || !indiceValide;

    sortie.push({
      id: `${prefixe}-${sortie.length + 1}`,
      question,
      options,
      correct_index: indiceValide ? indice : 0,
      explanation: enTexte(e.explanation ?? e.explication).trim().slice(0, 800),
      ...(deduite ? { a_verifier: true } : {}),
    });
  }
  return sortie;
}

// ── 3. Répartition dans les leçons ─────────────────────────────────────

export interface LeconARepartir {
  /** Identifiants que le rédacteur a rattachés à cette leçon. */
  qcm_source_ids?: unknown;
  /** Questions écrites par l'IA pour cette leçon. */
  quiz?: unknown;
  /** Questions du support restées sans leçon, posées sur la dernière. */
  quiz_support?: QuestionQuiz[];
}

function versQuestion(q: QcmSource): QuestionQuiz {
  return {
    question: q.question,
    options: q.options,
    correct_index: q.correct_index,
    explanation: q.explanation,
    ...(q.a_verifier ? { a_verifier: true } : {}),
  };
}

/**
 * Pose les questions du support dans les leçons. Modifie `lecons`.
 *
 * Trois règles :
 *   · une question du support n'apparaît qu'UNE fois — la première leçon qui
 *     la réclame la garde ;
 *   · elles passent devant celles de l'IA, qui ne font que compléter quand
 *     le support en donne moins de deux pour la leçon ;
 *   · AUCUNE n'est perdue : celles que personne n'a réclamées sont réunies
 *     sur la dernière leçon, sous leur propre titre.
 */
export function repartirQcm(
  lecons: (LeconARepartir | null | undefined)[],
  banque: QcmSource[]
): { reprises: number; aVerifier: number; enFin: number } {
  if (!banque.length) return { reprises: 0, aVerifier: 0, enFin: 0 };

  const parId = new Map(banque.map((q) => [q.id, q]));
  const prises = new Set<string>();

  for (const lecon of lecons) {
    if (!lecon) continue;
    const reclamees = (Array.isArray(lecon.qcm_source_ids) ? lecon.qcm_source_ids : [])
      .map((id) => String(id))
      .filter((id) => parId.has(id) && !prises.has(id))
      .slice(0, MAX_PAR_LECON);
    if (!reclamees.length) continue;

    for (const id of reclamees) prises.add(id);
    const duSupport = reclamees.map((id) => versQuestion(parId.get(id)!));
    const deLIA = (Array.isArray(lecon.quiz) ? (lecon.quiz as QuestionQuiz[]) : []).slice(
      0,
      Math.max(0, MIN_PAR_LECON - duSupport.length)
    );
    lecon.quiz = [...duSupport, ...deLIA];
  }

  const restantes = banque.filter((q) => !prises.has(q.id));
  const derniere = [...lecons].reverse().find((l): l is LeconARepartir => Boolean(l));
  if (restantes.length && derniere) derniere.quiz_support = restantes.map(versQuestion);

  return {
    reprises: banque.length,
    aVerifier: banque.filter((q) => q.a_verifier).length,
    enFin: derniere ? restantes.length : 0,
  };
}

/** La liste compacte envoyée au rédacteur : identifiant et énoncé, sans les réponses. */
export function sommaireQcm(banque: QcmSource[]): { id: string; question: string }[] {
  return banque.slice(0, 60).map((q) => ({ id: q.id, question: q.question.slice(0, 180) }));
}
