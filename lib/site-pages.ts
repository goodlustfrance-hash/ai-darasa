// Gestion du contenu des pages statiques du site (stocké en localStorage)

export type PageBlockType = "heading" | "text" | "image" | "video" | "code" | "divider" | "banner" | "faq" | "section-header" | "iframe";

export interface FaqItem {
  id:       string;
  question: string;
  answer:   string;
}

export interface PageBlock {
  id:           string;
  type:         PageBlockType;
  // heading
  level?:       1 | 2 | 3;
  text?:        string;
  // text (rich HTML)
  html?:        string;
  // image
  src?:         string;
  alt?:         string;
  caption?:     string;
  align?:       "left" | "center" | "right";
  imageWidth?:  string;
  // video — URL YouTube / Vimeo / directe
  url?:         string;
  videoTitle?:  string;
  // code
  code?:        string;
  language?:    string;
  // banner — bloc encadré coloré
  bannerHtml?:   string;
  bannerBg?:     string;
  bannerAccent?: string;
  bannerAlign?:  "left" | "center" | "right";
  // section-header — bandeau pleine largeur
  sectionTitle?:     string;
  sectionSubtitle?:  string;
  sectionBg?:        string;
  sectionTextColor?: string;
  sectionSubColor?:  string;
  sectionAlign?:     "left" | "center" | "right";
  sectionFont?:      string;
  sectionPadding?:   "sm" | "md" | "lg";
  // faq — accordéon de questions/réponses
  faqItems?:         FaqItem[];
  faqAccentColor?:   string;
  faqBgColor?:       string;
  faqQuestionColor?: string;
  faqAnswerColor?:   string;
  faqQuestionFont?:  string;
  // iframe — page externe intégrée
  iframeUrl?:       string;
  iframeHeight?:    number;
  iframeTitle?:     string;
  iframeFullWidth?: boolean;
  iframeWidth?:     number;   // % (10–100)
  // ── Styles communs à TOUS les blocs ─────────────────────────────────────────
  blockFont?:       string;
  blockFontSize?:   number;          // px
  blockBgType?:     "none" | "color" | "gradient";
  blockBg?:         string;          // couleur unie
  blockBgFrom?:     string;          // couleur début dégradé
  blockBgTo?:       string;          // couleur fin dégradé
  blockBgAngle?:    number;          // angle (0-360 degrés)
  blockPaddingY?:   "none" | "sm" | "md" | "lg";
  blockPaddingX?:   "none" | "sm" | "md" | "lg";
  // divider — séparateur personnalisable
  dividerColor?:     string;
  dividerThickness?: number;  // px (1–10)
  dividerWidth?:     number;  // % (10–100)
  // section-header — tailles de texte
  sectionTitleSize?: number;  // px
  sectionSubSize?:   number;  // px
  // image — disposition côte à côte
  imageSrc2?:    string;
  imageAlt2?:    string;
  imageLayout?:  "single" | "side-by-side";
}

export interface SitePage {
  slug:         string;
  title:        string;
  description:  string;
  blocks:       PageBlock[];
  updatedAt?:   string;
}

export const PREDEFINED_PAGES: SitePage[] = [
  // ── Zones de la page d'accueil ──────────────────────────────────────────
  { slug: "homepage-before-hero",   title: "Accueil — Avant le héro",       description: "Blocs affichés entre la barre de navigation et la section héros", blocks: [] },
  { slug: "homepage-top",           title: "Accueil — Après héro",          description: "Blocs affichés juste après la section héro",                blocks: [] },
  { slug: "homepage-after-courses", title: "Accueil — Après formations",    description: "Blocs affichés après la section Formations populaires",     blocks: [] },
  { slug: "homepage-after-builder", title: "Accueil — Après fonctionnalités", description: "Blocs affichés après la section Fonctionnalités IA builder", blocks: [] },
  { slug: "homepage",               title: "Accueil — Bas de page",         description: "Blocs affichés en bas, juste avant le pied de page",       blocks: [] },
  // ── Pages statiques ─────────────────────────────────────────────────────
  { slug: "about",    title: "À propos",           description: "Présentation de la plateforme AI Darasa",    blocks: [] },
  { slug: "faq",      title: "FAQ",                description: "Questions fréquemment posées",               blocks: [] },
  { slug: "terms",    title: "Conditions d'utilisation", description: "CGU de la plateforme",                blocks: [] },
  { slug: "privacy",  title: "Confidentialité",    description: "Politique de confidentialité & cookies",     blocks: [] },
];

const KEY = (slug: string) => `ai-darasa-page-${slug}`;

export function loadPage(slug: string): SitePage {
  if (typeof window === "undefined") {
    return PREDEFINED_PAGES.find(p => p.slug === slug) ?? { slug, title: slug, description: "", blocks: [] };
  }
  try {
    const raw = localStorage.getItem(KEY(slug));
    if (!raw) return PREDEFINED_PAGES.find(p => p.slug === slug) ?? { slug, title: slug, description: "", blocks: [] };
    return JSON.parse(raw) as SitePage;
  } catch {
    return PREDEFINED_PAGES.find(p => p.slug === slug) ?? { slug, title: slug, description: "", blocks: [] };
  }
}

export function savePage(page: SitePage): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(KEY(page.slug), JSON.stringify({ ...page, updatedAt: new Date().toISOString() }));
    window.dispatchEvent(new CustomEvent("site-page-saved", { detail: page.slug }));
  } catch {}
}

export function newBlock(type: PageBlockType): PageBlock {
  const id = crypto.randomUUID().slice(0, 8);
  switch (type) {
    case "heading":  return { id, type, level: 2, html: "Nouveau titre" };
    case "text":     return { id, type, html: "<p>Écrivez votre contenu ici…</p>" };
    case "image":    return { id, type, src: "", alt: "", caption: "" };
    case "video":    return { id, type, url: "", videoTitle: "" };
    case "code":     return { id, type, code: "// votre code ici", language: "javascript" };
    case "divider":  return { id, type };
    case "banner":         return { id, type, bannerHtml: "<p>Votre texte ici…</p>", bannerBg: "#fff7ed", bannerAccent: "#f97316", bannerAlign: "left" };
    case "section-header": return { id, type, sectionTitle: "Titre de section", sectionSubtitle: "Sous-titre ou description", sectionBg: "#0f1f3d", sectionTextColor: "#ffffff", sectionSubColor: "#93c5fd", sectionAlign: "center", sectionFont: "inherit", sectionPadding: "md" };
    case "faq":      return { id, type, faqItems: [{ id: crypto.randomUUID().slice(0, 8), question: "Votre question ?", answer: "Votre réponse…" }], faqAccentColor: "#f97316", faqBgColor: "#f8fafc", faqQuestionColor: "#0f1f3d", faqAnswerColor: "#374151", faqQuestionFont: "inherit" };
    case "iframe":   return { id, type, iframeUrl: "", iframeHeight: 480, iframeTitle: "Contenu intégré" };
    default:         return { id, type };
  }
}

export const CODE_LANGUAGES = [
  "javascript", "typescript", "python", "html", "css",
  "json", "sql", "bash", "java", "php",
];
