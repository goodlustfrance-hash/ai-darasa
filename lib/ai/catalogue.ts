// ============================================================
// Catalogue des fournisseurs d'IA.
//
// UNE seule déclaration par fournisseur, lue par tout le reste : le panneau
// de saisie, la validation des clés, le routeur, l'écran de test. Les trois
// listes qui coexistaient (panneau, route de test, moteur de génération)
// finissaient par diverger — un fournisseur ajouté quelque part restait
// invisible ailleurs.
//
// Aucun secret ici : uniquement ce qu'un fournisseur sait faire, avec quel
// modèle par défaut, et à quoi ressemble sa clé.
// ============================================================

/** Ce qu'on demande à une IA. */
export type Modalite = "texte" | "image" | "video" | "voix";

export const MODALITES: Modalite[] = ["texte", "image", "video", "voix"];

export const MODALITE_LABELS: Record<Modalite, string> = {
  texte: "Texte et structure du cours",
  image: "Illustrations",
  video: "Vidéos et avatars",
  voix: "Voix off",
};

/**
 * Ce qu'un fournisseur sait faire pour une modalité donnée.
 *
 * `rang` classe la QUALITÉ perçue, du meilleur (1) au moins bon. C'est ce
 * classement que suit le routeur quand l'administrateur n'a rien imposé :
 * il choisit le meilleur outil disponible parmi les clés réellement saisies,
 * plutôt que le premier venu.
 */
export interface Aptitude {
  rang: number;
  modeleDefaut: string;
  /** Ce que le fournisseur produit concrètement, en clair */
  note?: string;
}

export interface Fournisseur {
  id: string;
  label: string;
  purpose: string;
  console: string;
  /** Modalités servies, avec le classement de qualité de chacune */
  aptitudes: Partial<Record<Modalite, Aptitude>>;
  /** Forme attendue de la clé — refuse une coquille avant l'enregistrement */
  formatCle?: { motif: RegExp; attendu: string };
  /** Le modèle est-il libre de saisie ? (identifiant à copier du catalogue) */
  modeleLibre?: boolean;
  model_examples?: string[];
  models_url?: string;
  /**
   * Génération réellement branchée aujourd'hui. Un fournisseur peut être
   * déclaré, sa clé validée et testée, sans que la modalité soit encore
   * exécutable — le dire évite de laisser croire à une panne.
   */
  operationnel?: Partial<Record<Modalite, boolean>>;
}

