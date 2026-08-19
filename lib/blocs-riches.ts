import type { AccordionItem, KpiItem } from "./types";

// ============================================================
// Réglages partagés des blocs Citation, Accordéon et Chiffres.
//
// Ils vivent ici parce qu'ils servent aux TROIS rendus : l'éditeur, le
// lecteur et les exports HTML/SCORM. Trois copies d'une même règle, ce sont
// trois occasions de diverger — et un export qui ne ressemble plus à ce que
// le formateur avait sous les yeux.
// ============================================================

/**
 * Pictogrammes proposés pour un chiffre-clé.
 *
 * Des émojis, et non des icônes dessinées : le lecteur React, l'export HTML
 * et l'export SCORM affichent alors strictement la même chose, sans qu'aucun
 * des trois n'ait à embarquer une bibliothèque d'icônes ni à sérialiser des
 * tracés SVG. Le formateur peut en saisir un autre à la main.
 */
export const PICTOS_KPI = [
  "📊", "📈", "🎯", "⏱️", "👥", "✅", "⭐", "🏆",
  "🚀", "💡", "🔑", "🔒", "🦺", "✈️", "📅", "💰",
] as const;

/** Nombre de colonnes possible pour une grille de chiffres. */
export const COLONNES_KPI = [2, 3, 4] as const;

/** Identifiant local, suffisant pour distinguer les entrées d'un même bloc. */
export function idEntree(prefixe: string): string {
  return `${prefixe}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Volet d'accordéon vierge. */
export function nouveauVolet(): AccordionItem {
  return { id: idEntree("vol"), title: "Nouveau volet", content: "" };
}

/** Chiffre-clé vierge. */
export function nouveauChiffre(): KpiItem {
  return { id: idEntree("kpi"), icon: "📊", value: "0", suffix: "", label: "Intitulé" };
}

/**
 * Classes de grille pour les chiffres.
 *
 * Écrites en toutes lettres : Tailwind lit les fichiers source pour décider
 * des classes à produire, et une classe assemblée à l'exécution
 * (`sm:grid-cols-${n}`) n'existerait tout simplement pas dans la feuille de
 * style finale.
 */
export const GRILLE_KPI: Record<number, string> = {
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-2 lg:grid-cols-3",
  4: "sm:grid-cols-2 lg:grid-cols-4",
};
