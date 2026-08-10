import "server-only";
import { callGeminiJsonWithKeys } from "./gemini-edge";
import { geminiKeyCandidates } from "./resolve-gemini-key";
import {
  DEFAULT_MODELS,
  PROVIDER_LABELS,
  generateText,
  parseJsonResponse,
  resolveAllKeys,
  type ResolvedKey,
} from "@/lib/ai/providers";

// ============================================================
// Point d'entrée unique de la génération de cours.
//
// Jusqu'ici seul Gemini était réellement appelé : les clés Anthropic,
// OpenAI, Groq, Mistral et DeepSeek étaient enregistrées et chiffrées en
// base, mais le moteur multi-fournisseurs de lib/ai/providers.ts n'était
// invoqué nulle part. Ce module fait le pont.
//
// Gemini reste essayé en premier : c'est le seul fournisseur dont les
// latences ont été mesurées sur ce projet (squelette ~9 s, leçon ~15 s,
// budget de tokens doublé automatiquement) et son offre gratuite suffit.
// Les autres prennent le relais quand aucune clé Gemini ne fonctionne.
// ============================================================

const SYSTEM_JSON =
  "Tu es un ingénieur pédagogique expert. Tu réponds UNIQUEMENT avec un objet JSON valide, sans commentaire, sans backticks et sans texte autour.";

/** Erreurs qui justifient d'essayer le fournisseur suivant plutôt qu'échouer. */
const RECUPERABLE =
  /quota|rate.?limit|429|401|403|invalid.*key|api.?key|unauthenticated|permission denied|503|unavailable|overloaded|insufficient|credit|billing/i;

export interface GenerateJsonParams {
  /** Clé transmise par le navigateur (BYOK), prioritaire si présente */
  clientKey?: unknown;
  /** Organisation, pour retrouver ses clés propres avant celles de la plateforme */
  orgId?: unknown;
  /** Modèle Gemini demandé par le client */
  model?: string;
  prompt: string;
  maxTokens: number;
}

/**
 * Génère un objet JSON en essayant les fournisseurs disponibles à tour de
 * rôle. Lève une erreur nommant ce qui a été tenté si aucun n'aboutit.
 */
export async function generateCourseJson<T>(params: GenerateJsonParams): Promise<T> {
  const orgId = typeof params.orgId === "string" && params.orgId ? params.orgId : null;
  const tentatives: string[] = [];

  // ── 1. Gemini, avec sa logique éprouvée (repli de modèle, budget doublé)
  const cles = await geminiKeyCandidates(params.clientKey, orgId);
  if (cles.length) {
    try {
      return await callGeminiJsonWithKeys<T>(cles, params.prompt, params.maxTokens, params.model);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      tentatives.push(`Gemini (${message.slice(0, 90)})`);
      // Une réponse illisible ou tronquée ne vient pas de la clé : changer de
      // fournisseur n'y changerait rien et coûterait une requête payante.
      if (!RECUPERABLE.test(message)) throw e;
    }
  }

  // ── 2. Les autres fournisseurs configurés
  const autres = (await resolveAllKeys(orgId)).filter((k) => k.provider !== "gemini");

  for (const key of autres) {
    try {
      return await genererAvec<T>(key, params);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      tentatives.push(`${PROVIDER_LABELS[key.provider]} (${message.slice(0, 90)})`);
      if (!RECUPERABLE.test(message)) throw e;
    }
  }

  if (!tentatives.length) {
    throw new Error(
      "Aucune clé API configurée. Ajoutez-en une dans Clés API — Gemini, Anthropic, OpenAI, OpenRouter, Groq, Mistral ou DeepSeek."
    );
  }
  throw new Error(`Aucun fournisseur n'a abouti. Tenté : ${tentatives.join(" · ")}`);
}

async function genererAvec<T>(key: ResolvedKey, params: GenerateJsonParams): Promise<T> {
  const brut = await generateText(key, {
    system: SYSTEM_JSON,
    prompt: params.prompt,
    maxTokens: params.maxTokens,
  });
  if (!brut.trim()) {
    throw new Error(`Réponse vide de ${PROVIDER_LABELS[key.provider]}`);
  }
  return parseJsonResponse<T>(brut);
}

/** Liste lisible des fournisseurs utilisables, pour les messages d'erreur. */
export async function fournisseursDisponibles(orgId: string | null): Promise<string[]> {
  const keys = await resolveAllKeys(orgId);
  return keys.map(
    (k) => `${PROVIDER_LABELS[k.provider]} — ${k.model || DEFAULT_MODELS[k.provider]} (${k.source})`
  );
}
