/** Une ligne de `platform_settings` par langue d'interface. */
export const CLE_TRADUCTION = (lang: string) => `ui_translations_${lang}`;

/** Langues traduisibles automatiquement, et leur nom pour l'invite. */
export const LANGUES_TRADUISIBLES: Record<string, string> = {
  en: "anglais",
  es: "espagnol",
  pt: "portugais",
  ar: "arabe",
};
