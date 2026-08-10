import type { AIGeneratedCourse } from "@/lib/types";

export const runtime = "edge";
export const maxDuration = 30;

// ── Prompt ────────────────────────────────────────────────────────────────────
const PROMPT = `Tu es un ingénieur pédagogique expert. À partir du contenu source fourni,
structure un cours e-learning COMPLET et professionnel EN FRANÇAIS.

Réponds UNIQUEMENT avec un objet JSON valide (sans backticks, sans markdown) :
{
  "title": "Titre accrocheur du cours",
  "description": "Description engageante en 2-3 phrases",
  "objectives": ["Objectif 1", "Objectif 2", "Objectif 3", "Objectif 4"],
  "cover_image_prompt": "English prompt for a beautiful cover illustration (modern, professional, vibrant)",
  "modules": [
    {
      "title": "Titre du module",
      "lessons": [
        {
          "title": "Titre de la leçon",
          "text_content": "Contenu COMPLET : 400 à 600 mots, introduction, points clés, exemples concrets, conclusion. Paragraphes séparés par \\n\\n.",
          "image_prompt": "English prompt for an educational illustration (clean infographic, modern flat design)",
          "image_caption": "Légende française (1 phrase)",
          "video_search": "requête YouTube précise pour une vidéo pédagogique",
          "exercise": "Exercice pratique concret avec étapes",
          "quiz": [
            {
              "question": "Question à choix multiples",
              "options": ["Option A", "Option B", "Option C", "Option D"],
              "correct_index": 0,
              "explanation": "Explication de la bonne réponse"
            }
          ]
        }
      ]
    }
  ]
}

Règles :
- 3 à 5 modules, 2 à 3 leçons par module.
- text_content : 400 à 600 mots par leçon avec exemples concrets.
- Chaque leçon doit avoir image_prompt, image_caption, video_search et exercise.
- 1 à 2 questions de quiz par leçon avec 4 options et explication.
- image_prompt et cover_image_prompt EN ANGLAIS ; tout le reste en FRANÇAIS.
- Reste fidèle au contenu source.`;

// ── Ingest ────────────────────────────────────────────────────────────────────
function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
    .replace(/\s+/g, " ").trim();
}

async function ingest(kind: string, text?: string, url?: string): Promise<string> {
  if (kind === "text") return text ?? "";
  if (!url) throw new Error("URL manquante");
  if (kind === "video") {
    if (/\.(mp4|webm|mov|avi|mkv|m4v|ogv)(\?.*)?$/i.test(url)) return `Vidéo : ${url}`;
    if (url.includes("youtube.com") || url.includes("youtu.be")) {
      const id = url.match(/(?:v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/)?.[1];
      if (id) {
        try {
          const r = await fetch(`https://www.youtube.com/watch?v=${id}`, { headers: { "User-Agent": "Mozilla/5.0" } });
          const h = await r.text();
          const title = h.match(/<title>([^<]*)<\/title>/)?.[1] ?? "";
          const desc = h.match(/"shortDescription":"((?:[^"\\]|\\.)*)"/)?.[1]?.replace(/\\n/g, "\n") ?? "";
          return `Vidéo YouTube : ${title}\n\n${desc}`;
        } catch { /* fall through */ }
      }
    }
    try {
      const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
      return stripHtml(await r.text());
    } catch { return `Vidéo : ${url}`; }
  }
  const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; AIDarasaBot/1.0)" } });
  if (!r.ok) throw new Error(`Impossible de charger l'URL (${r.status})`);
  return stripHtml(await r.text());
}

// ── Prompt builder ────────────────────────────────────────────────────────────
function buildPrompt(source: string, instructions?: string, media?: Array<{id: string; kind: string; label: string}>): string {
  const parts: string[] = [PROMPT];
  if (instructions?.trim()) {
    parts.push(`\n\n--- CONSIGNES DU FORMATEUR ---\n${instructions.trim()}`);
  }
  if (media?.length) {
    const list = media.map(m => `- id "${m.id}" (${m.kind === "image" ? "IMAGE" : "VIDÉO"}) : ${m.label}`).join("\n");
    parts.push(`\n\n--- MÉDIAS FOURNIS ---\n${list}\n\nPour chaque leçon ajoute "media_ids": ["id",...] avec les médias les plus pertinents. Chaque média doit apparaître dans au moins une leçon.`);
  }
  parts.push(`\n\n--- CONTENU SOURCE ---\n\n${source.slice(0, 40_000)}`);
  return parts.join("");
}

