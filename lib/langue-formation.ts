import type { VoiceLang } from "./voices";

// ============================================================
// La langue d'une formation.
//
// Elle n'existait nulle part : seul le choix de la voix off en tenait lieu,
// et la rédaction était demandée « EN FRANÇAIS » en dur. Deux conséquences
// que les formateurs voyaient :
//
//   - les illustrations étaient commandées en anglais, et un générateur
//     d'images écrit dans la langue de sa consigne — une infographie
//     « Loading sequence » au milieu d'une leçon française ;
//   - une formation destinée à un public hispanophone ne pouvait pas être
//     rédigée en espagnol, alors que l'interface et la voix le savaient.
//
// Une seule valeur, désormais, lue par le rédacteur, l'illustrateur et la
// voix. Les formations enregistrées avant elle n'en portent pas : on suit
// alors la langue de leur voix, puis le français.
// ============================================================

export type LangueFormation = VoiceLang;

export const LANGUES_FORMATION: {
  code: LangueFormation;
  /** Dans la langue elle-même : c'est ce que lit le formateur qui la choisit. */
  label: string;
  /** En français, pour les consignes données au rédacteur. */
  enFrancais: string;
  /** En anglais, pour les consignes données au générateur d'images. */
  enAnglais: string;
}[] = [
  { code: "fr", label: "Français", enFrancais: "français", enAnglais: "French" },
  { code: "en", label: "English", enFrancais: "anglais", enAnglais: "English" },
  { code: "es", label: "Español", enFrancais: "espagnol", enAnglais: "Spanish" },
  { code: "pt", label: "Português", enFrancais: "portugais", enAnglais: "Portuguese" },
  { code: "ar", label: "العربية", enFrancais: "arabe", enAnglais: "Arabic" },
];

/** Une valeur venue du navigateur ou de la base n'est jamais crue sur parole. */
export function langueValide(v: unknown): LangueFormation {
  return LANGUES_FORMATION.some((l) => l.code === v) ? (v as LangueFormation) : "fr";
}

/** La langue d'une formation, y compris de celles qui n'en déclarent pas. */
export function langueDuCours(
  cours: { lang?: string | null; voice?: { lang?: string | null } | null } | null | undefined
): LangueFormation {
  if (cours?.lang) return langueValide(cours.lang);
  if (cours?.voice?.lang) return langueValide(cours.voice.lang);
  return "fr";
}

function fiche(langue: LangueFormation) {
  return LANGUES_FORMATION.find((l) => l.code === langue) ?? LANGUES_FORMATION[0];
}

/** « français », « anglais »… pour écrire une consigne au rédacteur. */
export function nomLangue(langue: LangueFormation): string {
  return fiche(langue).enFrancais;
}

/**
 * Ce que le rédacteur doit savoir de la langue d'écriture.
 *
 * Les consignes restent en français quelle que soit la langue demandée : ce
 * sont elles qui ont été mises au point leçon après leçon. Seul ce qui sera
 * LU par l'apprenant change de langue — d'où une règle dite sans détour, et
 * répétée à l'endroit où le modèle décide de ce qu'il écrit.
 */
export function regleDeLangue(langue: LangueFormation): string {
  const nom = nomLangue(langue).toUpperCase();
  if (langue === "fr") {
    return `- LANGUE : tout ce que lira l'apprenant est rédigé en FRANÇAIS. Les consignes d'illustration sont en anglais, mais les mots à faire figurer DANS l'image (titres, étiquettes, légendes) y sont cités entre guillemets, en français.`;
  }
  return `- LANGUE : tout ce que lira l'apprenant — titres, texte, exercice, quiz et explications, légendes, citations, fiches, libellés — est rédigé en ${nom}, même si le support et ces consignes sont en français. Traduis le support au besoin, sans en changer les chiffres ni les références. Les noms des champs JSON, eux, ne changent pas.
- Les consignes d'illustration sont en anglais, mais les mots à faire figurer DANS l'image (titres, étiquettes, légendes) y sont cités entre guillemets, en ${nom}.`;
}

