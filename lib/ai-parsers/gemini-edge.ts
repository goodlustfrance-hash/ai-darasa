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

import { lireJsonDeModele } from "@/lib/ai/json-tolerant";

/**
 * Modèles essayés dans l'ordre.
 *
 * Les alias « -latest » sont préférés aux versions figées : Google retire
 * régulièrement les anciennes aux nouveaux comptes. `gemini-2.0-flash` et
 * `gemini-2.5-flash` ont ainsi disparu — vérifié sur la clé réelle, ils
 * répondent 404 « no longer available to new users ». Un modèle mort dans
 * cette liste coûte un appel pour rien à chaque génération.
 *
 * Le repli sert aussi contre le quota : sur l'offre gratuite, il se compte
 * PAR MODÈLE. Passer au suivant, c'est repartir sur un compteur neuf.
 */
const FALLBACK_MODELS = [
  "gemini-flash-latest",
  "gemini-flash-lite-latest",
  "gemini-pro-latest",
];

const RETRYABLE = /quota|rate limit|429|503|unavailable|overloaded|high demand/i;
const MODEL_GONE = /404|not found|no longer available|deprecated/i;

/** En dessous, la réflexion du modèle ne laisse pas de place à la réponse. */
const PLAFOND_MINIMAL = 8_192;

/** Temps laissé à UN essai. Un plan ou une leçon qui n'est pas là en 70 s ne viendra pas. */
const DELAI_PAR_ESSAI = 70_000;

/** Modèles qui ont refusé le réglage de réflexion — retenus le temps du processus. */
const SANS_NIVEAU_DE_REFLEXION = new Set<string>();

export interface OptionsGemini {
  /** Instant après lequel la réponse ne sert plus à rien. */
  echeance?: number;
  /** Fonction d'appel réseau — remplaçable pour éprouver la logique sans clé. */
  appel?: typeof fetch;
}

