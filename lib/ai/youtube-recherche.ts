// ============================================================
// Retrouver une vraie vidéo à partir d'une requête.
//
// POURQUOI. Le rédacteur de leçon ne connaît aucune adresse de vidéo : il
// rend une REQUÊTE (« marshalling signals aircraft »). Elle était posée telle
// quelle dans un lecteur YouTube en mode « résultats de recherche » :
//
//     youtube.com/embed?listType=search&list=<requête>
//
// YouTube a retiré ce mode en novembre 2020. Vérifié le 16 novembre 2026,
// les deux cadres côte à côte sur une même page : celui-ci affiche « Cette
// vidéo n'est pas disponible », le même sujet désigné par son identifiant
// se lit normalement. Chaque bloc vidéo produit par la génération était donc
// un cadre noir, dans tous les cours.
//
// La requête est maintenant RÉSOLUE en une vidéo précise par l'API officielle
// de YouTube, qui sait dire si une vidéo accepte d'être intégrée. La page de
// résultats du site n'est pas lue à la place : YouTube l'interdit aux robots,
// et un produit commercial ne se bâtit pas sur une tolérance.
//
// Aucune dépendance au serveur Next ici : le module prend la fonction
// d'appel réseau en argument, ce qui permet de l'éprouver sans clé.
// ============================================================

export interface VideoTrouvee {
  /** Adresse de PARTAGE — le lecteur la traduit en adresse d'intégration. */
  url: string;
  titre: string;
  chaine: string;
  /** Durée en secondes ; 0 si YouTube ne l'a pas donnée. */
  duree: number;
}

type Appel = (url: string, init?: { headers?: Record<string, string>; signal?: AbortSignal }) => Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
}>;

const API = "https://www.googleapis.com/youtube/v3";

/** En dessous, c'est un « Short » : un clip vertical, pas une démonstration. */
const DUREE_MIN = 75;
/** Au-delà, ce n'est plus un appui de leçon mais un cours concurrent. */
const DUREE_MAX = 25 * 60;

/** « PT4M13S » → 253. */
export function dureeIso(iso: string): number {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso ?? "");
  if (!m) return 0;
  return (
    Number(m[1] ?? 0) * 86_400 +
    Number(m[2] ?? 0) * 3_600 +
    Number(m[3] ?? 0) * 60 +
    Number(m[4] ?? 0)
  );
}

/** Message lisible à partir de la réponse d'erreur de Google. */
function motif(status: number, corps: unknown): string {
  const e = (corps as { error?: { message?: string; errors?: { reason?: string }[] } })?.error;
  const raison = e?.errors?.[0]?.reason ?? "";
  if (raison === "quotaExceeded" || raison === "dailyLimitExceeded") {
    return "Quota YouTube du jour épuisé (429). Il se renouvelle à minuit, heure du Pacifique.";
  }
  if (raison === "accessNotConfigured" || /has not been used|is disabled/i.test(e?.message ?? "")) {
    return "La clé est valide mais « YouTube Data API v3 » n'est pas activée sur son projet Google Cloud (403).";
  }
  if (status === 400 || status === 401 || status === 403) {
    return `Clé YouTube refusée (${status}). ${e?.message?.slice(0, 140) ?? ""}`.trim();
  }
  return `YouTube a répondu ${status}. ${e?.message?.slice(0, 140) ?? ""}`.trim();
}

/**
 * Cherche une vidéo intégrable pour cette requête.
 *
 * Rend `null` quand rien de convenable n'existe : mieux vaut une leçon sans
 * vidéo qu'une vidéo à côté du sujet. Lève une erreur quand c'est la CLÉ qui
 * pose problème — l'appelant doit pouvoir le dire au formateur.
 */
export async function chercherVideo(
  requete: string,
  cleApi: string,
  options: { langue?: string; appel?: Appel; signal?: AbortSignal } = {}
): Promise<VideoTrouvee | null> {
  const appel: Appel = options.appel ?? (fetch as unknown as Appel);
  const q = requete.trim().slice(0, 200);
  if (!q) return null;

  const entetes = { "X-Goog-Api-Key": cleApi };

  // 1) La recherche. `videoEmbeddable` écarte d'emblée les vidéos dont
  // l'auteur interdit l'intégration — celles qui afficheraient un cadre
  // d'erreur dans la leçon. `safeSearch` strict : le résultat part dans un
  // cours sans que personne ne l'ait regardé d'abord.
  const params = new URLSearchParams({
    part: "snippet",
    type: "video",
    videoEmbeddable: "true",
    videoSyndicated: "true",
    safeSearch: "strict",
    maxResults: "8",
    q,
  });
  if (options.langue) params.set("relevanceLanguage", options.langue);

  const res = await appel(`${API}/search?${params}`, { headers: entetes, signal: options.signal });
  const corps = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(motif(res.status, corps));

  type Item = { id?: { videoId?: string }; snippet?: { title?: string; channelTitle?: string } };
  const items = ((corps as { items?: Item[] }).items ?? []).filter((i) => i.id?.videoId);
  if (items.length === 0) return null;

  // 2) Les durées. La recherche ne les donne pas, et sans elles le premier
  // résultat est très souvent un « Short » de vingt secondes.
  const durees = new Map<string, number>();
  try {
    const ids = items.map((i) => i.id!.videoId!).join(",");
    const r2 = await appel(`${API}/videos?part=contentDetails&id=${ids}`, {
      headers: entetes,
      signal: options.signal,
    });
    if (r2.ok) {
      type Detail = { id?: string; contentDetails?: { duration?: string } };
      const d = (await r2.json()) as { items?: Detail[] };
      for (const v of d.items ?? []) {
        if (v.id) durees.set(v.id, dureeIso(v.contentDetails?.duration ?? ""));
      }
    }
  } catch {
    // Sans durées on garde l'ordre de pertinence de YouTube : moins bien,
    // mais toujours une vraie vidéo.
  }

  const versSortie = (i: Item): VideoTrouvee => ({
    url: `https://www.youtube.com/watch?v=${i.id!.videoId}`,
    titre: decoder(i.snippet?.title ?? ""),
    chaine: decoder(i.snippet?.channelTitle ?? ""),
    duree: durees.get(i.id!.videoId!) ?? 0,
  });

  if (durees.size === 0) return versSortie(items[0]);

  // Le premier résultat d'une durée raisonnable ; l'ordre de YouTube est
  // conservé, c'est lui qui porte la pertinence.
  const convenable = items.find((i) => {
    const d = durees.get(i.id!.videoId!) ?? 0;
    return d >= DUREE_MIN && d <= DUREE_MAX;
  });
  return convenable ? versSortie(convenable) : null;
}

/** Les titres de l'API arrivent avec des entités HTML (« &amp; », « &#39; »). */
function decoder(texte: string): string {
  return texte
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}
