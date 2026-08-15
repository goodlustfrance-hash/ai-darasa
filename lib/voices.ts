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
];

export const DEFAULT_VOICE_ID = "fr-FR-DeniseNeural";

export function voicesForLang(lang: "fr" | "en"): NeuralVoice[] {
  return NEURAL_VOICES.filter((v) => v.lang === lang);
}

export function findVoice(id?: string): NeuralVoice | undefined {
  return NEURAL_VOICES.find((v) => v.id === id);
}
