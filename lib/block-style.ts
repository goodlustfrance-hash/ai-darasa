import type { BlockStyle, CourseTheme } from "./types";

// ============================================================
// Conversion des réglages de mise en forme en CSS — partagée par
// l'éditeur, le lecteur et l'export HTML autonome.
// ============================================================

export function blockStyleToCss(style?: BlockStyle): React.CSSProperties {
  if (!style) return {};
  return {
    color: style.color || undefined,
    backgroundColor:
      style.bgColor && style.bgColor !== "transparent" ? style.bgColor : undefined,
    fontSize: style.fontSize ? `${style.fontSize}px` : undefined,
    fontFamily: style.fontFamily || undefined,
    fontWeight: style.bold ? 700 : undefined,
    fontStyle: style.italic ? "italic" : undefined,
    textDecoration: style.underline ? "underline" : undefined,
    textTransform: style.uppercase ? "uppercase" : undefined,
    textAlign: style.align,
    padding: style.bgColor && style.bgColor !== "transparent" ? "1rem" : undefined,
    borderRadius: style.bgColor && style.bgColor !== "transparent" ? "0.75rem" : undefined,
    maxWidth: style.maxWidth ? `${style.maxWidth}px` : undefined,
    // Les marges sont appliquées via blockMarginStyle() sur l'élément wrapper
  };
}

/** Retourne uniquement les propriétés de marge — à appliquer sur l'élément wrapper du bloc. */
export function blockMarginStyle(style?: BlockStyle): React.CSSProperties {
  if (!style) return {};
  const s: React.CSSProperties = {};
  if (style.marginTop != null) s.marginTop = `${style.marginTop}px`;
  if (style.marginRight != null) s.marginRight = `${style.marginRight}px`;
  if (style.marginBottom != null) s.marginBottom = `${style.marginBottom}px`;
  if (style.marginLeft != null) s.marginLeft = `${style.marginLeft}px`;
  return s;
}

/** Même conversion, mais en chaîne CSS inline (export HTML). */
export function blockStyleToInline(style?: BlockStyle): string {
  const css = blockStyleToCss(style);
  return Object.entries(css)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}:${v}`)
    .join(";");
}

/** Fond de page défini par le créateur. */
export function themeToCss(theme?: CourseTheme): React.CSSProperties {
  const typography: React.CSSProperties = {
    ...(theme?.text_color ? { color: theme.text_color } : {}),
    ...(theme?.font_family ? { fontFamily: theme.font_family } : {}),
  };
  if (!theme || theme.background_type === "none" || !theme.background_value) {
    return typography;
  }
  const base: React.CSSProperties = typography;
  switch (theme.background_type) {
    case "color":
      return { ...base, background: theme.background_value };
    case "gradient":
      return { ...base, background: theme.background_value };
    case "image":
      return {
        ...base,
        backgroundImage: `url(${theme.background_value})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundAttachment: "fixed",
      };
    default:
      return base;
  }
}

/** Dégradés proposés dans l'éditeur. */
export const GRADIENT_PRESETS = [
  { label: "Violet nuit", value: "linear-gradient(135deg, #1e1b4b 0%, #4c1d95 50%, #0e7490 100%)" },
  { label: "Aurore", value: "linear-gradient(135deg, #fdf2f8 0%, #ede9fe 50%, #dbeafe 100%)" },
  { label: "Océan", value: "linear-gradient(135deg, #0f172a 0%, #075985 60%, #0d9488 100%)" },
  { label: "Coucher de soleil", value: "linear-gradient(135deg, #7c2d12 0%, #ea580c 50%, #fbbf24 100%)" },
  { label: "Forêt", value: "linear-gradient(135deg, #052e16 0%, #15803d 60%, #65a30d 100%)" },
  { label: "Ardoise douce", value: "linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%)" },
  { label: "Braise", value: "linear-gradient(135deg, #450a0a 0%, #b91c1c 55%, #f97316 100%)" },
  { label: "Menthe", value: "linear-gradient(135deg, #ecfdf5 0%, #a7f3d0 50%, #67e8f9 100%)" },
  { label: "Améthyste", value: "linear-gradient(135deg, #2e1065 0%, #7e22ce 50%, #db2777 100%)" },
  { label: "Sable", value: "linear-gradient(135deg, #fffbeb 0%, #fde68a 55%, #fdba74 100%)" },
  { label: "Minuit", value: "linear-gradient(135deg, #020617 0%, #1e293b 60%, #334155 100%)" },
  { label: "Néon", value: "linear-gradient(135deg, #4c0519 0%, #7c3aed 45%, #06b6d4 100%)" },
  { label: "Papier", value: "linear-gradient(135deg, #ffffff 0%, #f5f5f4 100%)" },
  { label: "Lagon", value: "linear-gradient(135deg, #164e63 0%, #0891b2 55%, #a5f3fc 100%)" },
  { label: "Rubis", value: "linear-gradient(135deg, #4c0519 0%, #be123c 60%, #fb7185 100%)" },
];

/** Couleurs unies proposées pour le fond de page. */
export const SOLID_PRESETS = [
  { label: "Noir profond", value: "#0a0a0f" },
  { label: "Ardoise", value: "#0f172a" },
  { label: "Anthracite", value: "#18181b" },
  { label: "Bleu nuit", value: "#0c1b3a" },
  { label: "Prune", value: "#2e1065" },
  { label: "Vert forêt", value: "#052e16" },
  { label: "Bordeaux", value: "#450a0a" },
  { label: "Blanc", value: "#ffffff" },
  { label: "Ivoire", value: "#fefce8" },
  { label: "Gris perle", value: "#f1f5f9" },
  { label: "Beige", value: "#f5f5f4" },
  { label: "Bleu pâle", value: "#eff6ff" },
  { label: "Rose pâle", value: "#fdf2f8" },
  { label: "Menthe pâle", value: "#ecfdf5" },
  { label: "Lavande", value: "#f5f3ff" },
];

/** Directions de dégradé proposées dans le créateur personnalisé. */
export const GRADIENT_ANGLES = [
  { label: "↘", value: 135 },
  { label: "→", value: 90 },
  { label: "↗", value: 45 },
  { label: "↑", value: 0 },
  { label: "↖", value: 315 },
  { label: "←", value: 270 },
];

export function buildGradient(from: string, to: string, angle: number): string {
  return `linear-gradient(${angle}deg, ${from} 0%, ${to} 100%)`;
}
