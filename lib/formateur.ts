import { blockSpeechText } from "./texte-bloc";
import type { Lesson } from "./types";

export type ContactCours = { nom: string; email: string; telephone: string; ecrire: boolean };

export function demandeContact(question: string) {
  const q = question.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f\u064b-\u065f]/g, "");
  const personne = /\b(formateurs?|formatrices?|professeurs?|profs?|enseignante?s?|organisme|ecole|centre de formation|trainer|teacher|instructor|tutor|profesor[a]?|formador[a]?|instrutor[a]?|organizacao|organization)\b|مدرب|استاذ|مؤسسة/.test(q);
  const moyen = /\b(contact\w*|joindre|joignable|appeler|appelle|parler|discuter|echanger|ecrire|envoyer|transmettre|passer|mettre en relation|met\w* en contact|coordonnees|numero|tel|telephone|portable|mail|email|adresse|whatsapp|message|reach|speak|talk|call|phone|hablar|llamar|correo|telefono|falar|contato|ligar|telefone)\b|تواصل|اتصل|بريد|هاتف/.test(q);
  return (personne && moyen) || /^(?:les |ses |vos )?(?:coordonnees|contact|e-?mail|telephone)(?: svp)?[ ?.!]*$/.test(q)
    || /\b(parler a (?:un |une |quelqu.un de )?humaine?|le contacter|la contacter|le joindre|la joindre|lui ecrire|son numero de telephone|son adresse e-?mail|parler a quelqu.un)\b/.test(q);
}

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
