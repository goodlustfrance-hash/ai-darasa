"use client";

import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";
import { usePathname } from "next/navigation";

// Verrouiller la racine garde le repère de l'en-tête sticky sur le document.
// Ne pas restaurer scrollY à la fermeture : on peut avoir choisi une ancre.
export function useMenuMobile(ouvert: boolean, changer: (v: boolean) => void, largeur: number) {
  useEffect(() => {
    if (!ouvert) return;
    const racine = document.documentElement;
    const grand = matchMedia("(min-width: " + largeur + "px)");
    const fermer = () => changer(false);
    const clavier = (e: KeyboardEvent) => { if (e.key === "Escape") fermer(); };
    racine.classList.add("navigation-ouverte");
    grand.addEventListener("change", fermer);
    document.addEventListener("keydown", clavier);
    return () => {
      racine.classList.remove("navigation-ouverte");
      grand.removeEventListener("change", fermer);
      document.removeEventListener("keydown", clavier);
    };
  }, [ouvert, changer, largeur]);
}

export function RetourHaut({ inline = false }: { inline?: boolean } = {}) {
  const [visible, afficher] = useState(false);
  const chemin = usePathname();
  const messagerie = /^\/(student|admin-pro)\/messages\/?$/.test(chemin);
  useEffect(() => {
    if (inline || messagerie) return;
    const suivre = () => afficher(window.scrollY > Math.min(420, innerHeight * .7));
    suivre();
    window.addEventListener("scroll", suivre, { passive: true });
    return () => window.removeEventListener("scroll", suivre);
  }, [chemin, inline, messagerie]);
  if (!inline && (!visible || messagerie)) return null;
  return <button type="button" className={inline ? "retour-haut retour-haut-inline" : "retour-haut"} aria-label="Retour en haut de page"
    onClick={() => {
      const cible = document.body;
      if (!cible.hasAttribute("tabindex")) cible.tabIndex = -1;
      cible.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    }}>
    <ArrowUp aria-hidden size={22} strokeWidth={2.5} />
  </button>;
}
