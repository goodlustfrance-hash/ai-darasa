// ============================================================
// Clips vidéo produits par OpenRouter.
//
// Format vérifié dans la documentation d'OpenRouter le 16 novembre 2026 :
// la production est ASYNCHRONE. On dépose une demande (POST /videos, réponse
// 202 avec un identifiant), on interroge son état (GET /videos/<id>) jusqu'à
// « completed », puis on télécharge le fichier avec la clé.
//
// Trois fonctions, une par temps. Aucune ne touche à la base ni à la
// session : la fonction d'appel réseau arrive en argument, ce qui permet de
// les éprouver sans clé — et sans dépenser un centime.
//
// CE QUE C'EST, ET CE QUE CE N'EST PAS. Un clip de quelques secondes, sans
// voix off, qui MONTRE un geste ou un lieu. Ce n'est pas une leçon filmée :
// pour expliquer, le diaporama commenté fait mieux, gratuitement. D'où un
// lancement à la main, clip par clip, avec le prix affiché avant — jamais
// dans la génération automatique d'un cours.
// ============================================================

import { compteDeLaCle, expliquerRefus, lireRefus } from "./openrouter-compte";
import type { OrigineCle } from "./openrouter-compte";

const BASE = "https://openrouter.ai/api/v1";

type Appel = (
  url: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string; signal?: AbortSignal }
) => Promise<{
  ok: boolean;
  status: number;
  headers?: { get(nom: string): string | null };
  json: () => Promise<unknown>;
  text: () => Promise<string>;
  arrayBuffer: () => Promise<ArrayBuffer>;
}>;

export interface DemandeVideo {
  modele: string;
  prompt: string;
  duree: number;
  resolution?: string;
  /** Le modèle sait produire du son : on le coupe, un clip de leçon n'en a pas besoin. */
  couperLeSon?: boolean;
}

export type EtatVideo =
  | { statut: "encours" }
  | { statut: "termine"; adresse: string; cout: number | null }
  | { statut: "echec"; erreur: string };

function entetes(cle: string): Record<string, string> {
  return {
    Authorization: `Bearer ${cle}`,
    "Content-Type": "application/json",
    "HTTP-Referer": "https://aidarasa.com",
    "X-Title": "AI Darasa",
  };
}

/** Un identifiant de demande tel qu'OpenRouter les émet — rien qui puisse composer une autre adresse. */
export function idValide(id: string): boolean {
  return /^[A-Za-z0-9_-]{6,120}$/.test(id);
}

/**
 * L'adresse de téléchargement est-elle bien chez OpenRouter ?
 *
 * Elle vient de la réponse d'un service tiers, et le serveur va l'appeler
 * AVEC la clé du formateur : on ne l'envoie nulle part ailleurs.
 */
export function adresseSure(adresse: string): boolean {
  try {
    const u = new URL(adresse);
    return u.protocol === "https:" && (u.hostname === "openrouter.ai" || u.hostname.endsWith(".openrouter.ai"));
  } catch {
    return false;
  }
}

function messageDErreur(status: number, corps: unknown): string {
  const { detail } = lireRefus(corps);
  if (status === 402) {
    return expliquerRefus("ce clip", null, lireRefus(corps));
  }
  if (status === 401 || status === 403) return `OpenRouter (${status}) : clé refusée. ${detail}`.trim();
  if (status === 400) return `OpenRouter a refusé la demande (400). ${detail}`.trim();
  return `OpenRouter a répondu ${status}. ${detail}`.trim();
}

/** Dépose la demande. Rend son identifiant ; rien n'est encore produit. */
export async function soumettreVideo(
  cle: string,
  demande: DemandeVideo,
  appel: Appel = fetch as unknown as Appel,
  /** D'où vient la clé côté AI Darasa — pour dire laquelle remplacer en cas de refus. */
  origine?: OrigineCle
): Promise<{ id: string }> {
  const res = await appel(`${BASE}/videos`, {
    method: "POST",
    headers: entetes(cle),
    body: JSON.stringify({
      model: demande.modele,
      prompt: demande.prompt,
      duration: demande.duree,
      aspect_ratio: "16:9",
      ...(demande.resolution ? { resolution: demande.resolution } : {}),
      ...(demande.couperLeSon ? { generate_audio: false } : {}),
    }),
    signal: AbortSignal.timeout(30_000),
  });
  const corps = await res.json().catch(() => ({}));
  if (res.status === 402) {
    // « Crédits insuffisants » alors que le formateur en a acheté : c'est
    // presque toujours une clé d'un autre compte. On demande à OpenRouter à
    // qui elle appartient, pour le lui dire au lieu de le laisser chercher.
    throw new Error(expliquerRefus("ce clip", await compteDeLaCle(cle, appel), lireRefus(corps), origine));
  }
  if (!res.ok) throw new Error(messageDErreur(res.status, corps));

  const id = String((corps as { id?: unknown }).id ?? "");
  if (!idValide(id)) throw new Error("OpenRouter n'a pas rendu d'identifiant de demande.");
  return { id };
}

/** Où en est la demande. */
export async function etatVideo(
  cle: string,
  id: string,
  appel: Appel = fetch as unknown as Appel
): Promise<EtatVideo> {
  if (!idValide(id)) return { statut: "echec", erreur: "Identifiant de demande invalide." };

  const res = await appel(`${BASE}/videos/${id}`, {
    headers: entetes(cle),
    signal: AbortSignal.timeout(20_000),
  });
  const corps = (await res.json().catch(() => ({}))) as {
    status?: string;
    error?: { message?: string } | string;
    unsigned_urls?: string[];
    usage?: { cost?: number };
  };
  if (!res.ok) return { statut: "echec", erreur: messageDErreur(res.status, corps) };

  if (corps.status === "completed") {
    const adresse = (corps.unsigned_urls ?? []).find((u) => typeof u === "string" && adresseSure(u));
    if (!adresse) return { statut: "echec", erreur: "Le clip est prêt, mais OpenRouter n'a pas rendu d'adresse de téléchargement." };
    return { statut: "termine", adresse, cout: typeof corps.usage?.cost === "number" ? corps.usage.cost : null };
  }
  if (corps.status === "failed" || corps.status === "cancelled" || corps.status === "expired") {
    const e = corps.error;
    return {
      statut: "echec",
      erreur: (typeof e === "string" ? e : e?.message) || "La production du clip a échoué chez le fournisseur.",
    };
  }
  // « pending », « in_progress », ou un état que nous ne connaissons pas encore : on attend.
  return { statut: "encours" };
}

/** Télécharge le clip terminé. */
export async function telechargerVideo(
  cle: string,
  adresse: string,
  appel: Appel = fetch as unknown as Appel
): Promise<{ donnees: Buffer; mime: string }> {
  if (!adresseSure(adresse)) throw new Error("Adresse de téléchargement inattendue.");
  const res = await appel(adresse, {
    headers: { Authorization: `Bearer ${cle}` },
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) throw new Error(`Téléchargement du clip impossible (${res.status}).`);
  const mime = (res.headers?.get("content-type") ?? "").split(";")[0].trim();
  return {
    donnees: Buffer.from(await res.arrayBuffer()),
    mime: mime.startsWith("video/") ? mime : "video/mp4",
  };
}
