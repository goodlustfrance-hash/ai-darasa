// ============================================================
// Catalogue des voix neurales Microsoft Edge-TTS (gratuites).
// Qualité très supérieure à la synthèse intégrée au navigateur.
// ============================================================

/**
 * Langues proposées à la voix off.
 *
 * Elles suivent les langues de l'interface : un formateur qui publie en
 * espagnol n'avait aucune voix pour narrer son cours, alors que tout le
 * reste de la plateforme lui parlait sa langue.
 */
export type VoiceLang = "fr" | "en" | "es" | "pt" | "ar";

export interface NeuralVoice {
  id: string;
  label: string;
  lang: VoiceLang;
  gender: "F" | "H";
  accent: string;
  /** Rédigée DANS la langue de la voix : elle décrit ce qu'on va entendre. */
  description: string;
}

/** Ordre et libellés du sélecteur de langue. */
export const VOICE_LANGS: { code: VoiceLang; label: string; flag: string }[] = [
  { code: "fr", label: "Français", flag: "🇫🇷" },
  { code: "en", label: "English", flag: "🇬🇧" },
  { code: "es", label: "Español", flag: "🇪🇸" },
  { code: "pt", label: "Português", flag: "🇵🇹" },
  { code: "ar", label: "العربية", flag: "🇸🇦" },
];

/**
 * Locale de repli quand aucune voix n'est choisie.
 *
 * Sert aussi à la synthèse du navigateur et au lecteur des cours exportés,
 * qui ne connaissent que des locales BCP-47.
 */
export const LOCALE_PAR_LANGUE: Record<VoiceLang, string> = {
  fr: "fr-FR",
  en: "en-US",
  es: "es-ES",
  pt: "pt-BR",
  ar: "ar-EG",
};

/** Langues écrites de droite à gauche — l'aperçu doit s'afficher dans le bon sens. */
export const LANGUES_RTL: VoiceLang[] = ["ar"];

/** Phrase lue par le bouton d'aperçu, dans la langue de la voix testée. */
export const PHRASE_APERCU: Record<VoiceLang, string> = {
  fr: "Bonjour, voici un aperçu de la voix off de votre cours.",
  en: "Hello, this is a preview of your course voice-over.",
  es: "Hola, esta es una muestra de la voz en off de su curso.",
  pt: "Olá, esta é uma amostra da narração do seu curso.",
  ar: "مرحبًا، هذه معاينة للتعليق الصوتي الخاص بدورتك.",
};

