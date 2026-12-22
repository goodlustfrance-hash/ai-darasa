"use client";

import * as React from "react";
import { Eye, Loader2, LogOut } from "lucide-react";

// ============================================================
// Bandeau affiché quand le Super Admin consulte le compte de quelqu'un.
//
// Sans lui, la bascule serait un piège : on se retrouverait dans un espace
// PRO ou étudiant sans comprendre pourquoi ses propres rubriques ont
// disparu, et sans moyen de revenir autrement qu'en se reconnectant.
// ============================================================

interface Consultation {
  super_admin: string;
  compte: string;
  role: string | null;
}

export function ConsultationBanner() {
  const [consultation, setConsultation] = React.useState<Consultation | null>(null);
  const [retour, setRetour] = React.useState(false);

  React.useEffect(() => {
    let annule = false;
    fetch("/api/admin/super/impersonate", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!annule) setConsultation(d?.consultation ?? null);
      })
      .catch(() => {});
    return () => {
      annule = true;
    };
  }, []);

  if (!consultation) return null;

  async function revenir() {
    setRetour(true);
    try {
      const res = await fetch("/api/admin/super/impersonate", { method: "DELETE" });
      const data = await res.json();
      // Rechargement complet : le rôle est mémorisé côté navigateur.
      window.location.href = res.ok ? (data.redirect ?? "/admin-super") : "/admin-super";
    } catch {
      window.location.href = "/admin-super";
    }
  }

  return (
    <div className="relative z-10 grid grid-cols-[auto_minmax(0,1fr)] md:sticky md:top-0 md:flex md:flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-amber-500/40 bg-amber-500/15 px-4 py-2 text-xs backdrop-blur">
      <Eye className="h-3.5 w-3.5 shrink-0 text-amber-600" />
      <span className="min-w-0 [overflow-wrap:anywhere] md:flex-[1_1_14rem] text-amber-900 dark:text-amber-200">
        Vous consultez le compte de <strong>{consultation.compte}</strong>
        {consultation.role === "STUDENT" ? " (étudiant)" : " (Admin PRO)"} — vos
        actions sont enregistrées à ce nom.
      </span>
      <button
        type="button"
        onClick={revenir}
        disabled={retour}
        className="col-span-2 inline-flex min-h-9 max-w-full justify-self-center shrink-0 items-center gap-1.5 rounded-full bg-amber-800 px-3 py-1 font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {retour ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : (
          <LogOut className="h-3 w-3" />
        )}
        Revenir à mon compte
      </button>
    </div>
  );
}
