"use client";

import * as React from "react";

// ============================================================
// Le thème réellement appliqué, lu sur le document.
//
// `resolvedTheme` de next-themes rendait `undefined` sur la page d'accueil —
// constaté en mesurant le style produit : les couleurs de marque y étaient
// corrigées pour un fond blanc alors que `<html>` portait bien `dark`.
//
// La classe posée sur `<html>` est ce qui pilote toutes les autres règles :
// c'est donc elle qui fait foi. L'observateur suit la bascule sans qu'on ait
// à recharger la page.
// ============================================================

export function useModeSombre(): boolean {
  // `false` au premier rendu : le serveur ne connaît pas le thème, et poser
  // une valeur différente ici provoquerait un écart d'hydratation.
  const [sombre, setSombre] = React.useState(false);

  React.useEffect(() => {
    const racine = document.documentElement;
    const lire = () => setSombre(racine.classList.contains("dark"));
    lire();

    const observateur = new MutationObserver(lire);
    observateur.observe(racine, { attributes: true, attributeFilter: ["class"] });
    return () => observateur.disconnect();
  }, []);

  return sombre;
}
