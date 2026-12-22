"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Embleme } from "@/components/landing/logo-anime";
import { LanguageToggle } from "@/components/language-toggle";
import "@/components/landing/darasa.css";
import "@/components/landing/studio.css";
import "@/components/landing/scenes.css";

// ============================================================
// Coque des pages de connexion et d'inscription.
//
// La même charte que le site public, dont elles sont la suite immédiate :
// fond ivoire, photographie, en-tête réduit à la marque. Pas de
// menu — quelqu'un qui remplit un formulaire n'a besoin que d'une sortie.
//
// Les champs et les boutons du formulaire viennent de la bibliothèque du
// tableau de bord, qui lit ses couleurs dans les variables du thème clair :
// ils s'accordent au fond sans qu'on ait rien à forcer.
// ============================================================

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  // Le fond du document, pas seulement celui de la page : sans cela, chaque
  // rebond de défilement laisse voir une autre couleur.
  React.useEffect(() => {
    const html = document.documentElement;
    const { body } = document;
    const avant = { html: html.style.backgroundColor, body: body.style.backgroundColor };
    html.style.backgroundColor = "#f8f6f0";
    body.style.backgroundColor = "#f8f6f0";
    return () => {
      html.style.backgroundColor = avant.html;
      body.style.backgroundColor = avant.body;
    };
  }, []);

  return (
    <div className="drs-site drs-auth flex min-h-screen flex-col">
      <header className="drs-shell drs-entete-rang">
        <Link href="/" className="drs-marque" aria-label="AI Darasa, accueil">
          <Embleme className="drs-marque-embleme" />
          <span className="drs-marque-nom" data-no-translate>
            <b>AI</b> Darasa
          </span>
        </Link>

        <div className="flex items-center gap-2">
          <LanguageToggle />
          <Link href="/" className="drs-entete-lien inline-flex items-center gap-1.5">
            <ArrowLeft size={17} aria-hidden />
            <span className="hidden sm:inline">Accueil</span>
          </Link>
        </div>
      </header>

      <main className="studio-acces drs-shell">
        <div className="studio-acces-image" aria-hidden><img src="/images/premium/toque.webp" alt="" /></div>
        <div className="flex justify-center py-10">{children}</div>
      </main>
    </div>
  );
}
