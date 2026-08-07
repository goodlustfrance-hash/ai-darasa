"use client";

// ============================================================
// Clés API apportées par le client (BYOK — Bring Your Own Key).
// Le Super Admin définit les clés de la plateforme ; chaque
// Admin PRO peut fournir les siennes pour son organisation
// (elles priment alors sur celles de la plateforme).
//
// Mode démo : stockage dans le navigateur de l'utilisateur.
// En production : table chiffrée côté Supabase, jamais exposée
// au navigateur — l'appel IA se fait alors uniquement côté serveur.
// ============================================================

export interface ApiKeySet {
  gemini?: string;       // clé Google Gemini (génération de cours)
  gemini_model?: string; // modèle préféré (ex. gemini-pro-latest)
  openai?: string;       // optionnel : autre fournisseur de texte
  kie?: string;          // optionnel : kie.ai (images/vidéos premium)
  elevenlabs?: string;   // optionnel : voix premium
}

const PLATFORM_KEY = "ai-darasa-keys-platform";
const ORG_KEY_PREFIX = "ai-darasa-keys-org-";

function read(key: string): ApiKeySet {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(key) ?? "{}");
  } catch {
    return {};
  }
}

function write(key: string, value: ApiKeySet) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

export function loadPlatformKeys(): ApiKeySet {
  return read(PLATFORM_KEY);
}

export function savePlatformKeys(keys: ApiKeySet) {
  write(PLATFORM_KEY, keys);
}

export function loadOrgKeys(orgId: string): ApiKeySet {
  return read(ORG_KEY_PREFIX + orgId);
}

export function saveOrgKeys(orgId: string, keys: ApiKeySet) {
  write(ORG_KEY_PREFIX + orgId, keys);
}

/**
 * Clés effectives pour une organisation : ses propres clés d'abord,
 * puis celles de la plateforme, puis le `.env` du serveur.
 */
export function effectiveKeys(orgId?: string | null): ApiKeySet {
  const platform = loadPlatformKeys();
  const org = orgId ? loadOrgKeys(orgId) : {};
  return {
    gemini: org.gemini || platform.gemini,
    gemini_model: org.gemini_model || platform.gemini_model,
    openai: org.openai || platform.openai,
    kie: org.kie || platform.kie,
    elevenlabs: org.elevenlabs || platform.elevenlabs,
  };
}

/** Masque une clé pour l'affichage : "AIza…7Hq2". */
export function maskKey(key?: string): string {
  if (!key) return "—";
  if (key.length <= 10) return "•".repeat(key.length);
  return `${key.slice(0, 4)}…${key.slice(-4)}`;
}
