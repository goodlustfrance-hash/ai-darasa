// Paramètres de personnalisation de la page d'accueil — stockés en localStorage

export type ButtonShape   = "pill" | "rounded" | "square";
export type HeroGradient  = "dark-blue" | "purple" | "emerald" | "sunset" | "midnight";
/** Teinte : « dark » assombrit, « light » éclaircit */
export type HeroTone      = "dark" | "light";
export type HeroFontKey   = "system" | "serif" | "poster" | "wide" | "mono";

/** Éléments du héros que l'on peut retirer ou remettre un par un. */
export interface HeroBlocks {
  badge:        boolean;
  title:        boolean;
  description:  boolean;
  search:       boolean;
  buttons:      boolean;
  illustration: boolean;
}

/** Un témoignage du bandeau d'avis. */
export interface Avis {
  nom:    string;
  role?:  string;
  texte:  string;
  /** 1 à 5 ; 5 par défaut */
  note?:  number;
}

export interface HomepageSettings {
  accentColor:  string;
  heroGradient: HeroGradient;
  buttonShape:  ButtonShape;
  /** Image de fond du héros — le dégradé sert de repli et de teinte */
  heroImage?:   string;
  /** Opacité du voile posé sur l'image, 0 à 100 (lisibilité du texte) */
  heroOverlay?: number;
  /** Voile sombre (défaut) ou clair, pour éclaircir une photo sombre */
  heroTone?: HeroTone;
  /** Texte clair (défaut) ou sombre — à accorder avec le voile */
  heroTextTone?: HeroTone;
  /** Cadrage horizontal de l'image, 0 (gauche) à 100 (droite) */
  heroPosX?: number;
  /** Cadrage vertical de l'image, 0 (haut) à 100 (bas) */
  heroPosY?: number;
  /** Police du titre du héros */
  heroFont?: HeroFontKey;
  /** Taille du titre, en pourcentage de la taille de référence (60 à 140) */
  heroTitleScale?: number;
  /** Blocs affichés dans le héros */
  heroBlocks?: HeroBlocks;
  /**
   * Images de la vitrine (« Trois étapes »), une par panneau.
   *
   * Vide, chaque panneau garde son visuel dessiné : il pèse zéro octet et
   * ne vieillit pas. Renseignée, l'URL le remplace — c'est prévu pour de
   * vraies photos de formation, pas pour du décor de banque d'images.
   */
  vitrineImages?: string[];
  /**
   * Traitement appliqué aux images importées pour qu'elles épousent la
   * charte sombre. Voir `components/landing/image-charte`.
   */
  vitrineFiltre?: "aucun" | "nuit" | "bichromie" | "accent";
  /**
   * Dégradé d'effacement du contour des images de la vitrine : c'est ce
   * qui empêche une photo de rester un rectangle posé sur la page.
   */
  vitrineEstompe?: "aucune" | "bas" | "bords" | "halo";
  /**
   * Par panneau : montrer l'image ENTIÈRE plutôt que la recadrer.
   *
   * Une photographie supporte le recadrage — on lui coupe les bords sans
   * rien perdre. Une infographie ou un schéma, non : on lui coupe la
   * moitié du propos. D'où un réglage par image et pas un réglage global.
   */
  vitrineEntiere?: boolean[];
  /**
   * Avis affichés dans le bandeau défilant de la page d'accueil.
   *
   * Vide par défaut, et le bandeau ne s'affiche pas tant qu'il l'est.
   * C'est délibéré : livrer des témoignages d'exemple ferait publier des
   * avis clients inventés au premier déploiement. L'écran de réglage
   * propose un bouton qui les pré-remplit, à modifier avant publication.
   */
  avis?: Avis[];
  sections: {
    features:     boolean;
    courses:      boolean;
    builder:      boolean;
    how:          boolean;
    testimonials: boolean;
    profiles:     boolean;
    cta:          boolean;
  };
}

