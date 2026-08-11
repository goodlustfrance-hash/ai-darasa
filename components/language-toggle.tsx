"use client";

import * as React from "react";
import { Check, Globe } from "lucide-react";
import { LANGS, useLang, type Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

// Deux boutons FR/EN ne tenaient plus dès la troisième langue : un menu
// s'impose, et il reste lisible quel que soit le nombre de langues.

export function LanguageToggle({ className }: { className?: string }) {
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

  return (
    <div ref={ref} className={cn("relative", className)}>
      <button
        type="button"
        onClick={() => setOuvert((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={ouvert}
        aria-label="Langue"
        className="flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs font-bold text-gray-600 shadow-sm transition-colors hover:bg-gray-50"
      >
        <Globe className="h-3.5 w-3.5" />
        {courante.short}
      </button>

      {ouvert && (
        <ul
          role="listbox"
          className="absolute right-0 z-50 mt-1.5 min-w-[150px] overflow-hidden rounded-xl border border-gray-200 bg-white py-1 shadow-lg"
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
                  "flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-gray-50",
                  l.code === lang ? "font-semibold text-[#0f1f3d]" : "text-gray-600"
                )}
              >
                <span className="w-7 shrink-0 text-[10px] font-bold text-gray-400">{l.short}</span>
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
