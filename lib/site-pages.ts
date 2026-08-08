// Gestion du contenu des pages statiques du site (stocké en localStorage)


export type PageBlockType = "heading" | "text" | "image" | "video" | "code" | "divider";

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
}

export interface SitePage {
  slug:         string;
  title:        string;
  description:  string;
  blocks:       PageBlock[];
  updatedAt?:   string;
}

export const PREDEFINED_PAGES: SitePage[] = [
  { slug: "homepage", title: "Page d'accueil",     description: "Blocs personnalisés insérés avant le pied de page", blocks: [] },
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
  } catch {}
}

export function newBlock(type: PageBlockType): PageBlock {
  const id = crypto.randomUUID().slice(0, 8);
  switch (type) {
    case "heading":  return { id, type, level: 2, text: "Nouveau titre" };
    case "text":     return { id, type, html: "<p>Écrivez votre contenu ici…</p>" };
    case "image":    return { id, type, src: "", alt: "", caption: "" };
    case "video":    return { id, type, url: "", videoTitle: "" };
    case "code":     return { id, type, code: "// votre code ici", language: "javascript" };
    case "divider":  return { id, type };
    default:         return { id, type };
  }
}

export const CODE_LANGUAGES = [
  "javascript", "typescript", "python", "html", "css",
  "json", "sql", "bash", "java", "php",
];
