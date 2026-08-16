"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BlockRenderer } from "@/components/block-renderer";
import type { PageBlock } from "@/lib/site-pages";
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
  { href: "/contact", label: "Contact" },
];

/**
 * Les cinq emplacements où le Super Admin peut poser ses propres blocs,
 * dans l'ordre de la page. Ils ne s'affichent que s'ils contiennent quelque
 * chose : une zone vide ne doit pas creuser un trou dans la mise en page.
 */
const ZONES = [
  "homepage-before-hero",
  "homepage-top",
  "homepage-after-courses",
  "homepage-after-builder",
  "homepage",
] as const;

type Zone = (typeof ZONES)[number];

const LIEN_NAV = "text-[13.5px] text-white/55 transition-colors hover:text-white";

function ZoneBlocs({ blocs }: { blocs: PageBlock[] }) {
  if (!blocs.length) return null;
  return (
    <section className="bg-black py-14">
      {/* `prose-invert` : les blocs sont composés pour un fond clair — c'est
          la seule partie de la page dont le contenu n'est pas de moi. Sans
          cette inversion, un texte noir sur fond noir. */}
      <div className="prose prose-invert mx-auto max-w-3xl px-6">
        <BlockRenderer blocks={blocs} />
      </div>
    </section>
  );
}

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

  // Blocs libres des cinq zones. Un seul appel réseau les rapporte tous —
  // cinq requêtes pour cinq emplacements dont la plupart sont vides serait
  // du gaspillage sur la page la plus visitée du site.
  const [blocs, setBlocs] = React.useState<Partial<Record<Zone, PageBlock[]>>>({});

  React.useEffect(() => {
    let vivant = true;
    fetch("/api/public/pages", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (!vivant) return;
        const pages = (data?.pages ?? {}) as Record<string, { blocks?: PageBlock[] }>;
        const trouves: Partial<Record<Zone, PageBlock[]>> = {};
        for (const zone of ZONES) {
          const b = pages[zone]?.blocks;
          if (Array.isArray(b) && b.length) trouves[zone] = b;
        }
        setBlocs(trouves);
      })
      .catch(() => {});
    return () => {
      vivant = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-black text-white antialiased">
      <EnTete accent={accent} />

      <main>
        <ZoneBlocs blocs={blocs["homepage-before-hero"] ?? []} />

        <Hero
          accent={accent}
          titre="Transformez n'importe quel document en formation complète."
          description="AI Darasa rédige le cours, le met en voix, écrit les quiz et délivre les certificats. Vous gardez la main sur le fond, la marque et les tarifs."
        />

        <ZoneBlocs blocs={blocs["homepage-top"] ?? []} />
        {sections.features && <Bento />}
        <ZoneBlocs blocs={blocs["homepage-after-courses"] ?? []} />
        <Tarifs accent={accent} />
        <ZoneBlocs blocs={blocs["homepage-after-builder"] ?? []} />
        {sections.cta && <CtaFinal />}
        <ZoneBlocs blocs={blocs["homepage"] ?? []} />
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
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-6">
        <Link href="/" className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" className="h-11 w-auto object-contain sm:h-12" />
          <span className="flex flex-col leading-none">
            <span className="text-[17px] font-semibold tracking-[-0.01em]">AI Darasa</span>
            {/* La signature disparaît sous 400 px : à cette largeur elle
                pousse les boutons de droite hors de l'écran. */}
            <span className="mt-1 hidden text-[10.5px] font-medium uppercase tracking-[0.14em] text-white/40 min-[400px]:block">
              Intelligent Learning Platform
            </span>
          </span>
        </Link>

        <nav className="hidden items-center gap-7 md:flex">
          {LIENS.map((l) =>
            l.href.startsWith("#") ? (
              <a key={l.href} href={l.href} className={LIEN_NAV}>
                {l.label}
              </a>
            ) : (
              <Link key={l.href} href={l.href} className={LIEN_NAV}>
                {l.label}
              </Link>
            )
          )}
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
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" className="h-10 w-auto object-contain opacity-80" />
          <span className="flex flex-col leading-none">
            <span className="font-medium text-white/70">AI Darasa</span>
            <span className="mt-1 text-[10px] uppercase tracking-[0.14em] text-white/30">
              Intelligent Learning Platform
            </span>
          </span>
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
