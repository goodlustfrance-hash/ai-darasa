import { INTITULES } from "./langue-formation";
import type { Course, LessonBlock } from "./types";

// ============================================================
// Les exercices pratiques d'une formation, et les réponses qu'on y rend.
//
// Un exercice était un titre suivi d'un texte : l'apprenant le lisait, le
// faisait — ou non — de son côté, et personne n'en savait rien. Le formateur
// ne recevait aucune réponse, donc ne corrigeait rien.
//
// Un exercice est maintenant un bloc de texte qui ATTEND une réponse.
// L'apprenant l'écrit sous la consigne et l'envoie ; le formateur la lit, la
// valide ou demande une reprise, avec sa correction ; l'apprenant la retrouve
// au même endroit, sous sa réponse.
//
// Ce fichier ne touche ni au réseau ni à la base : le lecteur, l'éditeur et
// le serveur s'en servent tous les trois pour répondre à la même question —
// « ce bloc est-il un exercice ? » — et doivent répondre pareil.
// ============================================================

/** Où en est une réponse rendue. */
export type StatutExercice = "SUBMITTED" | "VALIDATED" | "TO_REVISE";

/** Une réponse tient en dix mille signes : quatre pages, largement. */
export const REPONSE_MAX = 10_000;
/** En dessous, ce n'est pas une réponse : un envoi par mégarde. */
export const REPONSE_MIN = 2;

/** Une réponse rendue, telle que le navigateur la reçoit. */
export interface EnvoiExercice {
  id: string;
  course_id: string;
  lesson_id: string;
  block_id: string;
  /** 1 pour le premier envoi, 2 après une reprise demandée, etc. */
  tentative: number;
  /** La consigne telle qu'elle était au moment de l'envoi. */
  consigne: string;
  lecon: string;
  reponse: string;
  statut: StatutExercice;
  correction: string | null;
  corrige_le: string | null;
  envoye_le: string;
  /** Renseignés pour le formateur seulement. */
  apprenant?: { nom: string; email: string };
  formation?: string;
  correcteur?: string | null;
}

/**
 * Les titres que la génération pose au-dessus d'un exercice, dans chaque
 * langue, et leurs variantes les plus courantes.
 *
 * Les formations créées AVANT les réponses n'ont aucune marque sur leurs
 * exercices : seulement ce titre, suivi du texte. C'est lui qui permet de les
 * reconnaître sans que le formateur ait à rouvrir chaque leçon.
 */
const TITRES_CONNUS = new Set(
  [
    ...Object.values(INTITULES).map((i) => i.exercice),
    "Exercice",
    "Exercices pratiques",
    "Cas pratique",
    "Travail pratique",
    "Mise en pratique",
    "Practical exercises",
    "Exercise",
    "Ejercicio",
    "Exercício",
    "تمرين",
  ].map(cle)
);

/** Compare sans la casse, les accents, la ponctuation finale ni les émojis. */
function cle(titre: string): string {
  return titre
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    // Ponctuation, guillemets, tirets et émojis — écrits par plages : la
    // cible de compilation du projet ne connaît pas `\p{L}`.
    .replace(/[!-\/:-@\[-`{-~ -¿ -⁯←-⯿︀-️\ud800-\udfff]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * Le bloc à la position `i` attend-il une réponse de l'apprenant ?
 *
 * Le choix du formateur l'emporte toujours, dans les deux sens : `exercice`
 * coché ou décoché dans l'éditeur fait foi. Sans choix exprimé — toutes les
 * formations d'avant —, un texte placé juste sous un titre « Exercice
 * pratique » en est un.
 */
export function estExercice(blocs: LessonBlock[], i: number): boolean {
  const bloc = blocs[i];
  if (!bloc || bloc.type !== "text") return false;
  if (typeof bloc.exercice === "boolean") return bloc.exercice;
  const avant = blocs[i - 1];
  return avant?.type === "heading" && TITRES_CONNUS.has(cle(String(avant.content ?? "")));
}

export interface ExerciceDuCours {
  blockId: string;
  lessonId: string;
  lessonTitle: string;
  moduleTitle: string;
  /** Le texte de l'exercice, en clair. */
  consigne: string;
}

/** Tous les exercices d'une formation, dans l'ordre de lecture. */
export function exercicesDuCours(cours: Pick<Course, "modules">): ExerciceDuCours[] {
  const trouves: ExerciceDuCours[] = [];
  for (const mod of cours.modules ?? []) {
    for (const lecon of mod.lessons ?? []) {
      const blocs = lecon.blocks ?? [];
      blocs.forEach((bloc, i) => {
        if (!estExercice(blocs, i) || bloc.type !== "text") return;
        trouves.push({
          blockId: bloc.id,
          lessonId: lecon.id,
          lessonTitle: lecon.title,
          moduleTitle: mod.title,
          consigne: String(bloc.content ?? ""),
        });
      });
    }
  }
  return trouves;
}

/**
 * Ce que l'apprenant peut faire d'un exercice, vu ses envois précédents.
 *
 *   - rien d'envoyé            → il écrit et envoie ;
 *   - envoyé, pas encore lu    → il peut encore corriger sa réponse ;
 *   - reprise demandée         → il envoie une nouvelle version ;
 *   - validé                   → c'est terminé, il n'y a plus rien à envoyer.
 *
 * La règle est ici, et non dans le lecteur, parce que le serveur l'applique
 * aussi : un bouton masqué n'a jamais empêché une requête de partir.
 */
export function suiteAttendue(
  dernier: Pick<EnvoiExercice, "statut"> | null | undefined
): "premier" | "modifier" | "reprendre" | "termine" {
  if (!dernier) return "premier";
  if (dernier.statut === "SUBMITTED") return "modifier";
  if (dernier.statut === "TO_REVISE") return "reprendre";
  return "termine";
}

/** Le dernier envoi de chaque exercice, parmi tous ceux d'un apprenant. */
export function derniersParBloc<T extends Pick<EnvoiExercice, "block_id" | "tentative">>(
  envois: T[]
): Map<string, T> {
  const parBloc = new Map<string, T>();
  for (const e of envois) {
    const connu = parBloc.get(e.block_id);
    if (!connu || e.tentative > connu.tentative) parBloc.set(e.block_id, e);
  }
  return parBloc;
}

/** Remet une réponse saisie dans des bornes raisonnables. */
export function nettoyerReponse(v: unknown): string {
  return String(v ?? "")
    .replace(/\r\n?/g, "\n")
    // Les caractères de contrôle n'ont rien à faire dans une réponse.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/\n{4,}/g, "\n\n\n")
    .trim()
    .slice(0, REPONSE_MAX);
}