export const FOURNISSEURS: Fournisseur[] = [
  // ── Texte ────────────────────────────────────────────────────────────────
  {
    id: "anthropic",
    label: "Anthropic Claude",
    purpose: "Génération de cours — qualité rédactionnelle maximale",
    console: "https://console.anthropic.com/settings/keys",
    aptitudes: { texte: { rang: 1, modeleDefaut: "claude-opus-5" } },
    formatCle: { motif: /^sk-ant-[A-Za-z0-9\-_]{20,}$/, attendu: "sk-ant-…" },
    operationnel: { texte: true },
  },
  {
    id: "openai",
    label: "OpenAI",
    purpose: "Cours, illustrations (DALL·E 3 / gpt-image-1) et voix off",
    console: "https://platform.openai.com/api-keys",
    aptitudes: {
      texte: { rang: 2, modeleDefaut: "gpt-4o" },
      image: { rang: 2, modeleDefaut: "gpt-image-1" },
      voix: { rang: 2, modeleDefaut: "gpt-4o-mini-tts" },
    },
    formatCle: { motif: /^sk-[A-Za-z0-9\-_]{20,}$/, attendu: "sk-…" },
    operationnel: { texte: true, image: true, voix: true },
  },
  {
    id: "gemini",
    label: "Google Gemini",
    purpose: "Cours et illustrations (Imagen) — offre gratuite généreuse",
    console: "https://aistudio.google.com/apikey",
    aptitudes: {
      texte: { rang: 3, modeleDefaut: "gemini-flash-latest" },
      // Vérifié sur une vraie clé : « imagen-3.0-generate-002 » n'existe plus
      // côté API Gemini. Les modèles « gemini-*-image » passent par
      // generateContent, les « imagen-4.* » par predict — l'adaptateur
      // reconnaît les deux.
      image: { rang: 3, modeleDefaut: "gemini-3.1-flash-image" },
    },
    // Google émet deux formes : « AIza… » (AI Studio historique) et « AQ.… »
    // (clés récentes). N'accepter que la première refusait des clés
    // parfaitement valides, déjà en service sur cette plateforme.
    formatCle: { motif: /^(AIza|AQ\.)[A-Za-z0-9\-_.]{20,}$/, attendu: "AIza… ou AQ.…" },
    operationnel: { texte: true, image: true },
  },
  {
    id: "openrouter",
    label: "OpenRouter (passerelle multi-modèles)",
    purpose:
      "Une seule clé pour des centaines de modèles — texte ET images. Laissez le modèle sur « auto » : la plateforme choisit alors, dans le catalogue du jour, un modèle rapide pour le plan et les diaporamas, un modèle qui écrit bien pour les leçons, et un générateur d'images pour les illustrations. Sans crédits sur le compte, elle se rabat d'elle-même sur les modèles gratuits. Pour imposer un modèle de texte précis, écrivez son identifiant « éditeur/modèle ».",
    console: "https://openrouter.ai/keys",
    aptitudes: {
      // « auto » : voir lib/ai/openrouter-aiguillage.ts. Le défaut était un
      // identifiant figé, « openai/gpt-4o-mini » — un seul modèle, d'une
      // autre époque, pour tout faire.
      texte: {
        rang: 4,
        modeleDefaut: "auto",
        note: "auto = un modèle par tâche, choisi dans le catalogue du jour.",
      },
      // Derrière les fournisseurs branchés en direct : à qualité égale, un
      // intermédiaire de moins.
      image: { rang: 6, modeleDefaut: "auto" },
      // Clips courts, à la demande et payants : lancés à la main depuis un
      // bloc vidéo, jamais par la génération automatique d'un cours.
      video: {
        rang: 8,
        modeleDefaut: "auto",
        note: "Clips de quelques secondes, à la demande — facturés par OpenRouter.",
      },
    },
    formatCle: { motif: /^sk-or-[A-Za-z0-9\-_]{20,}$/, attendu: "sk-or-…" },
    modeleLibre: true,
    // Volontairement aucun identifiant de modèle ici : ils changent tous les
    // mois, et un exemple périmé recopié par un formateur donne une clé qui
    // ne génère plus rien.
    model_examples: ["auto", "openrouter/free"],
    models_url: "https://openrouter.ai/models",
    operationnel: { texte: true, image: true, video: true },
  },
  {
    id: "groq",
    label: "Groq (Llama ultra-rapide)",
    purpose: "Génération de cours — Llama 3.3 70B, inférence ultra-rapide, gratuit",
    console: "https://console.groq.com/keys",
    aptitudes: { texte: { rang: 5, modeleDefaut: "llama-3.3-70b-versatile" } },
    formatCle: { motif: /^gsk_[A-Za-z0-9]{20,}$/, attendu: "gsk_…" },
    operationnel: { texte: true },
  },
  {
    id: "mistral",
    label: "Mistral AI",
    purpose:
      "Génération de cours. Préférez un modèle « small » : les gros modèles dépassent souvent la limite de 60 s d'une leçon.",
    console: "https://console.mistral.ai/api-keys/",
    aptitudes: { texte: { rang: 6, modeleDefaut: "mistral-large-latest" } },
    modeleLibre: true,
    model_examples: ["mistral-small-latest", "open-mistral-nemo", "mistral-large-latest"],
    models_url: "https://docs.mistral.ai/getting-started/models/models_overview/",
    operationnel: { texte: true },
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    purpose: "Génération de cours — très performant et peu coûteux",
    console: "https://platform.deepseek.com/api_keys",
    aptitudes: { texte: { rang: 7, modeleDefaut: "deepseek-chat" } },
    formatCle: { motif: /^sk-[A-Za-z0-9]{20,}$/, attendu: "sk-…" },
    operationnel: { texte: true },
  },
  {
    id: "perplexity",
    label: "Perplexity",
    purpose:
      "Génération de cours ADOSSÉE À UNE RECHERCHE WEB : le modèle consulte des sources en ligne avant de rédiger, et les cite. Précieux pour un sujet qui bouge — réglementation, outils, chiffres de l'année. Contrepartie : chaque appel est plus lent qu'un modèle qui rédige de mémoire, et la réponse contient des renvois de source à relire.",
    console: "https://www.perplexity.ai/account/api/keys",
    aptitudes: {
      texte: {
        rang: 8,
        modeleDefaut: "sonar",
        note: "sonar cherche puis rédige ; sonar-pro cite davantage de sources.",
      },
    },
    formatCle: { motif: /^pplx-[A-Za-z0-9\-_]{20,}$/, attendu: "pplx-…" },
    modeleLibre: true,
    model_examples: ["sonar", "sonar-pro", "sonar-reasoning", "sonar-reasoning-pro"],
    models_url: "https://docs.perplexity.ai/getting-started/models",
    operationnel: { texte: true },
  },

  // ── Images ───────────────────────────────────────────────────────────────
  {
    id: "stability",
    label: "Stability AI",
    purpose: "Illustrations — Stable Diffusion 3.5, rendu rapide et peu coûteux",
    console: "https://platform.stability.ai/account/keys",
    aptitudes: { image: { rang: 4, modeleDefaut: "sd3.5-large" } },
    formatCle: { motif: /^sk-[A-Za-z0-9]{20,}$/, attendu: "sk-…" },
    modeleLibre: true,
    model_examples: ["sd3.5-large", "sd3.5-medium", "core"],
    operationnel: { image: true },
  },
  {
    id: "replicate",
    label: "Replicate",
    purpose: "Illustrations et vidéos — Flux, SDXL et des centaines de modèles",
    console: "https://replicate.com/account/api-tokens",
    aptitudes: {
      image: { rang: 1, modeleDefaut: "black-forest-labs/flux-1.1-pro" },
      video: { rang: 3, modeleDefaut: "minimax/video-01" },
    },
    formatCle: { motif: /^r8_[A-Za-z0-9]{20,}$/, attendu: "r8_…" },
    modeleLibre: true,
    model_examples: [
      "black-forest-labs/flux-1.1-pro",
      "black-forest-labs/flux-schnell",
      "stability-ai/sdxl",
    ],
    models_url: "https://replicate.com/explore",
    operationnel: { image: true },
  },
  {
    id: "kie",
    label: "kie.ai",
    purpose: "Images et vidéos premium (Flux, Veo) par une passerelle unique",
    console: "https://kie.ai/api-key",
    aptitudes: {
      image: { rang: 5, modeleDefaut: "flux-kontext-pro" },
      video: { rang: 4, modeleDefaut: "veo3-fast" },
    },
    modeleLibre: true,
  },

  // ── Vidéo ────────────────────────────────────────────────────────────────
  {
    id: "runway",
    label: "Runway",
    purpose: "Vidéos génératives — Gen-3 Alpha",
    console: "https://dev.runwayml.com/",
    aptitudes: { video: { rang: 1, modeleDefaut: "gen3a_turbo" } },
    formatCle: { motif: /^key_[A-Za-z0-9]{20,}$/, attendu: "key_…" },
  },
  {
    id: "pika",
    label: "Pika",
    purpose: "Vidéos courtes génératives",
    console: "https://pika.art/",
    aptitudes: { video: { rang: 5, modeleDefaut: "pika-2.0" } },
  },
  {
    id: "heygen",
    label: "HeyGen",
    purpose: "Avatars parlants — un formateur virtuel qui présente la leçon",
    console: "https://app.heygen.com/settings/api",
    aptitudes: { video: { rang: 2, modeleDefaut: "avatar" } },
  },
  {
    id: "synthesia",
    label: "Synthesia",
    purpose: "Avatars parlants d'entreprise",
    console: "https://app.synthesia.io/#/account/integrations",
    aptitudes: { video: { rang: 6, modeleDefaut: "avatar" } },
  },

  {
    id: "youtube",
    label: "YouTube (recherche de vidéos)",
    purpose:
      "Retrouve la démonstration filmée qu'une leçon appelle, et l'intègre au cours. Ce n'est PAS une IA : la clé donne accès à la recherche officielle de YouTube, qui ne rend que des vidéos publiques et intégrables. Clé gratuite — créez-la dans Google Cloud et activez « YouTube Data API v3 ». Environ 99 recherches par jour.",
    console: "https://console.cloud.google.com/apis/library/youtube.googleapis.com",
    aptitudes: {
      video: {
        rang: 9,
        // Vide à dessein : une recherche n'a pas de modèle, et le panneau
        // Clés API n'affiche le champ « Modèle » que s'il y en a un.
        modeleDefaut: "",
        note: "Recherche de vidéos existantes — ne fabrique aucune vidéo.",
      },
    },
    formatCle: { motif: /^AIza[A-Za-z0-9\-_]{20,}$/, attendu: "AIza…" },
    operationnel: { video: true },
  },

  // ── Voix ─────────────────────────────────────────────────────────────────
  {
    id: "elevenlabs",
    label: "ElevenLabs",
    purpose: "Voix off ultra-réalistes (sinon Edge-TTS, gratuit)",
    console: "https://elevenlabs.io/app/settings/api-keys",
    aptitudes: { voix: { rang: 1, modeleDefaut: "eleven_multilingual_v2" } },
    modeleLibre: true,
    model_examples: ["eleven_multilingual_v2", "eleven_turbo_v2_5", "eleven_flash_v2_5"],
    operationnel: { voix: true },
  },
];