/**
 * Ajoute à une consigne d'illustration la langue des mots qu'elle affichera.
 *
 * La consigne elle-même reste en anglais — c'est la langue que les
 * générateurs d'images suivent le mieux. Sans cette phrase, ils écrivent
 * leurs titres et leurs étiquettes dans la langue de la consigne, donc en
 * anglais, quelle que soit la formation.
 *
 * La règle vaut « s'il y a des mots » : une consigne qui demande une image
 * sans texte reste une image sans texte.
 */
export function consigneImage(prompt: string, langue: LangueFormation): string {
  const { enAnglais, label } = fiche(langue);
  const ecriture =
    langue === "ar" ? " in Arabic script, laid out right to left," : "";
  return `${prompt.trim()}

Language of the image: every word visible in the image — titles, labels, captions, legends, annotations — must be written in ${enAnglais} (${label}),${ecriture} correctly spelled with all its accents and diacritics. Translate into ${enAnglais} any label or title quoted in this request. Never write a word in ${
    langue === "en" ? "another language" : "English or any other language"
  }: if a word cannot be rendered correctly in ${enAnglais}, leave it out.`;
}

/**
 * Les quelques intitulés que la génération pose elle-même dans une leçon.
 *
 * Ils étaient écrits en dur, en français : une formation rédigée en anglais
 * se retrouvait avec « Exercice pratique » et « Vérifiez vos acquis » entre
 * deux paragraphes anglais.
 */
export const INTITULES: Record<
  LangueFormation,
  { exercice: string; quiz: string; quizSupport: string; diaporama: string; video: string; aChoisir: string }
> = {
  fr: {
    exercice: "Exercice pratique",
    quiz: "Vérifiez vos acquis",
    quizSupport: "Questions de votre support",
    diaporama: "L'essentiel en images",
    video: "Vidéo",
    aChoisir: "À choisir",
  },
  en: {
    exercice: "Practical exercise",
    quiz: "Check your understanding",
    quizSupport: "Questions from your material",
    diaporama: "The essentials in pictures",
    video: "Video",
    aChoisir: "To choose",
  },
  es: {
    exercice: "Ejercicio práctico",
    quiz: "Comprueba lo aprendido",
    quizSupport: "Preguntas de tu material",
    diaporama: "Lo esencial en imágenes",
    video: "Vídeo",
    aChoisir: "Por elegir",
  },
  pt: {
    exercice: "Exercício prático",
    quiz: "Verifique o que aprendeu",
    quizSupport: "Perguntas do seu material",
    diaporama: "O essencial em imagens",
    video: "Vídeo",
    aChoisir: "Por escolher",
  },
  ar: {
    exercice: "تمرين عملي",
    quiz: "اختبر ما تعلّمته",
    quizSupport: "أسئلة من مادّتك",
    diaporama: "الأهمّ بالصور",
    video: "فيديو",
    aChoisir: "للاختيار",
  },
};

// Réponses lues à voix haute dans la langue du cours.
export const contactParLangue = {
  fr: ["Voici les coordonnées de votre organisme de formation.", "Vous pouvez écrire au formateur depuis cette leçon. Rédigez votre message puis confirmez l’envoi.", "Dans cet aperçu, l’envoi est réservé aux apprenants inscrits."],
  en: ["Here are your training provider’s contact details.", "You can write to your instructor here. Compose your message and confirm to send it.", "Only enrolled learners can send messages. This is a preview."],
  es: ["Estos son los datos de contacto de tu centro.", "Puedes escribir a tu formador aquí. Redacta el mensaje y confirma el envío.", "En esta vista previa solo los alumnos inscritos pueden enviar mensajes."],
  pt: ["Estes são os contatos da instituição.", "Pode escrever ao formador aqui. Escreva a mensagem e confirme o envio.", "Nesta prévia, apenas alunos inscritos podem enviar mensagens."],
  ar: ["إليك بيانات الاتصال بمؤسسة التدريب.", "يمكنك مراسلة المدرب هنا. اكتب رسالتك ثم أكد الإرسال.", "هذه معاينة. الإرسال متاح للمتعلمين المسجلين فقط."],
};
