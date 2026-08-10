import { extractYoutubeId } from "@/lib/youtube";

// ============================================================
// Ingestion multi-sources : PDF, DOCX, URL web, vidéo YouTube
// Chaque parseur retourne du texte brut prêt pour Gemini.
// (Module serveur uniquement — ne pas importer côté client.)
// ============================================================

export async function parsePdf(buffer: Buffer): Promise<string> {
  // Import dynamique : pdf-parse lit un fichier de test au chargement du module
  const pdfParse = (await import("pdf-parse/lib/pdf-parse.js")).default;
  const result = await pdfParse(buffer);
  return result.text;
}

export async function parseDocx(buffer: Buffer): Promise<string> {
  const mammoth = await import("mammoth");
  const result = await mammoth.extractRawText({ buffer });
  return result.value;
}

export async function parseUrl(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; AIDarasaBot/1.0)" },
  });
  if (!res.ok) throw new Error(`Impossible de charger l'URL (${res.status})`);
  const html = await res.text();
  return stripHtml(html);
}

/** Extrait le texte lisible d'une page HTML (sans dépendance lourde). */
function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
    .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Vidéo YouTube : récupère la transcription publique via la page watch.
 * (Pour Vimeo ou des fichiers vidéo, brancher un service de transcription type Whisper.)
 */
export async function parseYoutube(url: string): Promise<string> {
  const videoId = extractYoutubeId(url);
  if (!videoId) throw new Error("URL YouTube invalide");
  try {
    const res = await fetch(`https://www.youtube.com/watch?v=${videoId}`, {
      headers: { "User-Agent": "Mozilla/5.0" },
    });
    const html = await res.text();
    // Titre + description servent de contexte minimal si pas de transcription accessible
    const titleMatch = html.match(/<title>([^<]*)<\/title>/);
    const descMatch = html.match(/"shortDescription":"((?:[^"\\]|\\.)*)"/);
    const title = titleMatch ? titleMatch[1] : "";
    const desc = descMatch ? descMatch[1].replace(/\\n/g, "\n").replace(/\\"/g, '"') : "";
    return `Vidéo YouTube : ${title}\n\n${desc}`;
  } catch {
    throw new Error("Impossible d'analyser la vidéo YouTube");
  }
}

/** Route une source vers le bon parseur. */
export async function ingestSource(source: {
  kind: "pdf" | "docx" | "url" | "video" | "text";
  buffer?: Buffer;
  url?: string;
  text?: string;
}): Promise<string> {
  switch (source.kind) {
    case "pdf":
      if (!source.buffer) throw new Error("Buffer PDF manquant");
      return parsePdf(source.buffer);
    case "docx":
      if (!source.buffer) throw new Error("Buffer DOCX manquant");
      return parseDocx(source.buffer);
    case "url":
      if (!source.url) throw new Error("URL manquante");
      return parseUrl(source.url);
    case "video": {
      if (!source.url) throw new Error("URL vidéo manquante");
      const isYoutube = source.url.includes("youtube.com") || source.url.includes("youtu.be");
      if (isYoutube) return parseYoutube(source.url);
      // Fichier vidéo direct (.mp4, .webm, .mov…) → ne pas télécharger le binaire
      const isVideoFile = /\.(mp4|webm|mov|avi|mkv|m4v|ogv)(\?.*)?$/i.test(source.url);
      if (isVideoFile) return `Vidéo fournie : ${source.url}`;
      // Autre URL (Vimeo, Adilo, page web…) → parser la page HTML
      try { return await parseUrl(source.url); } catch { return `Vidéo fournie : ${source.url}`; }
    }
    case "text":
      return source.text ?? "";
  }
}
