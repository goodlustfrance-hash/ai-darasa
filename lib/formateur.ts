import { blockSpeechText } from "./texte-bloc";
import type { Lesson } from "./types";

export interface Echange {
  question: string;
  reponse: string;
}

export function extraits(lecon: Lesson) {
  return lecon.blocks.flatMap((bloc) => {
    if (bloc.type === "diaporama") {
      return bloc.slides.map(s => [s.title, ...s.points, s.narration].join(" "));
    }
    if (bloc.type === "code") return [bloc.content];
    // Seuls les énoncés sont utiles pour guider sans fournir le corrigé.
    if (bloc.type === "quiz") return bloc.questions.map(q => q.question);
    return [blockSpeechText(bloc) ?? ""];
  }).filter(t => t.trim());
}

export function lireDemande(valeur: unknown) {
  if (!valeur || typeof valeur !== "object") return null;
  const { courseId, lessonId, question, historique, oral } = valeur as Record<string, unknown>;
  if (typeof courseId !== "string" || !courseId || courseId.length > 128 ||
      typeof lessonId !== "string" || !lessonId || lessonId.length > 128 ||
      typeof question !== "string" || !question.trim() || question.length > 800 ||
      !Array.isArray(historique) || historique.length > 4) return null;

  const echanges: Echange[] = [];
  for (const tour of historique) {
    if (typeof tour?.question !== "string" || tour.question.length > 800 ||
        typeof tour.reponse !== "string" || tour.reponse.length > 2400) return null;
    echanges.push({ question: tour.question, reponse: tour.reponse });
  }
  return { courseId, lessonId, question: question.trim(), echanges, oral: oral === true };
}