export const NEURAL_VOICES: NeuralVoice[] = [
  // --- Français ---
  {
    id: "fr-FR-DeniseNeural",
    label: "Denise",
    lang: "fr",
    gender: "F",
    accent: "France",
    description: "Chaleureuse et posée — idéale pour la narration de cours",
  },
  {
    id: "fr-FR-HenriNeural",
    label: "Henri",
    lang: "fr",
    gender: "H",
    accent: "France",
    description: "Grave et assuré — ton professionnel",
  },
  {
    id: "fr-FR-EloiseNeural",
    label: "Éloïse",
    lang: "fr",
    gender: "F",
    accent: "France",
    description: "Jeune et dynamique — public étudiant",
  },
  {
    id: "fr-FR-VivienneMultilingualNeural",
    label: "Vivienne",
    lang: "fr",
    gender: "F",
    accent: "France",
    description: "Multilingue nouvelle génération — très naturelle",
  },
  {
    id: "fr-FR-RemyMultilingualNeural",
    label: "Rémy",
    lang: "fr",
    gender: "H",
    accent: "France",
    description: "Multilingue nouvelle génération — voix masculine douce",
  },
  {
    id: "fr-CA-SylvieNeural",
    label: "Sylvie",
    lang: "fr",
    gender: "F",
    accent: "Canada",
    description: "Accent québécois clair",
  },
  {
    id: "fr-CH-ArianeNeural",
    label: "Ariane",
    lang: "fr",
    gender: "F",
    accent: "Suisse",
    description: "Accent suisse romand",
  },
  {
    id: "fr-BE-CharlineNeural",
    label: "Charline",
    lang: "fr",
    gender: "F",
    accent: "Belgique",
    description: "Accent belge francophone",
  },
  {
    id: "fr-BE-GerardNeural",
    label: "Gérard",
    lang: "fr",
    gender: "H",
    accent: "Belgique",
    description: "Accent belge francophone, voix masculine",
  },
  {
    id: "fr-CA-ThierryNeural",
    label: "Thierry",
    lang: "fr",
    gender: "H",
    accent: "Canada",
    description: "Accent québécois, ton posé",
  },
  {
    id: "fr-CA-AntoineNeural",
    label: "Antoine",
    lang: "fr",
    gender: "H",
    accent: "Canada",
    description: "Accent québécois, timbre chaleureux",
  },
  {
    id: "fr-CA-JeanNeural",
    label: "Jean",
    lang: "fr",
    gender: "H",
    accent: "Canada",
    description: "Accent québécois, diction nette",
  },
  {
    id: "fr-CH-FabriceNeural",
    label: "Fabrice",
    lang: "fr",
    gender: "H",
    accent: "Suisse",
    description: "Accent suisse romand, voix masculine",
  },

  // --- Anglais ---
  {
    id: "en-US-JennyNeural",
    label: "Jenny",
    lang: "en",
    gender: "F",
    accent: "US",
    description: "Friendly and natural — classic e-learning voice",
  },
  {
    id: "en-US-GuyNeural",
    label: "Guy",
    lang: "en",
    gender: "H",
    accent: "US",
    description: "Confident, professional narration",
  },
  {
    id: "en-US-AriaNeural",
    label: "Aria",
    lang: "en",
    gender: "F",
    accent: "US",
    description: "Expressive, news-anchor clarity",
  },
  {
    id: "en-GB-SoniaNeural",
    label: "Sonia",
    lang: "en",
    gender: "F",
    accent: "UK",
    description: "British accent, warm and clear",
  },
  {
    id: "en-GB-RyanNeural",
    label: "Ryan",
    lang: "en",
    gender: "H",
    accent: "UK",
    description: "British accent, calm authority",
  },
  {
    id: "en-AU-NatashaNeural",
    label: "Natasha",
    lang: "en",
    gender: "F",
    accent: "Australie",
    description: "Australian accent, upbeat",
  },
  // Génération « HD » : nettement plus naturelles que les précédentes.
  { id: "en-US-AvaNeural",         label: "Ava",         lang: "en", gender: "F", accent: "US", description: "Newer generation — very natural, conversational" },
  { id: "en-US-AndrewNeural",      label: "Andrew",      lang: "en", gender: "H", accent: "US", description: "Newer generation — warm, easy to follow" },
  { id: "en-US-EmmaNeural",        label: "Emma",        lang: "en", gender: "F", accent: "US", description: "Newer generation — bright and friendly" },
  { id: "en-US-BrianNeural",       label: "Brian",       lang: "en", gender: "H", accent: "US", description: "Newer generation — relaxed narration" },
  { id: "en-US-ChristopherNeural", label: "Christopher", lang: "en", gender: "H", accent: "US", description: "Deep, authoritative" },
  { id: "en-US-MichelleNeural",    label: "Michelle",    lang: "en", gender: "F", accent: "US", description: "Steady, corporate training tone" },
  { id: "en-US-RogerNeural",       label: "Roger",       lang: "en", gender: "H", accent: "US", description: "Mature, documentary style" },
  { id: "en-US-EricNeural",        label: "Eric",        lang: "en", gender: "H", accent: "US", description: "Crisp and neutral" },
  { id: "en-GB-LibbyNeural",       label: "Libby",       lang: "en", gender: "F", accent: "UK", description: "British accent, youthful" },
  { id: "en-GB-ThomasNeural",      label: "Thomas",      lang: "en", gender: "H", accent: "UK", description: "British accent, formal" },
  { id: "en-GB-MaisieNeural",      label: "Maisie",      lang: "en", gender: "F", accent: "UK", description: "British accent, lighter register" },
  { id: "en-CA-ClaraNeural",       label: "Clara",       lang: "en", gender: "F", accent: "Canada", description: "Canadian accent, clear" },
  { id: "en-CA-LiamNeural",        label: "Liam",        lang: "en", gender: "H", accent: "Canada", description: "Canadian accent, even pace" },
  { id: "en-IE-EmilyNeural",       label: "Emily",       lang: "en", gender: "F", accent: "Irlande", description: "Irish accent, warm" },
  { id: "en-IE-ConnorNeural",      label: "Connor",      lang: "en", gender: "H", accent: "Irlande", description: "Irish accent, conversational" },
  { id: "en-IN-NeerjaNeural",      label: "Neerja",      lang: "en", gender: "F", accent: "Inde", description: "Indian English, clear diction" },
  { id: "en-IN-PrabhatNeural",     label: "Prabhat",     lang: "en", gender: "H", accent: "Inde", description: "Indian English, measured" },
  { id: "en-AU-WilliamMultilingualNeural", label: "William", lang: "en", gender: "H", accent: "Australie", description: "Australian accent, multilingual engine" },

  // --- Español ---
  // Sélection resserrée : Microsoft propose vingt-deux pays hispanophones,
  // mais une liste de quarante-cinq voix se parcourt mal. On garde les
  // marchés principaux, toujours par paire homme/femme.
  { id: "es-ES-ElviraNeural",   label: "Elvira",   lang: "es", gender: "F", accent: "Espagne", description: "Voz cálida y pausada — ideal para narrar lecciones" },
  { id: "es-ES-AlvaroNeural",   label: "Álvaro",   lang: "es", gender: "H", accent: "Espagne", description: "Tono profesional y seguro" },
  { id: "es-ES-XimenaNeural",   label: "Ximena",   lang: "es", gender: "F", accent: "Espagne", description: "Voz clara y enérgica" },
  { id: "es-MX-DaliaNeural",    label: "Dalia",    lang: "es", gender: "F", accent: "Mexique", description: "Acento mexicano, cercano y natural" },
  { id: "es-MX-JorgeNeural",    label: "Jorge",    lang: "es", gender: "H", accent: "Mexique", description: "Acento mexicano, dicción firme" },
  { id: "es-AR-ElenaNeural",    label: "Elena",    lang: "es", gender: "F", accent: "Argentine", description: "Acento rioplatense, expresiva" },
  { id: "es-AR-TomasNeural",    label: "Tomás",    lang: "es", gender: "H", accent: "Argentine", description: "Acento rioplatense, ritmo tranquilo" },
  { id: "es-CO-SalomeNeural",   label: "Salomé",   lang: "es", gender: "F", accent: "Colombie", description: "Acento colombiano, muy inteligible" },
  { id: "es-CO-GonzaloNeural",  label: "Gonzalo",  lang: "es", gender: "H", accent: "Colombie", description: "Acento colombiano, tono formativo" },
  { id: "es-CL-CatalinaNeural", label: "Catalina", lang: "es", gender: "F", accent: "Chili", description: "Acento chileno, amable" },
  { id: "es-CL-LorenzoNeural",  label: "Lorenzo",  lang: "es", gender: "H", accent: "Chili", description: "Acento chileno, voz grave" },
  { id: "es-PE-CamilaNeural",   label: "Camila",   lang: "es", gender: "F", accent: "Pérou", description: "Acento peruano, articulación nítida" },
  { id: "es-US-PalomaNeural",   label: "Paloma",   lang: "es", gender: "F", accent: "États-Unis", description: "Español de Estados Unidos, neutro" },
  { id: "es-US-AlonsoNeural",   label: "Alonso",   lang: "es", gender: "H", accent: "États-Unis", description: "Español de Estados Unidos, tono corporativo" },

  // --- Português ---
  // Microsoft n'en propose que cinq : elles y sont toutes.
  { id: "pt-BR-FranciscaNeural",           label: "Francisca", lang: "pt", gender: "F", accent: "Brésil", description: "Voz acolhedora — ideal para narrar aulas" },
  { id: "pt-BR-AntonioNeural",             label: "Antônio",   lang: "pt", gender: "H", accent: "Brésil", description: "Tom profissional e seguro" },
  { id: "pt-BR-ThalitaMultilingualNeural", label: "Thalita",   lang: "pt", gender: "F", accent: "Brésil", description: "Nova geração multilíngue — muito natural" },
  { id: "pt-PT-RaquelNeural",              label: "Raquel",    lang: "pt", gender: "F", accent: "Portugal", description: "Sotaque europeu, dicção clara" },
  { id: "pt-PT-DuarteNeural",              label: "Duarte",    lang: "pt", gender: "H", accent: "Portugal", description: "Sotaque europeu, voz grave" },

  // --- العربية ---
  // Maghreb d'abord — Maroc, Algérie, Tunisie —, puis les variantes les plus
  // largement comprises : égyptienne, golfe et Levant.
  { id: "ar-MA-MounaNeural",   label: "Mouna",   lang: "ar", gender: "F", accent: "Maroc", description: "لهجة مغربية، نبرة هادئة ومناسبة للدروس" },
  { id: "ar-MA-JamalNeural",   label: "Jamal",   lang: "ar", gender: "H", accent: "Maroc", description: "لهجة مغربية، صوت واضح وواثق" },
  { id: "ar-DZ-AminaNeural",   label: "Amina",   lang: "ar", gender: "F", accent: "Algérie", description: "لهجة جزائرية، نطق سلس" },
  { id: "ar-DZ-IsmaelNeural",  label: "Ismaël",  lang: "ar", gender: "H", accent: "Algérie", description: "لهجة جزائرية، إلقاء متزن" },
  { id: "ar-TN-ReemNeural",    label: "Reem",    lang: "ar", gender: "F", accent: "Tunisie", description: "لهجة تونسية، صوت دافئ" },
  { id: "ar-TN-HediNeural",    label: "Hedi",    lang: "ar", gender: "H", accent: "Tunisie", description: "لهجة تونسية، نبرة مهنية" },
  { id: "ar-EG-SalmaNeural",   label: "Salma",   lang: "ar", gender: "F", accent: "Égypte", description: "لهجة مصرية، الأوسع فهمًا في العالم العربي" },
  { id: "ar-EG-ShakirNeural",  label: "Shakir",  lang: "ar", gender: "H", accent: "Égypte", description: "لهجة مصرية، إلقاء واضح" },
  { id: "ar-SA-ZariyahNeural", label: "Zariyah", lang: "ar", gender: "F", accent: "Arabie saoudite", description: "عربية فصحى، نطق دقيق" },
  { id: "ar-SA-HamedNeural",   label: "Hamed",   lang: "ar", gender: "H", accent: "Arabie saoudite", description: "عربية فصحى، صوت رصين" },
  { id: "ar-AE-FatimaNeural",  label: "Fatima",  lang: "ar", gender: "F", accent: "Émirats", description: "لهجة خليجية، نبرة ودودة" },
  { id: "ar-AE-HamdanNeural",  label: "Hamdan",  lang: "ar", gender: "H", accent: "Émirats", description: "لهجة خليجية، إلقاء متمهل" },
];

