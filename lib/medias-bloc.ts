import type { ImageBlock } from "./types";

// ============================================================
// Petites règles partagées par les blocs image et vidéo.
//
// Elles vivent à part parce qu'elles servent aux TROIS rendus : l'éditeur,
// le lecteur et les exports HTML/SCORM. Trois copies d'une même règle, ce
// sont trois occasions de diverger — et un export qui ne ressemble plus à
// ce que le formateur avait sous les yeux.
// ============================================================

/** Arrondi par défaut, en pixels : celui que les blocs avaient déjà. */
export const ARRONDI_DEFAUT = 12;

/** Choix proposés dans l'éditeur. */
export const ARRONDIS = [
  { valeur: 0, label: "Angles vifs" },
  { valeur: 8, label: "Léger" },
  { valeur: 12, label: "Standard" },
  { valeur: 24, label: "Prononcé" },
  { valeur: 9999, label: "Ovale" },
] as const;

/**
 * Rayon effectif d'un bloc.
 *
 * Un bloc enregistré avant ce réglage n'a pas le champ : il garde l'arrondi
 * qu'il avait — sans quoi tous les cours existants passeraient d'un coup aux
 * angles vifs.
 */
export function rayon(arrondi: number | undefined): number {
  return typeof arrondi === "number" ? arrondi : ARRONDI_DEFAUT;
}

// ── Format du cadre vidéo ───────────────────────────────────────────────────
//
// Le cadre était toujours en 16:9. Une vidéo filmée au téléphone — un Reel
// Instagram, un TikTok, un Short — y tenait debout entre deux bandes noires,
// réduite au quart de la largeur : illisible. Le cadre prend maintenant la
// forme de la vidéo.
//
// Un cadre en hauteur ne peut pas occuper toute la largeur de la leçon : à
// 760 points de large, un 9:16 ferait 1 350 points de haut. Chaque format
// debout a donc une largeur maximale, choisie pour que la vidéo tienne à
// l'écran d'un ordinateur portable sans défiler ; sur téléphone, elle prend
// toute la largeur, comme dans l'application d'où elle vient.

export type FormatVideo = "paysage" | "carre" | "portrait" | "vertical";

export const FORMATS_VIDEO = [
  { id: "paysage", label: "Paysage", ratio: "16:9", l: 16, h: 9, largeurMax: null },
  { id: "carre", label: "Carré", ratio: "1:1", l: 1, h: 1, largeurMax: 600 },
  { id: "portrait", label: "Portrait", ratio: "4:5", l: 4, h: 5, largeurMax: 500 },
  { id: "vertical", label: "Vertical", ratio: "9:16", l: 9, h: 16, largeurMax: 380 },
] as const satisfies readonly {
  id: FormatVideo;
  label: string;
  ratio: string;
  l: number;
  h: number;
  largeurMax: number | null;
}[];

/**
 * Le format d'un bloc. Un bloc enregistré avant ce réglage n'a pas le champ :
 * il reste en paysage, comme il s'affichait.
 */
export function formatVideo(format: unknown): (typeof FORMATS_VIDEO)[number] {
  return FORMATS_VIDEO.find((f) => f.id === format) ?? FORMATS_VIDEO[0];
}

/**
 * Frontières entre deux formats voisins, en largeur/hauteur : la moyenne
 * géométrique des deux rapports, pour qu'une vidéo aille au plus proche.
 * Du plus étroit au plus large.
 */
export const SEUILS_FORMAT: readonly { sous: number; format: FormatVideo }[] = [
  { sous: 0.671, format: "vertical" },
  { sous: 0.894, format: "portrait" },
  { sous: 1.333, format: "carre" },
];

/** Le format le plus proche d'une vidéo dont on connaît les dimensions. */
export function formatSelonDimensions(largeur: number, hauteur: number): FormatVideo {
  if (!(largeur > 0) || !(hauteur > 0)) return "paysage";
  const r = largeur / hauteur;
  return SEUILS_FORMAT.find((s) => r < s.sous)?.format ?? "paysage";
}

/**
 * Forme et largeur du cadre. La largeur choisie par le formateur (panneau
 * « Style ») l'emporte quand elle est plus étroite que celle du format.
 */
export function cadreVideo(
  format: unknown,
  largeurVoulue?: number | null
): { aspectRatio: string; maxWidth: number | null } {
  const f = formatVideo(format);
  const bornes = [f.largeurMax, largeurVoulue].filter((n): n is number => typeof n === "number" && n > 0);
  return { aspectRatio: `${f.l} / ${f.h}`, maxWidth: bornes.length ? Math.min(...bornes) : null };
}

/**
 * Le titre d'une vidéo, tel qu'il s'affiche au-dessus d'elle — ou `null` s'il
 * n'y a rien à montrer.
 *
 * Le champ existait, mais ne servait qu'aux lecteurs d'écran : le formateur
 * le remplissait et ne le retrouvait nulle part dans sa formation.
 *
 * Deux choses n'ont rien à faire au-dessus d'une vidéo. Le préfixe que la génération
 * pose sur un emplacement à compléter (« À choisir — … »). Et le nom du
 * fichier, que l'import range dans ce champ faute de mieux : « VID_20251203 »,
 * « IMG_4032 », « clip-final-v2 » — un seul mot, avec un chiffre ou un tiret
 * bas. Sans cette règle, toutes les formations déjà en ligne afficheraient
 * d'un coup le nom de leurs fichiers.
 */
export function titreVideoAffiche(titre: string | null | undefined): string | null {
  const t = String(titre ?? "")
    .replace(/^(À choisir|Vidéo)\s*—\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!t) return null;
  if (!/\s/.test(t) && (/[\d_]/.test(t) || /\.[a-z0-9]{2,4}$/i.test(t))) return null;
  return t;
}

/**
 * L'adresse d'un fichier vidéo, avec de quoi montrer une image avant la
 * lecture.
 *
 * Un lecteur qui n'a chargé que l'en-tête d'une vidéo affiche un cadre noir —
 * toujours sur iPhone, souvent ailleurs : on croit la vidéo absente. Le
 * fragment `#t=0.1` demande au navigateur de se placer un dixième de seconde
 * après le début, et il en affiche l'image. Il n'est pas envoyé au serveur.
 */
export function adresseAvecVignette(src: string): string {
  if (!src || src.includes("#") || src.startsWith("data:") || src.startsWith("blob:")) return src;
  return `${src}#t=0.1`;
}

/** L'image du bloc, suivie de celles qui l'accompagnent sur la même ligne. */
export function toutesLesImages(
  block: Pick<ImageBlock, "url" | "caption" | "autres">
): { url: string; caption?: string }[] {
  const liste = [{ url: block.url, caption: block.caption }];
  for (const autre of block.autres ?? []) {
    if (autre?.url) liste.push({ url: autre.url, caption: autre.caption });
  }
  return liste;
}
