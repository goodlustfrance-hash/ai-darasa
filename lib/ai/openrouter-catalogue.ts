import "server-only";
import { createHash } from "node:crypto";
import {
  choisirTexte,
  lireConsigneModele,
  type ModeleImage,
  type ModeleTexte,
  type ModeleVideo,
  type Tache,
} from "@/lib/ai/openrouter-aiguillage";

// ============================================================
// Les catalogues d'OpenRouter, lus en direct et gardés en mémoire.
//
// Trois listes publiques — aucune clé n'est nécessaire pour les lire :
//   /api/v1/models          modèles de texte
//   /api/v1/images/models   générateurs d'images
//   /api/v1/videos/models   générateurs de vidéo
//
// Elles sont relues toutes les six heures. Une lecture qui échoue ne casse
// rien : on garde la dernière liste connue, et à défaut une liste vide —
// l'aiguillage retombe alors sur le routeur d'OpenRouter lui-même.
// ============================================================

const BASE = "https://openrouter.ai/api/v1";
const DUREE_CATALOGUE = 6 * 60 * 60 * 1000;
const DUREE_ETAT_CLE = 10 * 60 * 1000;
const DELAI_LECTURE = 8_000;

interface Garde<T> {
  valeur: T;
  luLe: number;
  enCours?: Promise<T>;
}

const caches = new Map<string, Garde<unknown[]>>();

async function lire<T>(chemin: string): Promise<T[]> {
  const garde = caches.get(chemin) as Garde<T[]> | undefined;
  if (garde && Date.now() - garde.luLe < DUREE_CATALOGUE) return garde.valeur;
  // Dix leçons lancées ensemble ne doivent pas déclencher dix lectures.
  if (garde?.enCours) return garde.enCours;

  const lecture = (async () => {
    try {
      const res = await fetch(`${BASE}${chemin}`, { signal: AbortSignal.timeout(DELAI_LECTURE) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const corps = (await res.json()) as { data?: T[] };
      const liste = Array.isArray(corps.data) ? corps.data : [];
      // Une liste vide n'écrase pas une liste connue : ce serait prendre
      // une panne passagère pour la disparition de tous les modèles.
      if (liste.length || !garde) caches.set(chemin, { valeur: liste, luLe: Date.now() });
      return liste.length ? liste : (garde?.valeur ?? []);
    } catch {
      if (garde) {
        // On repousse la prochaine tentative de dix minutes, pas de six heures.
        caches.set(chemin, { valeur: garde.valeur, luLe: Date.now() - DUREE_CATALOGUE + 600_000 });
        return garde.valeur;
      }
      return [];
    }
  })();

  caches.set(chemin, { valeur: garde?.valeur ?? [], luLe: garde?.luLe ?? 0, enCours: lecture });
  return lecture;
}

export const catalogueTexte = () => lire<ModeleTexte>("/models");
export const catalogueImage = () => lire<ModeleImage>("/images/models");
export const catalogueVideo = () => lire<ModeleVideo>("/videos/models");

// ── État de la clé ─────────────────────────────────────────────────────

const etats = new Map<string, { gratuit: boolean; luLe: number }>();

/**
 * La clé peut-elle payer ?
 *
 * OpenRouter le dit lui-même (`GET /key`). Une clé sans crédits qui demande
 * un modèle payant reçoit un refus 402 : autant choisir d'emblée parmi les
 * modèles gratuits. En cas de doute — réponse illisible, service lent — on
 * suppose qu'elle peut payer : un refus se rattrape, alors qu'envoyer une
 * clé créditée sur un modèle gratuit lui ferait écrire un cours médiocre
 * sans raison.
 */
export async function cleSansCredits(apiKey: string): Promise<boolean> {
  const empreinte = createHash("sha256").update(apiKey).digest("hex").slice(0, 24);
  const connu = etats.get(empreinte);
  if (connu && Date.now() - connu.luLe < DUREE_ETAT_CLE) return connu.gratuit;

  let gratuit = false;
  try {
    const res = await fetch(`${BASE}/key`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(5_000),
    });
    if (res.ok) {
      const d = ((await res.json()) as { data?: { is_free_tier?: boolean; limit_remaining?: number | null } }).data;
      gratuit = d?.is_free_tier === true || (typeof d?.limit_remaining === "number" && d.limit_remaining <= 0);
    }
  } catch {
    // Doute : voir le commentaire ci-dessus.
  }
  etats.set(empreinte, { gratuit, luLe: Date.now() });
  return gratuit;
}

/** À rappeler quand un appel payant vient d'être refusé faute de crédits. */
export function noterSansCredits(apiKey: string): void {
  const empreinte = createHash("sha256").update(apiKey).digest("hex").slice(0, 24);
  etats.set(empreinte, { gratuit: true, luLe: Date.now() });
}

/**
 * Modèles de texte à utiliser pour cette tâche avec cette clé.
 *
 * Rend le modèle saisi dans Clés API quand le formateur en a choisi un —
 * son choix n'est jamais remplacé. Sinon, l'aiguillage.
 */
export async function modelesTextePour(
  tache: Tache,
  cle: { apiKey: string; model: string | null | undefined },
  options: { forcerGratuit?: boolean } = {}
): Promise<{ modeles: string[]; aiguille: boolean; gratuit: boolean }> {
  const consigne = lireConsigneModele(cle.model);
  if (!consigne.aiguiller) {
    return { modeles: [cle.model!.trim()], aiguille: false, gratuit: consigne.gratuit };
  }
  const gratuit = options.forcerGratuit || consigne.gratuit || (await cleSansCredits(cle.apiKey));
  const modeles = choisirTexte(tache, await catalogueTexte(), { gratuit });
  return { modeles, aiguille: true, gratuit };
}
