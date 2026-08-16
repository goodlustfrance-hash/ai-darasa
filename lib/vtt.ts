// ============================================================
// Sous-titres WebVTT estimés à partir du texte lu.
//
// POURQUOI CE FICHIER EXISTE À PART. Ce calcul vivait dans la route TTS, et
// son résultat était renvoyé au client dans l'en-tête `x-subtitles-vtt`,
// plafonné à 30 000 caractères. Un en-tête de réponse de cette taille est
// refusé par nginx, dont la mémoire tampon d'en-têtes vaut 4 à 8 Ko : au-delà,
// le serveur ne tronque pas, il répond « 502 Bad Gateway ».
//
// Le symptôme observé était trompeur — la voix off choisie fonctionnait sur
// les titres et retombait sur la voix générique du navigateur sur les longs
// paragraphes. On croit à un problème de synthèse ; c'est un problème de
// taille d'en-tête. Mesure faite sur le serveur de production :
//
//   1 600 signes ACCENTUÉS  (en-tête 9 489 octets) -> 502
//   2 400 signes sans accent (en-tête 3 222 octets) -> 200
//
// Le texte le plus COURT échouait. Ce n'est donc pas la longueur du texte qui
// décide, c'est le poids de l'en-tête — et un accent pèse trois octets une
// fois encodé pour l'URI.
//
// Or ce VTT ne contient AUCUNE information que le serveur seul possède : il
// se déduit entièrement du texte. Le faire voyager était inutile. Il est donc
// calculé là où on en a besoin, des deux côtés, à partir de cette source
// unique — un module sans « use client » et sans dépendance.
// ============================================================

/** Débit moyen d'une voix Edge-TTS, en caractères par seconde. */
const SIGNES_PAR_SECONDE = 15;

/** Durée plancher d'un sous-titre, pour qu'il reste lisible. */
const DUREE_MINIMALE = 1.5;

function horodatage(secondes: number): string {
  const h = Math.floor(secondes / 3600);
  const m = Math.floor((secondes % 3600) / 60);
  const s = (secondes % 60).toFixed(3).padStart(6, "0");
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${s}`;
}

/**
 * Sous-titres WebVTT estimés : découpe en phrases, minutage déduit du débit
 * moyen de la voix. Estimation assumée — la synthèse ne rend pas ses propres
 * repères de temps.
 */
export function construireVtt(texte: string): string {
  const phrases = texte
    .replace(/\n+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((p) => p.trim())
    .filter(Boolean);

  let curseur = 0;
  const lignes: string[] = ["WEBVTT", ""];

  for (const phrase of phrases) {
    const duree = Math.max(DUREE_MINIMALE, phrase.length / SIGNES_PAR_SECONDE);
    lignes.push(`${horodatage(curseur)} --> ${horodatage(curseur + duree)}`, phrase, "");
    curseur += duree;
  }

  return lignes.join("\n");
}

/**
 * Poids maximal du VTT dans l'en-tête de réponse, une fois encodé.
 *
 * Volontairement bas. La mémoire tampon d'en-têtes de nginx vaut 4 Ko sur la
 * plupart des installations ; en rester loin laisse la place aux autres
 * en-têtes sans dépendre de la configuration du serveur d'en face. Au-delà,
 * l'en-tête n'est PAS posé — un VTT tronqué au milieu d'un repère de temps
 * serait invalide, et surtout la réponse entière serait perdue.
 */
export const LIMITE_ENTETE_VTT = 1500;

/**
 * Valeur d'en-tête pour ce texte, ou `null` s'il vaut mieux s'en passer.
 *
 * Les appelants recalculent le VTT localement avec `construireVtt` ; cet
 * en-tête ne subsiste que pour les textes courts et pour ne pas casser un
 * appelant qui l'attendrait encore.
 */
export function enteteVtt(texte: string): string | null {
  const encode = encodeURIComponent(construireVtt(texte));
  return encode.length <= LIMITE_ENTETE_VTT ? encode : null;
}
