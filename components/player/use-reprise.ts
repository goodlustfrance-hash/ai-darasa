import * as React from "react";
import type { Reprise } from "@/lib/reprise";
import { ancreVisible, retrouverAncre } from "./ancre-texte";

// Compatibilité avec les positions enregistrées avant les ancres de texte.
const HAUT = 80;
function hautVisible() {
  return Math.max(0, document.querySelector("[data-barre-lecteur]")?.getBoundingClientRect().bottom ?? 0);
}

export function useReprise(courseId: string, lecon: string | null) {
  const article = React.useRef<HTMLElement>(null);
  const positionInitiale = React.useRef<Reprise | null>(null);
  const session = React.useRef({ lecteur: "", ordre: 0 });

  const noter = React.useCallback((reprise: Reprise) => {
    const s = session.current;
    s.lecteur ||= crypto.randomUUID?.() ?? Math.random().toString(36).slice(2);
    fetch("/api/enrollments/progression", {
      method: "POST", keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ course_id: courseId, reprise, lecteur: s.lecteur, ordre: ++s.ordre }),
    }).catch(() => {});
  }, [courseId]);

  React.useEffect(() => {
    if (!lecon) return;
    const blocs = () => Array.from(article.current?.querySelectorAll<HTMLElement>("[data-block-id]") ?? []);
    const initiale = positionInitiale.current;
    positionInitiale.current = null;
    window.scrollTo({ top: 0, behavior: "instant" });
    let precedent = window.scrollY;
    let suivi: ResizeObserver | undefined;
    let actif = true;
    function liberer() {
      actif = false;
      suivi?.disconnect();
    }
    if (initiale?.lecon === lecon && initiale.bloc) {
      const bloc = blocs().find(b => b.dataset.blockId === initiale.bloc);
      if (bloc) {
        const texte = bloc.querySelector("[data-texte-lecon]");
        const ancre = initiale.ancre;
        const cible = texte && ancre && retrouverAncre(texte, ancre);
        const placer = () => {
          if (!actif) return;
          const ligne = cible?.getBoundingClientRect();
          const rect = bloc.getBoundingClientRect();
          const top = ligne?.height && ancre
            ? ligne.top - hautVisible() - ancre.marge
            : rect.top + rect.height * (initiale.fraction ?? 0) - HAUT;
          window.scrollBy({ top, behavior: "instant" });
          precedent = window.scrollY;
        };
        placer();
        // Les polices, les images et le plan latéral peuvent modifier la mise en page.
        if (cible && article.current) {
          suivi = new ResizeObserver(placer);
          suivi.observe(article.current);
          document.fonts.ready.then(placer);
        }
      }
    }

    let attente: number | undefined;
    function enregistrer() {
      if (attente === undefined || !lecon) return;
      clearTimeout(attente);
      attente = undefined;
      const haut = hautVisible();
      const bloc = blocs().find(b => b.getBoundingClientRect().bottom > haut);
      if (!bloc || window.scrollY === 0) return noter({ lecon });
      const rect = bloc.getBoundingClientRect();
      const texte = bloc.querySelector("[data-texte-lecon]");
      const ancre = texte ? ancreVisible(texte, haut) : undefined;
      noter({ lecon, bloc: bloc.dataset.blockId, ancre,
        fraction: Math.max(0, Math.min(1, (HAUT - rect.top) / Math.max(1, rect.height))) });
    }
    function defiler() {
      if (window.scrollY === precedent) return;
      liberer();
      precedent = window.scrollY;
      clearTimeout(attente);
      attente = window.setTimeout(enregistrer, 700);
    }
    window.addEventListener("scroll", defiler, { passive: true });
    window.addEventListener("pagehide", enregistrer);
    document.addEventListener("visibilitychange", enregistrer);
    return () => {
      liberer();
      clearTimeout(attente);
      window.removeEventListener("scroll", defiler);
      window.removeEventListener("pagehide", enregistrer);
      document.removeEventListener("visibilitychange", enregistrer);
    };
  }, [lecon, noter]);
  return { article, positionInitiale, noter };
}