export const DEFAULT_VOICE_ID = "fr-FR-DeniseNeural";

export function voicesForLang(lang: VoiceLang): NeuralVoice[] {
  return NEURAL_VOICES.filter((v) => v.lang === lang);
}

/** Première voix de la langue — celle qu'on retient quand on en change. */
export function voixParDefaut(lang: VoiceLang): string {
  return voicesForLang(lang)[0]?.id ?? DEFAULT_VOICE_ID;
}

/**
 * Locale à annoncer au moteur de synthèse.
 *
 * L'identifiant de la voix la porte déjà (« es-MX-DaliaNeural » → es-MX) :
 * la déduire de là plutôt que de la langue conserve l'accent choisi. Sans
 * cela, une voix mexicaine était annoncée comme espagnole d'Espagne.
 */
export function localeDeVoix(voiceId: string | undefined, lang: VoiceLang): string {
  const parts = voiceId?.split("-");
  if (parts && parts.length >= 2 && /^[a-z]{2}$/.test(parts[0]) && /^[A-Z]{2}$/.test(parts[1])) {
    return `${parts[0]}-${parts[1]}`;
  }
  return LOCALE_PAR_LANGUE[lang] ?? LOCALE_PAR_LANGUE.fr;
}

export function findVoice(id?: string): NeuralVoice | undefined {
  return NEURAL_VOICES.find((v) => v.id === id);
}
