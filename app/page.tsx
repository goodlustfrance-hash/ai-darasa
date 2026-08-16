"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { LanguageToggle } from "@/components/language-toggle";
import { Bento } from "@/components/landing/bento";
import { CtaFinal } from "@/components/landing/cta-final";
import { Hero } from "@/components/landing/hero";
import { Tarifs } from "@/components/landing/tarifs";
import {
  DEFAULT_SETTINGS,
  fetchHomepageSettings,
  loadHomepageSettings,
  type HomepageSettings,
} from "@/lib/homepage-settings";

// ============================================================
// Page d'accueil.
//
// Sombre en toutes circonstances, indépendamment du thème choisi ailleurs
// sur le site : le noir absolu et les lueurs colorées n'ont pas d'équivalent
// clair qui tienne debout. C'est le parti pris des vitrines de ce niveau —
// le tableau de bord, lui, garde son bouton clair/sombre.
//
// Deux réglages du Super Admin survivent et sont respectés ici :
//   • la couleur d'accent, qui pilote les boutons et la formule vedette ;
//   • les sections à afficher.
// Les réglages propres à l'ancien héros (image de fond, dégradé, police,
// échelle du titre) n'ont plus d'objet : le héros est désormais un dégradé
// animé et une scène 3D.
// ============================================================

const LIENS = [
  { href: "#fonctions", label: "Fonctions" },
  { href: "#tarifs", label: "Tarifs" },
];

export default function Accueil() {
  const [reglages, setReglages] = React.useState<HomepageSettings>(DEFAULT_SETTINGS);

  React.useEffect(() => {
    // Le cache local évite que la page s'affiche d'abord avec la couleur
    // par défaut avant de sauter sur la vraie ; la version distante fait
    // ensuite autorité.
    setReglages(loadHomepageSettings());
    fetchHomepageSettings().then(setReglages).catch(() => {});
  }, []);

  // Le fond de la page enveloppe le contenu, mais pas la zone que le
  // navigateur peint au-delà — celle qu'on découvre en tirant sur la page.
  // Le document restait blanc : sur un portable, chaque rebond de
  // défilement faisait un éclair blanc au bas d'une page noire.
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

  const accent = reglages.accentColor || DEFAULT_SETTINGS.accentColor;
  const sections = reglages.sections ?? DEFAULT_SETTINGS.sections;

  return (
    <div className="min-h-screen bg-black text-white antialiased">
      <EnTete accent={accent} />

      <main>
        <Hero
          accent={accent}
          titre="Transformez n'importe quel document en formation complète."
          description="AI Darasa rédige le cours, le met en voix, écrit les quiz et délivre les certificats. Vous gardez la main sur le fond, la marque et les tarifs."
        />

        {sections.features && <Bento />}
        <Tarifs accent={accent} />
        {sections.cta && <CtaFinal />}
      </main>

      <PiedDePage />
    </div>
  );
}

// ------------------------------------------------------------

function EnTete({ accent }: { accent: string }) {
  const [defile, setDefile] = React.useState(false);

  React.useEffect(() => {
    const surDefilement = () => setDefile(window.scrollY > 12);
    surDefilement();
    window.addEventListener("scroll", surDefilement, { passive: true });
    return () => window.removeEventListener("scroll", surDefilement);
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-colors duration-300 ${
        defile ? "border-b border-white/[0.08] bg-black/70 backdrop-blur-xl" : "border-b border-transparent"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
        <Link href="/" className="flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" className="h-8 w-auto object-contain" />
          <span className="text-[15px] font-semibold tracking-[-0.01em]">AI Darasa</span>
        </Link>

        <nav className="hidden items-center gap-7 md:flex">
          {LIENS.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="text-[13.5px] text-white/55 transition-colors hover:text-white"
            >
              {l.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <LanguageToggle />
          <Link
            href="/login"
            className="hidden rounded-full px-4 py-2 text-[13.5px] text-white/60 transition-colors hover:text-white sm:block"
          >
            Se connecter
          </Link>
          <Link
            href="/register"
            className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13.5px] font-semibold text-white transition-transform hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
            style={{ background: accent }}
          >
            Créer un compte
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </header>
  );
}

function PiedDePage() {
  return (
    <footer className="border-t border-white/[0.08] bg-black py-12">
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-6 px-6 text-[13px] text-white/40 md:flex-row md:justify-between">
        <div className="flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" className="h-7 w-auto object-contain opacity-80" />
          <span className="font-medium text-white/70">AI Darasa</span>
        </div>

        <nav className="flex flex-wrap items-center justify-center gap-6">
          <a href="#fonctions" className="transition-colors hover:text-white">Fonctions</a>
          <a href="#tarifs" className="transition-colors hover:text-white">Tarifs</a>
          <Link href="/contact" className="transition-colors hover:text-white">Contact</Link>
          <Link href="/faq" className="transition-colors hover:text-white">FAQ</Link>
          <Link href="/terms" className="transition-colors hover:text-white">Conditions</Link>
          <Link href="/privacy" className="transition-colors hover:text-white">Confidentialité</Link>
        </nav>

        <span>© {new Date().getFullYear()} AI Darasa</span>
      </div>
    </footer>
  );
}
