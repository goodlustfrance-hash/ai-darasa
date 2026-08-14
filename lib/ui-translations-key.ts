/** Une ligne de `platform_settings` par langue d'interface. */
export const CLE_TRADUCTION = (lang: string) => `ui_translations_${lang}`;

/**
 * Phrases rencontrées sans traduction connue, accumulées entre les visites.
 *
 * Le relevé se faisait uniquement dans l'onglet ouvert : une page jamais
 * consultée dans la langue voulue ne livrait jamais ses phrases, et le Super
 * Admin traduisait sans le savoir une liste partielle. Elles sont désormais
 * déposées côté serveur au fil de la navigation — la sienne comme celle des
 * visiteurs — et la liste survit à la fermeture de l'onglet.
 */
export const CLE_MANQUANTES = (lang: string) => `ui_missing_${lang}`;

/** Au-delà, la liste cesse de grossir : elle deviendrait ingérable. */
export const PLAFOND_MANQUANTES = 5000;

/** Langues traduisibles automatiquement, et leur nom pour l'invite. */
export const LANGUES_TRADUISIBLES: Record<string, string> = {
  en: "anglais",
  es: "espagnol",
  pt: "portugais",
  ar: "arabe",
};
