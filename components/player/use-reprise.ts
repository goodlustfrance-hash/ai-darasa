import * as React from "react";
import type { Reprise } from "@/lib/reprise";

// Un repère relatif au bloc reste utilisable quand la largeur de l'écran change.
const HAUT = 80;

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
    if (initiale?.lecon === lecon && initiale.bloc) {
      const bloc = blocs().find(b => b.dataset.blockId === initiale.bloc);
      if (bloc) {
        const rect = bloc.getBoundingClientRect();
        window.scrollBy({ top: rect.top + rect.height * (initiale.fraction ?? 0) - HAUT, behavior: "instant" });
      }
    }

    let attente: number | undefined;
    let precedent = window.scrollY;
    function enregistrer() {
      if (attente === undefined || !lecon) return;
      clearTimeout(attente);
      attente = undefined;
      const bloc = blocs().find(b => b.getBoundingClientRect().bottom > HAUT);
      if (!bloc || window.scrollY === 0) return noter({ lecon });
      const rect = bloc.getBoundingClientRect();
      noter({ lecon, bloc: bloc.dataset.blockId, fraction: Math.max(0, (HAUT - rect.top) / Math.max(1, rect.height)) });
    }
    function defiler() {
      if (window.scrollY === precedent) return;
      precedent = window.scrollY;
      clearTimeout(attente);
      attente = window.setTimeout(enregistrer, 700);
    }
    window.addEventListener("scroll", defiler, { passive: true });
    window.addEventListener("pagehide", enregistrer);
    document.addEventListener("visibilitychange", enregistrer);
    return () => {
      clearTimeout(attente);
      window.removeEventListener("scroll", defiler);
      window.removeEventListener("pagehide", enregistrer);
      document.removeEventListener("visibilitychange", enregistrer);
    };
  }, [lecon, noter]);
  return { article, positionInitiale, noter };
}