export const DEFAULT_SETTINGS: HomepageSettings = {
  accentColor:  "#f97316",
  heroGradient: "dark-blue",
  buttonShape:  "pill",
  heroImage:    "",
  heroOverlay:  55,
  heroTone:     "dark",
  heroTextTone: "light",
  heroPosX:     50,
  heroPosY:     50,
  heroFont:     "system",
  heroTitleScale: 100,
  vitrineFiltre: "nuit",
  vitrineEstompe: "halo",
  avis:         [],
  heroBlocks: {
    badge:        true,
    title:        true,
    description:  true,
    search:       true,
    buttons:      true,
    illustration: true,
  },
  sections: {
    features:     true,
    courses:      true,
    builder:      true,
    how:          true,
    testimonials: true,
    profiles:     true,
    cta:          true,
  },
};

export const HERO_GRADIENTS: Record<HeroGradient, { bg: string; label: string }> = {
  "dark-blue": { bg: "linear-gradient(135deg,#0f1f3d,#1a3875)", label: "Marine"           },
  "purple":    { bg: "linear-gradient(135deg,#2d1b69,#1a1a4e)", label: "Violet nuit"       },
  "emerald":   { bg: "linear-gradient(135deg,#064e3b,#0f172a)", label: "Forêt"             },
  "sunset":    { bg: "linear-gradient(135deg,#7c3aed,#db2777)", label: "Coucher de soleil" },
  "midnight":  { bg: "linear-gradient(135deg,#0f0f1a,#1a1a2e)", label: "Minuit"           },
};

/**
 * Polices du titre — piles système uniquement.
 *
 * Aucune police n'est téléchargée : la page d'accueil s'affiche
 * instantanément, et rien ne dépend d'un service extérieur.
 */
export const HERO_FONTS: Record<HeroFontKey, { label: string; stack: string }> = {
  system: {
    label: "Moderne",
    stack: 'ui-sans-serif, system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  },
  serif: {
    label: "Élégante",
    stack: 'Georgia, "Times New Roman", "Palatino Linotype", serif',
  },
  poster: {
    label: "Affiche",
    stack: 'Impact, Haettenschweiler, "Arial Narrow Bold", "Anton", sans-serif',
  },
  wide: {
    label: "Généreuse",
    stack: 'Verdana, Geneva, "DejaVu Sans", sans-serif',
  },
  mono: {
    label: "Technique",
    stack: '"Courier New", "Roboto Mono", ui-monospace, monospace',
  },
};

/**
 * Témoignages d'exemple, proposés dans l'écran de réglage.
 *
 * Ils ne sont JAMAIS publiés tout seuls : c'est un bouton du Super Admin
 * qui les insère, pour montrer le format et la longueur qui tient bien
 * dans une carte. Les noms sont volontairement des placeholders — il
 * faut les remplacer, pas les laisser tels quels.
 */
export const AVIS_EXEMPLES: Avis[] = [
  {
    nom: "Prénom Nom",
    role: "Fonction · Nom de l'organisme",
    texte:
      "Remplacez ce texte par un vrai retour de client. Deux ou trois phrases suffisent : ce qu'il faisait avant, ce qui a changé, et le résultat concret.",
    note: 5,
  },
  {
    nom: "Prénom Nom",
    role: "Fonction · Nom de l'organisme",
    texte:
      "Un avis précis convainc mieux qu'un avis enthousiaste : citez un délai, un nombre de formations, un taux de réussite.",
    note: 5,
  },
  {
    nom: "Prénom Nom",
    role: "Fonction · Nom de l'organisme",
    texte:
      "Gardez le nom et la fonction réels de la personne, avec son accord : un témoignage anonyme ne rassure personne.",
    note: 5,
  },
];

export const ACCENT_PRESETS = [
  "#f97316", // orange (défaut)
  "#3b82f6", // bleu
  "#8b5cf6", // violet
  "#10b981", // vert
  "#ec4899", // rose
  "#eab308", // jaune
  "#ef4444", // rouge
  "#06b6d4", // cyan
];

const STORAGE_KEY = "ai-darasa-homepage";

export function loadHomepageSettings(): HomepageSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<HomepageSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      sections:   { ...DEFAULT_SETTINGS.sections,      ...(parsed.sections ?? {}) },
      heroBlocks: { ...DEFAULT_SETTINGS.heroBlocks!,   ...(parsed.heroBlocks ?? {}) },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveHomepageSettings(s: HomepageSettings): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    window.dispatchEvent(new Event("hp-settings-changed"));
  } catch {}
}

