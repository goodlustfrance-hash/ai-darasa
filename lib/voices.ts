// ============================================================
// Catalogue des voix neurales Microsoft Edge-TTS (gratuites).
// Qualité très supérieure à la synthèse intégrée au navigateur.
// ============================================================

export interface NeuralVoice {
  id: string;
  label: string;
  lang: "fr" | "en";
  gender: "F" | "H";
  accent: string;
  description: string;
}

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
];

export const DEFAULT_VOICE_ID = "fr-FR-DeniseNeural";

export function voicesForLang(lang: "fr" | "en"): NeuralVoice[] {
  return NEURAL_VOICES.filter((v) => v.lang === lang);
}

export function findVoice(id?: string): NeuralVoice | undefined {
  return NEURAL_VOICES.find((v) => v.id === id);
}