const PAR_ID = new Map(FOURNISSEURS.map((f) => [f.id, f]));

export function fournisseur(id: string): Fournisseur | undefined {
  return PAR_ID.get(id);
}

export function estFournisseurConnu(id: string): boolean {
  return PAR_ID.has(id);
}

/** Fournisseurs servant une modalité, du meilleur au moins bon. */
export function fournisseursPour(modalite: Modalite): Fournisseur[] {
  return FOURNISSEURS.filter((f) => f.aptitudes[modalite]).sort(
    (a, b) => a.aptitudes[modalite]!.rang - b.aptitudes[modalite]!.rang
  );
}

/** Modalités servies par un fournisseur. */
export function modalitesDe(id: string): Modalite[] {
  const f = PAR_ID.get(id);
  if (!f) return [];
  return MODALITES.filter((m) => f.aptitudes[m]);
}

/** Modèle par défaut d'un fournisseur pour une modalité. */
export function modeleDefaut(id: string, modalite: Modalite): string {
  return PAR_ID.get(id)?.aptitudes[modalite]?.modeleDefaut ?? "";
}

/** La génération est-elle réellement branchée pour ce couple ? */
export function estOperationnel(id: string, modalite: Modalite): boolean {
  return Boolean(PAR_ID.get(id)?.operationnel?.[modalite]);
}

/**
 * Vérifie la forme d'une clé avant de l'enregistrer.
 *
 * Une clé tronquée au copier-coller — cas le plus fréquent — ne se
 * découvrait qu'à la première génération, plusieurs minutes plus tard et
 * sur un message venu du fournisseur. Le contrôle reste volontairement
 * indulgent : refuser une clé valide à cause d'un préfixe qui change
 * coûterait plus cher que d'en laisser passer une fausse, que le bouton
 * « Tester » attrapera de toute façon.
 */
export function validerFormatCle(id: string, cle: string): string | null {
  const f = PAR_ID.get(id);
  if (!f) return "Fournisseur inconnu.";
  const valeur = cle.trim();
  if (valeur.length < 12) {
    return "Cette clé semble trop courte : elle a probablement été tronquée à la copie.";
  }
  if (/\s/.test(valeur)) {
    return "Cette clé contient un espace ou un retour à la ligne. Recopiez-la sans mise en forme.";
  }
  if (f.formatCle && !f.formatCle.motif.test(valeur)) {
    return `Une clé ${f.label} commence normalement par « ${f.formatCle.attendu} ». Vérifiez que vous n'avez pas collé la clé d'un autre service.`;
  }
  return null;
}