/**
 * Réglages partagés par tous les visiteurs.
 *
 * Le localStorage ne fait connaître l'habillage qu'au navigateur qui l'a
 * enregistré : la page d'accueil restait donc inchangée pour tout le monde.
 * On lit d'abord la base, et on retombe sur le navigateur en mode démo.
 */
export async function fetchHomepageSettings(): Promise<HomepageSettings> {
  const local = loadHomepageSettings();
  try {
    const res = await fetch("/api/public/homepage", { cache: "no-store" });
    const data = await res.json();
    if (!data?.settings) return local;
    const distant = data.settings as Partial<HomepageSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...distant,
      sections:   { ...DEFAULT_SETTINGS.sections,    ...(distant.sections ?? {}) },
      heroBlocks: { ...DEFAULT_SETTINGS.heroBlocks!, ...(distant.heroBlocks ?? {}) },
    };
  } catch {
    return local;
  }
}

/** Publie les réglages pour tous les visiteurs (Super Admin). */
export async function publishHomepageSettings(s: HomepageSettings): Promise<void> {
  saveHomepageSettings(s);
  const res = await fetch("/api/public/homepage", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(s),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error ?? "Publication impossible.");
  }
}

export function resetHomepageSettings(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new Event("hp-settings-changed"));
  } catch {}
}

// ── Habillage du héros ────────────────────────────────────────────────────
//
// Un seul calcul, partagé par la page publique et par l'aperçu de l'éditeur :
// sans cela les deux divergent, et l'aperçu ment.

export interface HeroSkin {
  /** Le texte doit-il être clair ? */
  texteClair: boolean;
  /** Pile de polices du titre */
  police: string;
  /** Multiplicateur de taille du titre */
  echelle: number;
  blocs: HeroBlocks;
  /** Voile posé sur l'image — plus dense en bas sur mobile */
  voile: (mobile: boolean) => string;
}

export function heroSkin(s: HomepageSettings): HeroSkin {
  const opacite = (s.heroOverlay ?? 55) / 100;
  const rgb = (s.heroTone ?? "dark") === "light" ? "255,255,255" : "8,14,32";
  return {
    texteClair: (s.heroTextTone ?? "light") === "light",
    police: HERO_FONTS[s.heroFont ?? "system"].stack,
    echelle: (s.heroTitleScale ?? 100) / 100,
    blocs: { ...DEFAULT_SETTINGS.heroBlocks!, ...(s.heroBlocks ?? {}) },
    // Sur mobile le texte couvre toute la largeur : le voile y est renforcé.
    // Il est plafonné à 0,9 — au-delà l'image disparaissait complètement, et
    // les réglages de cadrage ne servaient plus à rien.
    voile: (mobile: boolean) =>
      mobile
        ? `linear-gradient(180deg, rgba(${rgb},${Math.min(0.9, opacite + 0.15)}) 0%, rgba(${rgb},${Math.min(0.9, opacite + 0.3)}) 100%)`
        : `linear-gradient(100deg, rgba(${rgb},${opacite}) 0%, rgba(${rgb},${Math.max(0, opacite - 0.25)}) 100%)`,
  };
}

/** Retourne la classe Tailwind correspondant à la forme de bouton. */
export function btnRadius(shape: ButtonShape): string {
  if (shape === "pill")    return "rounded-full";
  if (shape === "square")  return "rounded-none";
  return "rounded-lg";
}
