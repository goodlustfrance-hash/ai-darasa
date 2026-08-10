import { generateCourseFromContent, type GenerationOptions } from "@/lib/ai-parsers/gemini";

// Edge Runtime : 30 s sur Hobby (vs 10 s en Node.js), 150 s sur Pro.
// Cette route gère uniquement les sources JSON (texte, URL, vidéo).
// Les uploads de fichiers (PDF/DOCX) restent sur /api/ai/generate-course (Node.js).
export const runtime = "edge";
export const maxDuration = 30;

function extractYoutubeId(url: string): string | null {
  const m = url.match(/(?:v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  return m?.[1] ?? null;
}

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
    .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"')
    .replace(/\s+/g, " ").trim();
}

async function fetchUrl(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; AIDarasaBot/1.0)" },
  });
  if (!res.ok) throw new Error(`Impossible de charger l'URL (${res.status})`);
  return stripHtml(await res.text());
}

async function ingest(kind: string, text?: string, url?: string): Promise<string> {
  if (kind === "text") return text ?? "";

  if (!url) throw new Error("URL manquante");

  if (kind === "video") {
    const isVideoFile = /\.(mp4|webm|mov|avi|mkv|m4v|ogv)(\?.*)?$/i.test(url);
    if (isVideoFile) return `Vidéo fournie : ${url}`;

    const isYoutube = url.includes("youtube.com") || url.includes("youtu.be");
    if (isYoutube) {
      const videoId = extractYoutubeId(url);
      if (!videoId) throw new Error("URL YouTube invalide");
      try {
        const res = await fetch(`https://www.youtube.com/watch?v=${videoId}`, {
          headers: { "User-Agent": "Mozilla/5.0" },
        });
        const html = await res.text();
        const title = html.match(/<title>([^<]*)<\/title>/)?.[1] ?? "";
        const desc =
          html.match(/"shortDescription":"((?:[^"\\]|\\.)*)"/)?.[1]
            ?.replace(/\\n/g, "\n").replace(/\\"/g, '"') ?? "";
        return `Vidéo YouTube : ${title}\n\n${desc}`;
      } catch {
        throw new Error("Impossible d'analyser la vidéo YouTube");
      }
    }
    try { return await fetchUrl(url); } catch { return `Vidéo fournie : ${url}`; }
  }

  // kind === "url"
  return fetchUrl(url);
}

export async function POST(req: Request) {
  try {
    const body = await req.json() as Record<string, unknown>;
    const kind = body.kind as string;

    if (!["text", "url", "video"].includes(kind)) {
      return Response.json({ error: "Type de source invalide" }, { status: 400 });
    }

    const sourceContent = await ingest(
      kind,
      typeof body.text === "string" ? body.text : undefined,
      typeof body.url  === "string" ? body.url  : undefined,
    );

    if (sourceContent.trim().length < 20) {
      return Response.json({ error: "Contenu source trop court ou illisible" }, { status: 400 });
    }

    const options: GenerationOptions = {};
    if (typeof body.api_key      === "string" && body.api_key)      options.apiKey       = body.api_key;
    if (typeof body.model        === "string" && body.model)         options.model        = body.model;
    if (typeof body.instructions === "string" && body.instructions)  options.instructions = body.instructions;
    if (Array.isArray(body.media))                                   options.media        = body.media as GenerationOptions["media"];

    const course = await generateCourseFromContent(sourceContent, options);
    const demo   = !options.apiKey && !process.env.GEMINI_API_KEY;

    return Response.json({ course, demo });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Erreur de génération";
    return Response.json({ error: message }, { status: 500 });
  }
}