/** Gemini n'a pas répondu dans le temps imparti. */
export class DelaiGeminiError extends Error {
  constructor(modele: string, dernier: string) {
    super(
      `Gemini (${modele}) n'a pas répondu à temps.${
        dernier && dernier !== "Erreur inconnue" ? ` Dernier motif : ${dernier.slice(0, 140)}` : ""
      }`
    );
    this.name = "DelaiGeminiError";
  }
}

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
  preferredModel?: string,
  options: OptionsGemini = {}
): Promise<T> {
  const models = [...(preferredModel ? [preferredModel] : []), ...FALLBACK_MODELS];
  let lastErr = "Erreur inconnue";
  const appel = options.appel ?? fetch;
  const reste = () => (options.echeance ? options.echeance - Date.now() : Infinity);

  // ── Le plafond de réponse compte AUSSI la réflexion ───────────────────
  //
  // Les modèles Gemini récents réfléchissent avant d'écrire, et Google le
  // dit : ces jetons de réflexion sont prélevés sur `maxOutputTokens`. Le
  // plan du cours était plafonné à 4 096 jetons : la réflexion en mangeait
  // l'essentiel, la réponse revenait coupée (MAX_TOKENS), et la boucle
  // ci-dessous relançait avec un plafond doublé — 8 192, puis 16 384 —
  // chaque essai coûtant vingt à quarante secondes. Trois essais pour un
  // plan : la requête dépassait le délai du serveur et l'écran affichait
  // « le fournisseur a mis trop de temps à répondre ».
  //
  // Deux corrections, celles que recommande la documentation : demander une
  // réflexion COURTE plutôt que serrer le plafond, et partir d'un plafond
  // qui laisse de la place aux deux.
  let budget = Math.max(maxOutputTokens, PLAFOND_MINIMAL);

  for (const model of models) {
    // 4 tentatives : couvre les 429 transitoires du tier gratuit et laisse
    // la place au doublement du budget
    for (let attempt = 0; attempt < 4; attempt++) {
      // Plus assez de temps pour qu'un appel aboutisse : on le dit, au lieu
      // de lancer un essai que plus personne n'attendra.
      if (reste() < 6_000) {
        throw new DelaiGeminiError(model, lastErr);
      }
      try {
        const reflexion = !SANS_NIVEAU_DE_REFLEXION.has(model);
        const controle = new AbortController();
        const minuteur = setTimeout(
          () => controle.abort(),
          Math.max(5_000, Math.min(DELAI_PAR_ESSAI, reste() - 2_000))
        );
        let res: Response;
        try {
          res = await appel(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              signal: controle.signal,
              body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: {
                  temperature: 0.5,
                  responseMimeType: "application/json",
                  maxOutputTokens: budget,
                  ...(reflexion ? { thinkingConfig: { thinkingLevel: "LOW" } } : {}),
                },
              }),
            }
          );
        } catch (e) {
          if (controle.signal.aborted) throw new DelaiGeminiError(model, lastErr);
          throw e;
        } finally {
          clearTimeout(minuteur);
        }

        const data = (await res.json()) as {
          error?: { message?: string; status?: string };
          candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
        };

        if (!res.ok) {
          const msg = data.error?.message ?? `HTTP ${res.status}`;
          const statut = data.error?.status ?? "";

          // `thinkingLevel` n'existe que depuis Gemini 3 : un modèle plus
          // ancien refuse la requête entière à cause de ce seul champ. On le
          // retient pour ce modèle et on repart aussitôt sans lui — un refus
          // de forme ne doit pas coûter un essai.
          if (reflexion && res.status === 400 && /thinking/i.test(msg)) {
            SANS_NIVEAU_DE_REFLEXION.add(model);
            attempt -= 1;
            continue;
          }

          // La nature de l'erreur se lit dans le CODE HTTP et le champ
          // `status`, jamais dans le texte du message.
          //
          // Elle s'y lisait auparavant, avec « 401 » et « 403 » cherchés en
          // sous-chaîne. Or Google termine ses réponses de quota par
          // « Please retry in 406.867884ms. » : que ce délai commence par 401
          // ou 403 — un cas sur cent environ — et un dépassement de quota
          // était annoncé comme une clé refusée. D'où un message demandant de
          // vérifier une clé parfaitement valide, de façon intermittente.
          // Une clé franchement invalide, elle, revient en 400
          // INVALID_ARGUMENT avec un motif explicite — et non par un numéro
          // trouvé au hasard dans la phrase.
          const cleRefusee =
            res.status === 401 ||
            res.status === 403 ||
            statut === "UNAUTHENTICATED" ||
            statut === "PERMISSION_DENIED" ||
            /API_KEY_INVALID|api key not valid|invalid api key|api key expired/i.test(msg);
          if (cleRefusee) {
            throw new InvalidKeyError(msg);
          }

          lastErr = msg;
          if (res.status === 404 || statut === "NOT_FOUND") break;  // modèle mort → suivant
          if (res.status === 429 || res.status === 503 || statut === "RESOURCE_EXHAUSTED" ||
              statut === "UNAVAILABLE") {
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

        // Lecture tolérante : Gemini respecte le format demandé, mais un
        // préambule ou une virgule de trop suffisaient à jeter une leçon
        // entièrement rédigée. Le même lecteur sert à tous les fournisseurs.
        const lu = lireJsonDeModele<T>(text);
        if (lu.ok) return lu.valeur;
        if (lu.motif === "coupee") {
          lastErr = `Réponse tronquée (budget ${budget} tokens)`;
          if (budget < 32_768) {
            budget = Math.min(budget * 2, 32_768);
            continue;
          }
        }
        throw new Error(`Gemini n'a pas retourné un JSON valide. (Aperçu : ${lu.extrait.slice(0, 100)})`);
      } catch (e) {
        // Clé refusée : inutile de retenter, l'appelant essaiera une autre source
        if (e instanceof InvalidKeyError) throw e;
        // Temps écoulé : rien de ce qui suit ne peut encore aboutir.
        if (e instanceof DelaiGeminiError) throw e;
        const msg = e instanceof Error ? e.message : String(e);
        lastErr = msg;
        // Erreur définitive (JSON cassé…) → on remonte tout de suite
        if (!RETRYABLE.test(msg) && !MODEL_GONE.test(msg)) throw e;
        if (MODEL_GONE.test(msg)) break;
        await sleep(1500 * (attempt + 1));
      }
    }
  }

  if (/quota|429|RESOURCE_EXHAUSTED/i.test(lastErr)) {
    // Le quota gratuit se compte aussi À LA JOURNÉE, et pas seulement à la
    // minute : « patientez une minute » envoyait réessayer en boucle une
    // opération qui ne repassera qu'au lendemain. Le message distingue les
    // deux, et nomme les deux issues réelles.
    const parJour = /per ?day|PerDay|free_tier_requests/i.test(lastErr);
    throw new Error(
      parJour
        ? "Quota Gemini gratuit épuisé pour aujourd'hui (limite journalière atteinte, tous modèles de repli compris). Activez la facturation sur votre projet Google, ou enregistrez la clé d'un autre fournisseur dans Clés API — elle prendra le relais automatiquement."
        : "Quota Gemini momentanément dépassé — patientez une minute puis réessayez."
    );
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
  preferredModel?: string,
  options: OptionsGemini = {}
): Promise<T> {
  const rejected: string[] = [];

  for (const candidate of candidates) {
    try {
      return await callGeminiJson<T>(candidate.key, prompt, maxOutputTokens, preferredModel, options);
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
