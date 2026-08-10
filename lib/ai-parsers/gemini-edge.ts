// ============================================================
// Helpers Gemini bâtis sur `fetch` uniquement : aucune dépendance
// Node.js, donc utilisables depuis n'importe quel runtime.
// La résolution de la clé API vit à part (`resolve-gemini-key.ts`)
// car elle a besoin de la base et de node:crypto.
//
// Pourquoi ce fichier existe : un cours complet en UN SEUL appel
// Gemini prend ~50 s (mesuré), ce qui dépasse toutes les limites
// Vercel. La génération est donc découpée en petits appels
// (squelette, puis une leçon à la fois) qui tiennent chacun
// largement sous les 30 s.
// ============================================================

/** Modèles essayés dans l'ordre. `gemini-2.5-flash` est retiré aux nouveaux comptes. */
const FALLBACK_MODELS = ["gemini-flash-latest", "gemini-2.0-flash", "gemini-flash-lite-latest"];

const RETRYABLE = /quota|rate limit|429|503|unavailable|overloaded|high demand/i;
const MODEL_GONE = /404|not found|no longer available|deprecated/i;

/** Clé refusée par Google : la source suivante mérite d'être essayée. */
export class InvalidKeyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidKeyError";
  }
}

/**
 * Appelle Gemini en JSON strict, avec repli de modèle et retry
 * exponentiel sur 429 (le quota gratuit est d'environ 15 req/min).
 */
export async function callGeminiJson<T>(
  apiKey: string,
  prompt: string,
  maxOutputTokens: number,
  preferredModel?: string
): Promise<T> {
  const models = [...(preferredModel ? [preferredModel] : []), ...FALLBACK_MODELS];
  let lastErr = "Erreur inconnue";

  // Budget de sortie, doublé si la réponse est tronquée. Les modèles Gemini
  // récents consomment aussi des tokens de « réflexion » invisibles, ce qui
  // rend le besoin réel difficile à prévoir.
  let budget = maxOutputTokens;

  for (const model of models) {
    // 4 tentatives : couvre les 429 transitoires du tier gratuit et laisse
    // la place au doublement du budget (8192 → 16384 → 32768)
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                temperature: 0.5,
                responseMimeType: "application/json",
                maxOutputTokens: budget,
              },
            }),
          }
        );

        const data = (await res.json()) as {
          error?: { message?: string };
          candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
        };

        if (!res.ok) {
          const msg = data.error?.message ?? `HTTP ${res.status}`;
          if (/api key|API_KEY_INVALID|UNAUTHENTICATED|permission denied|401|403/i.test(msg)) {
            throw new InvalidKeyError(msg);
          }
          lastErr = msg;
          if (MODEL_GONE.test(msg)) break;          // modèle mort → modèle suivant
          if (RETRYABLE.test(msg)) {                 // quota → on patiente puis on retente
            await sleep(1500 * (attempt + 1));
            continue;
          }
          throw new Error(msg);
        }

        const candidate = data.candidates?.[0];
        const text = candidate?.content?.parts?.[0]?.text ?? "";

        // Sortie tronquée : on relance avec un budget doublé plutôt que
        // de renvoyer l'utilisateur vers un « réessayez » qui échouerait
        // exactement pareil. Une réponse vide vient de la même cause quand
        // les tokens de réflexion ont tout consommé.
        if (candidate?.finishReason === "MAX_TOKENS" || (!text && candidate?.finishReason)) {
          lastErr = `Réponse tronquée (budget ${budget} tokens)`;
          if (budget < 32_768) {
            budget = Math.min(budget * 2, 32_768);
            continue;
          }
          throw new Error(
            "Gemini tronque sa réponse même au budget maximal — réduisez la taille du contenu source ou demandez moins de modules dans vos consignes."
          );
        }

        if (!text) {
          lastErr = "Réponse vide de Gemini";
          await sleep(1000);
          continue;
        }

        const cleaned = text.replace(/^```json?\s*/i, "").replace(/```\s*$/, "").trim();
        try {
          return JSON.parse(cleaned) as T;
        } catch {
          throw new Error(`Gemini n'a pas retourné un JSON valide. (Aperçu : ${cleaned.slice(0, 100)})`);
        }
      } catch (e) {
        // Clé refusée : inutile de retenter, l'appelant essaiera une autre source
        if (e instanceof InvalidKeyError) throw e;
        const msg = e instanceof Error ? e.message : String(e);
        lastErr = msg;
        // Erreur définitive (JSON cassé…) → on remonte tout de suite
        if (!RETRYABLE.test(msg) && !MODEL_GONE.test(msg)) throw e;
        if (MODEL_GONE.test(msg)) break;
        await sleep(1500 * (attempt + 1));
      }
    }
  }

  if (/quota|429/i.test(lastErr)) {
    throw new Error("Quota Gemini gratuit dépassé — patientez une minute puis réessayez.");
  }
  throw new Error(`Aucun modèle Gemini disponible (${lastErr.slice(0, 150)})`);
}

