// ============================================================
// Les écrans de l'aperçu formateur.
//
// Des dimensions en points CSS, pas en pixels physiques : c'est la largeur
// que voit la mise en page. Un téléphone « 1170 pixels de large » en affiche
// 390 à une page web — et c'est à 390 qu'un titre passe à la ligne.
//
// Texte pur, sans rien du navigateur : sert à la page d'aperçu et aux tests.
// ============================================================

export type Appareil = "ordinateur" | "tablette" | "telephone";

export interface Taille {
  largeur: number;
  hauteur: number;
}

export const APPAREILS: { id: Appareil; nom: string; taille: Taille | null }[] = [
  // L'ordinateur n'a pas de cadre : c'est la fenêtre elle-même.
  { id: "ordinateur", nom: "Ordinateur", taille: null },
  // Tablette courante tenue droite.
  { id: "tablette", nom: "Tablette", taille: { largeur: 820, hauteur: 1180 } },
  // La largeur la plus répandue parmi les téléphones récents.
  { id: "telephone", nom: "Téléphone", taille: { largeur: 390, hauteur: 844 } },
];

/** Dimensions du cadre d'un appareil, tenu droit ou couché. */
export function tailleAppareil(appareil: Appareil, paysage: boolean): Taille {
  const t = APPAREILS.find((a) => a.id === appareil)?.taille ?? { largeur: 1280, hauteur: 800 };
  return paysage ? { largeur: t.hauteur, hauteur: t.largeur } : t;
}

/**
 * L'échelle à laquelle afficher le cadre pour qu'il tienne dans la place
 * disponible.
 *
 * Jamais plus de 1 : agrandir un téléphone sur un grand écran ferait croire à
 * des textes plus lisibles qu'ils ne le sont. Jamais moins de 0,3 : en
 * dessous, on ne juge plus rien — mieux vaut un cadre qui dépasse un peu.
 */
export function ajusterAuCadre(cadre: Taille, place: Taille): number {
  if (place.largeur <= 0 || place.hauteur <= 0) return 1;
  const echelle = Math.min(1, place.largeur / cadre.largeur, place.hauteur / cadre.hauteur);
  return Math.max(0.3, Math.round(echelle * 1000) / 1000);
}