// ── Gemini via fetch natif (100 % Edge-compatible) ───────────────────────────
async function geminiGenerate(apiKey: string, prompt: string): Promise<AIGeneratedCourse> {
  const models = ["gemini-flash-latest", "gemini-2.0-flash", "gemini-2.5-flash"];
  let lastErr = "";

  for (const model of models) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.5, responseMimeType: "application/json", maxOutputTokens: 16384 },
          }),
        }
      );

      const data = await res.json() as Record<string, unknown>;

      if (!res.ok) {
        const msg = (data as {error?: {message?: string}}).error?.message ?? `HTTP ${res.status}`;
        if (/quota|429|404|503|not.?found|unavailable|deprecated/i.test(msg)) { lastErr = msg; continue; }
        throw new Error(msg);
      }

      const candidates = data.candidates as Array<{content?: {parts?: Array<{text?: string}>}}>;
      const text = candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      if (!text) throw new Error("Réponse vide de Gemini");

      const cleaned = text.replace(/^```json?\s*/i, "").replace(/```\s*$/, "").trim();
      try {
        return JSON.parse(cleaned) as AIGeneratedCourse;
      } catch {
        throw new Error(`Gemini n'a pas retourné un JSON valide. Réessayez. (Aperçu : ${cleaned.slice(0, 100)})`);
      }
    } catch (e) {
      lastErr = e instanceof Error ? e.message : String(e);
      if (!/quota|429|404|503|not.?found|unavailable|deprecated/i.test(lastErr)) throw e;
    }
  }
  throw new Error(`Aucun modèle Gemini disponible (${lastErr.slice(0, 150)})`);
}

// ── Handler SSE ───────────────────────────────────────────────────────────────
export async function POST(req: Request) {
  // Parsing AVANT la création du stream (obligatoire en Edge)
  let body: Record<string, unknown>;
  try {
    body = await req.json() as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Corps de requête invalide" }, { status: 400 });
  }

  const kind = String(body.kind ?? "");
  if (!["text", "url", "video"].includes(kind)) {
    return Response.json({ error: "Type de source invalide" }, { status: 400 });
  }

  const encoder = new TextEncoder();
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const writer = writable.getWriter();

  const send = (data: object): Promise<void> => {
    try {
      return writer.write(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
    } catch {
      return Promise.resolve();
    }
  };

  // Travail asynchrone — démarre APRÈS le return de la réponse SSE
  (async () => {
    let ticker: ReturnType<typeof setInterval> | null = null;
    try {
      // Premier octet envoyé immédiatement (<100 ms) → pas de timeout CDN
      await send({ status: "starting" });

      // Heartbeat toutes les 3 s pour garder la connexion CDN en vie
      ticker = setInterval(() => { send({ status: "generating" }).catch(() => {}); }, 3000);

      // Ingest
      const sourceContent = await ingest(
        kind,
        typeof body.text === "string" ? body.text : undefined,
        typeof body.url  === "string" ? body.url  : undefined,
      );

      if (sourceContent.trim().length < 20) {
        await send({ done: true, error: "Contenu source trop court ou illisible" });
        return;
      }

      const apiKey = (typeof body.api_key === "string" && body.api_key ? body.api_key : null)
                  ?? process.env.GEMINI_API_KEY
                  ?? null;

      if (!apiKey) {
        // Mode démo inline (aucun import Node.js)
        const demoCourse: AIGeneratedCourse = {
          title: "Cours de démonstration — configurez GEMINI_API_KEY",
          description: "Ajoutez une clé API Gemini pour générer un vrai cours. Clé gratuite sur aistudio.google.com.",
          objectives: ["Comprendre les concepts clés", "Appliquer via des exercices", "Valider avec des quiz"],
          modules: [{
            title: "Module 1 — Introduction",
            lessons: [{
              title: "Découverte du sujet",
              text_content: "Ceci est une leçon de démonstration. Configurez GEMINI_API_KEY pour générer un vrai cours structuré.",
              image_prompt: "modern flat design infographic about online learning, vibrant colors",
              image_caption: "Illustration de démonstration.",
              video_search: "créer un cours en ligne tutoriel",
              exercise: "Ajoutez une clé API Gemini et relancez la génération.",
              quiz: [{ question: "Où obtenir une clé API Gemini ?", options: ["aistudio.google.com", "openai.com", "supabase.com", "vercel.com"], correct_index: 0, explanation: "Google AI Studio fournit des clés gratuites." }],
            }],
          }],
        };
        await send({ done: true, course: demoCourse, demo: true });
        return;
      }

      const instructions = typeof body.instructions === "string" ? body.instructions : undefined;
      const media = Array.isArray(body.media)
        ? body.media as Array<{id: string; kind: string; label: string}>
        : undefined;

      const prompt = buildPrompt(sourceContent, instructions, media);
      const course = await geminiGenerate(apiKey, prompt);
      await send({ done: true, course, demo: false });
    } catch (e) {
      const error = e instanceof Error ? e.message : "Erreur de génération";
      await send({ done: true, error }).catch(() => {});
    } finally {
      if (ticker) clearInterval(ticker);
      await writer.close().catch(() => {});
    }
  })();

  return new Response(readable, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