/**
 * Essaie chaque clé disponible dans l'ordre : une clé périmée en base ne
 * doit pas bloquer la génération si une autre source en a une valide.
 * L'erreur finale nomme les sources tentées pour rester diagnosticable.
 */
export async function callGeminiJsonWithKeys<T>(
  candidates: { source: string; key: string }[],
  prompt: string,
  maxOutputTokens: number,
  preferredModel?: string
): Promise<T> {
  const rejected: string[] = [];

  for (const candidate of candidates) {
    try {
      return await callGeminiJson<T>(candidate.key, prompt, maxOutputTokens, preferredModel);
    } catch (e) {
      if (e instanceof InvalidKeyError) {
        rejected.push(candidate.source);
        continue; // source suivante
      }
      throw e; // quota, JSON invalide… : rien à voir avec la clé
    }
  }

  throw new Error(
    `Clé API Gemini refusée par Google (source${rejected.length > 1 ? "s" : ""} essayée${
      rejected.length > 1 ? "s" : ""
    } : ${rejected.join(", ")}). Créez une clé sur aistudio.google.com/apikey puis enregistrez-la dans Clés API.`
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

// ── Ingestion de source, sans API Node.js ────────────────────────────────────

export function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export async function ingestEdge(kind: string, text?: string, url?: string): Promise<string> {
  if (kind === "text") return text ?? "";
  if (!url) throw new Error("URL manquante");

  if (kind === "video") {
    // Fichier vidéo brut : ne jamais télécharger le binaire
    if (/\.(mp4|webm|mov|avi|mkv|m4v|ogv)(\?.*)?$/i.test(url)) return `Vidéo fournie : ${url}`;

    if (url.includes("youtube.com") || url.includes("youtu.be")) {
      const id = url.match(/(?:v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/)?.[1];
      if (id) {
        try {
          const r = await fetch(`https://www.youtube.com/watch?v=${id}`, {
            headers: { "User-Agent": "Mozilla/5.0" },
          });
          const h = await r.text();
          const title = h.match(/<title>([^<]*)<\/title>/)?.[1] ?? "";
          const desc = h.match(/"shortDescription":"((?:[^"\\]|\\.)*)"/)?.[1]?.replace(/\\n/g, "\n") ?? "";
          if (title || desc) return `Vidéo YouTube : ${title}\n\n${desc}`;
        } catch {
          /* on retombe sur le fetch générique */
        }
      }
    }
    try {
      const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
      return stripHtml(await r.text());
    } catch {
      return `Vidéo fournie : ${url}`;
    }
  }

  const r = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; AIDarasaBot/1.0)" },
  });
  if (!r.ok) throw new Error(`Impossible de charger l'URL (${r.status})`);
  return stripHtml(await r.text());
}
