"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { DegradeOrganique } from "@/components/landing/mesh-gradient";

// ============================================================
// Coque des pages de connexion et d'inscription.
//
// Sombre en toutes circonstances, comme la page d'accueil dont elles sont
// la suite immédiate. Le sélecteur clair/sombre a été retiré d'ici : il
// n'aurait plus rien à commuter, et un bouton qui ne fait rien est pire
// qu'un bouton absent. Il reste dans le tableau de bord, où le mode clair
// a un sens — on y passe des heures.
//
// La classe `dark` posée ici n'est pas décorative : les champs, les
// libellés et les boutons viennent d'une bibliothèque qui lit ses couleurs
// dans des variables CSS définies sous `.dark`. Sans elle, on aurait un
// formulaire blanc au milieu d'une page noire. Elle est locale, donc elle
// ne touche pas au thème choisi par la personne pour son tableau de bord.
// ============================================================

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  // Le fond du document, pas seulement celui de la page : sans cela, chaque
  // rebond de défilement fait un éclair blanc en bas d'une page noire.
  React.useEffect(() => {
    const html = document.documentElement;
    const { body } = document;
    const avant = { html: html.style.backgroundColor, body: body.style.backgroundColor };
    html.style.backgroundColor = "#000";
    body.style.backgroundColor = "#000";
    return () => {
      html.style.backgroundColor = avant.html;
      body.style.backgroundColor = avant.body;
    };
  }, []);

  return (
    <div className="dark relative isolate flex min-h-screen flex-col overflow-hidden bg-black text-white">
      <DegradeOrganique intensite={0.6} />

      <header className="relative mx-auto flex h-24 w-full max-w-7xl items-center justify-between gap-3 px-5 sm:h-28 sm:px-6">
        <Link href="/" className="flex min-w-0 items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.png"
            alt="AI Darasa"
            className="h-14 w-auto shrink-0 object-contain sm:h-16 lg:h-[4.75rem]"
          />
          <span className="flex min-w-0 flex-col leading-none">
            <span className="truncate text-[17px] font-semibold tracking-[-0.01em] text-white sm:text-[19px]">
              AI Darasa
            </span>
            <span className="mt-1.5 hidden truncate text-[10.5px] font-medium uppercase tracking-[0.14em] text-white/40 min-[420px]:block">
              Intelligent Learning Platform
            </span>
          </span>
        </Link>

        <Link
          href="/"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/[0.12] px-3.5 py-2 text-[13px] text-white/60 transition-colors hover:bg-white/[0.06] hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Accueil</span>
        </Link>
      </header>

      <main className="relative flex flex-1 items-center justify-center px-4 py-10">
        {children}
      </main>
    </div>
  );
}
