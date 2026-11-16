// ============================================================
// La société qui édite AI Darasa.
//
// Une seule source : le pied de page, les mentions légales et les données
// structurées la reprennent d'ici. Changer d'adresse, c'est changer ce fichier.
// ============================================================

export const SOCIETE = {
  nom: "Software4u LLC",
  rue: "30 N Gould St Ste R",
  ville: "Sheridan",
  etat: "WY",
  codePostal: "82801",
  pays: "États-Unis",
} as const;

/** « 30 N Gould St Ste R, Sheridan, WY 82801 » — l'ordre postal américain. */
export const ADRESSE_SOCIETE = `${SOCIETE.rue}, ${SOCIETE.ville}, ${SOCIETE.etat} ${SOCIETE.codePostal}`;
