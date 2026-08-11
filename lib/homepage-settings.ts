// Paramètres de personnalisation de la page d'accueil — stockés en localStorage

export type ButtonShape   = "pill" | "rounded" | "square";
export type HeroGradient  = "dark-blue" | "purple" | "emerald" | "sunset" | "midnight";

export interface HomepageSettings {
  accentColor:  string;
  heroGradient: HeroGradient;
  buttonShape:  ButtonShape;
  /** Image de fond du héros — le dégradé sert de repli et de teinte */
  heroImage?:   string;
  /** Opacité du voile sombre posé sur l'image, 0 à 100 (lisibilité du texte) */
  heroOverlay?: number;
  /** Cadrage horizontal de l'image, 0 (gauche) à 100 (droite) */
  heroPosX?: number;
  /** Cadrage vertical de l'image, 0 (haut) à 100 (bas) */
  heroPosY?: number;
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
  heroPosX:     50,
  heroPosY:     50,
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
      sections: { ...DEFAULT_SETTINGS.sections, ...(parsed.sections ?? {}) },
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
      sections: { ...DEFAULT_SETTINGS.sections, ...(distant.sections ?? {}) },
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

/** Retourne la classe Tailwind correspondant à la forme de bouton. */
export function btnRadius(shape: ButtonShape): string {
  if (shape === "pill")    return "rounded-full";
  if (shape === "square")  return "rounded-none";
  return "rounded-lg";
}
