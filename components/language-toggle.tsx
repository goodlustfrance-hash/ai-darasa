"use client";

import * as React from "react";
import { Check, Globe } from "lucide-react";
import { LANGS, useLang, type Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

// Deux boutons FR/EN ne tenaient plus dès la troisième langue : un menu
// s'impose, et il reste lisible quel que soit le nombre de langues.

/**
 *  : variante pour les pages publiques à fond noir.
 *
 * Ajoutée en option plutôt qu'imposée : ce sélecteur sert aussi dans le
 * tableau de bord, sur fond clair, où la pastille blanche est correcte. Sur
 * l'accueil en revanche, elle formait une grosse tache blanche au milieu de
 * l'en-tête.
 */
export function LanguageToggle({
  className,
  sombre = false,
}: {
  className?: string;
  sombre?: boolean;
}) {
  const { lang, setLang } = useLang();
  const [ouvert, setOuvert] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!ouvert) return;
    function dehors(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOuvert(false);
    }
    document.addEventListener("mousedown", dehors);
    return () => document.removeEventListener("mousedown", dehors);
  }, [ouvert]);

  const courante = LANGS.find((l) => l.code === lang) ?? LANGS[0];

  // `data-no-translate` : le sélecteur de langue ne se traduit JAMAIS.
  //
  // Un menu de langues s'écrit dans les langues qu'il propose — c'est sa
  // seule raison d'être. Un anglophone y cherche « English », pas « Anglais ».
  // Traduit, il devenait inutilisable : en espagnol, la ligne du français
  // affichait « ES Francés », avec le code de la MAUVAISE langue, parce que
  // « FR » avait été soumis à la traduction automatique comme une phrase
  // ordinaire et en était revenu changé en « ES ».
  return (
    <div ref={ref} data-no-translate className={cn("relative", className)}>
      <button
        type="button"
        onClick={() => setOuvert((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={ouvert}
        aria-label="Langue"
        className={cn(
          "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors",
          sombre
            ? "border-white/[0.12] bg-white/[0.05] text-white/70 hover:bg-white/[0.10] hover:text-white"
            : "border-gray-200 bg-white text-gray-600 shadow-sm hover:bg-gray-50"
        )}
      >
        <Globe className="h-3.5 w-3.5" />
        {courante.short}
      </button>

      {ouvert && (
        <ul
          role="listbox"
          className={cn(
            "absolute right-0 z-50 mt-1.5 min-w-[150px] overflow-hidden rounded-xl border py-1 shadow-lg",
            sombre ? "border-white/[0.10] bg-[#0b0b0f]" : "border-gray-200 bg-white"
          )}
        >
          {LANGS.map((l) => (
            <li key={l.code}>
              <button
                type="button"
                role="option"
                aria-selected={l.code === lang}
                onClick={() => {
                  setLang(l.code as Lang);
                  setOuvert(false);
                }}
                className={cn(
                  "flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors",
                  sombre ? "hover:bg-white/[0.07]" : "hover:bg-gray-50",
                  l.code === lang
                    ? sombre ? "font-semibold text-white" : "font-semibold text-[#0f1f3d]"
                    : sombre ? "text-white/60" : "text-gray-600"
                )}
              >
                <span className={cn("w-7 shrink-0 text-[10px] font-bold", sombre ? "text-white/35" : "text-gray-400")}>{l.short}</span>
                <span className="flex-1" dir={l.dir}>{l.label}</span>
                {l.code === lang && <Check className="h-3.5 w-3.5 text-emerald-500" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
