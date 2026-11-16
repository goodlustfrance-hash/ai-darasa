"use client";

import * as React from "react";

export type Lang = "fr" | "en" | "es" | "pt" | "ar";

/**
 * Langues proposées. `dir` compte autant que le libellé : l'arabe se lit de
 * droite à gauche, et une page qui l'ignore devient illisible.
 */
export const LANGS: { code: Lang; label: string; short: string; dir: "ltr" | "rtl" }[] = [
  { code: "fr", label: "Français",  short: "FR", dir: "ltr" },
  { code: "en", label: "English",   short: "EN", dir: "ltr" },
  { code: "es", label: "Español",   short: "ES", dir: "ltr" },
  { code: "pt", label: "Português", short: "PT", dir: "ltr" },
  { code: "ar", label: "العربية",   short: "AR", dir: "rtl" },
];

export function dirDe(lang: Lang): "ltr" | "rtl" {
  return LANGS.find((l) => l.code === lang)?.dir ?? "ltr";
}

type Ctx = { lang: Lang; setLang: (l: Lang) => void };
const LangContext = React.createContext<Ctx>({ lang: "fr", setLang: () => {} });

export function LangProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = React.useState<Lang>("fr");

  React.useEffect(() => {
    let choisie: Lang | null = null;
    try {
      const stored = localStorage.getItem("ai-darasa-lang") as Lang | null;
      if (stored && LANGS.some((l) => l.code === stored)) choisie = stored;
    } catch {}

    // Aucun choix enregistré : on suit la langue du navigateur. Un visiteur
    // hispanophone ou arabophone ne doit pas commencer par du français.
    if (!choisie && typeof navigator !== "undefined") {
      for (const pref of navigator.languages ?? [navigator.language]) {
        const code = pref.slice(0, 2).toLowerCase() as Lang;
        if (LANGS.some((l) => l.code === code)) {
          choisie = code;
          break;
        }
      }
    }

    if (choisie) appliquer(choisie);
    // En français il n'y a rien à attendre : le voile posé avant l'affichage
    // (app/layout.tsx) est levé tout de suite. Dans une autre langue, c'est
    // le traducteur qui le lève, une fois la page traduite.
    if (!choisie || choisie === "fr") {
      try {
        document.documentElement.classList.remove("i18n-attente");
      } catch {}
    }
  }, []);

  /** Met à jour l'état ET les attributs du document (langue et sens de lecture). */
  function appliquer(l: Lang) {
    setLangState(l);
    try {
      document.documentElement.lang = l;
      document.documentElement.dir = dirDe(l);
    } catch {}
  }

  function setLang(l: Lang) {
    appliquer(l);
    try {
      localStorage.setItem("ai-darasa-lang", l);
    } catch {}
  }

  return <LangContext.Provider value={{ lang, setLang }}>{children}</LangContext.Provider>;
}

export function useLang() { return React.useContext(LangContext); }
