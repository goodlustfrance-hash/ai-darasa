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
