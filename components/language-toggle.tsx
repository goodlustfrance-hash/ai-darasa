"use client";

import * as React from "react";
import { useLang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function LanguageToggle({ className }: { className?: string }) {
  const { lang, setLang } = useLang();
  return (
    <div className={cn("flex overflow-hidden rounded-full border border-gray-200 bg-white text-xs font-bold shadow-sm", className)}>
      <button
        type="button"
        onClick={() => setLang("fr")}
        className={cn(
          "px-3 py-1.5 transition-colors",
          lang === "fr" ? "bg-[#0f1f3d] text-white" : "text-gray-500 hover:bg-gray-50"
        )}
      >
        FR
      </button>
      <button
        type="button"
        onClick={() => setLang("en")}
        className={cn(
          "px-3 py-1.5 transition-colors",
          lang === "en" ? "bg-[#0f1f3d] text-white" : "text-gray-500 hover:bg-gray-50"
        )}
      >
        EN
      </button>
    </div>
  );
}
