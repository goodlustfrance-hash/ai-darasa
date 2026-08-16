"use client";

import * as React from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Menu, X } from "lucide-react";
import { LanguageToggle } from "@/components/language-toggle";

// ============================================================
// En-tête et pied de page des pages publiques.
//
// Ils vivaient dans la page d'accueil. Les extraire sert deux fins : la
// page Contact hérite exactement de la même charte — c'est ce qui fait
// qu'un site paraît d'un seul tenant —, et le menu mobile n'existe qu'une
// fois, donc ne peut pas diverger d'une page à l'autre.
//
// Ce que corrige ce menu : sur téléphone, la navigation était simplement
// masquée (`hidden md:flex`) et « Se connecter » avec elle. Un visiteur
// déjà client n'avait AUCUN moyen d'atteindre la connexion depuis
// l'accueil — seulement « Créer un compte », qu'il possédait déjà.
//
// Les ancres pointent vers « /#… » et non « #… » : depuis la page Contact,
// une ancre nue ne mène nulle part, la section n'y est pas.
// ============================================================

const LIENS = [
  { href: "/#fonctions", label: "Fonctions" },
  { href: "/#tarifs", label: "Tarifs" },
  { href: "/contact", label: "Contact" },
];

const LIEN_NAV = "text-[13.5px] text-white/55 transition-colors hover:text-white";

export function EnTeteSite({ accent }: { accent: string }) {
  const [defile, setDefile] = React.useState(false);
  const [ouvert, setOuvert] = React.useState(false);

  React.useEffect(() => {
    const surDefilement = () => setDefile(window.scrollY > 12);
    surDefilement();
    window.addEventListener("scroll", surDefilement, { passive: true });
    return () => window.removeEventListener("scroll", surDefilement);
  }, []);

  // Échap ferme le panneau, et le corps ne défile plus derrière lui : sans
  // cela, le doigt fait glisser la page sous le menu ouvert.
  React.useEffect(() => {
    if (!ouvert) return;
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOuvert(false);
    };
    const avant = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", surTouche);
    return () => {
      document.body.style.overflow = avant;
      window.removeEventListener("keydown", surTouche);
    };
  }, [ouvert]);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-colors duration-300 ${
        defile || ouvert
          ? "border-b border-white/[0.08] bg-black/80 backdrop-blur-xl"
          : "border-b border-transparent"
      }`}
    >
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between gap-3 px-5 sm:px-6">
        {/* `min-w-0` : sans lui, le nom refusait de se comprimer et
            recouvrait le sélecteur de langue sur un écran étroit. */}
        <Link href="/" className="flex min-w-0 items-center gap-3" onClick={() => setOuvert(false)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" className="h-10 w-auto shrink-0 object-contain sm:h-12" />
          <span className="flex min-w-0 flex-col leading-none">
            <span className="truncate text-[16px] font-semibold tracking-[-0.01em] text-white sm:text-[17px]">
              AI Darasa
            </span>
            <span className="mt-1 hidden truncate text-[10.5px] font-medium uppercase tracking-[0.14em] text-white/40 min-[420px]:block">
              Intelligent Learning Platform
            </span>
          </span>
        </Link>

        {/* ---- Bureau ---- */}
        <nav className="hidden items-center gap-7 md:flex">
          {LIENS.map((l) => (
            <Link key={l.href} href={l.href} className={LIEN_NAV}>
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <LanguageToggle sombre />
          <Link href="/login" className="rounded-full px-4 py-2 text-[13.5px] text-white/60 transition-colors hover:text-white">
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

        {/* ---- Mobile ---- */}
        <button
          type="button"
          onClick={() => setOuvert((v) => !v)}
          aria-expanded={ouvert}
          aria-controls="menu-mobile"
          aria-label={ouvert ? "Fermer le menu" : "Ouvrir le menu"}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/[0.12] text-white transition-colors hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 md:hidden"
        >
          {ouvert ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      <AnimatePresence>
        {ouvert && (
          <motion.div
            id="menu-mobile"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="overflow-hidden border-t border-white/[0.08] bg-black/95 backdrop-blur-xl md:hidden"
          >
            <nav className="mx-auto flex max-w-7xl flex-col gap-1 px-5 py-4">
              {LIENS.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  onClick={() => setOuvert(false)}
                  className="rounded-xl px-3 py-3 text-[15px] text-white/70 transition-colors hover:bg-white/[0.06] hover:text-white"
                >
                  {l.label}
                </Link>
              ))}

              <div className="my-2 h-px bg-white/[0.08]" />

              <div className="flex items-center justify-between gap-3 px-3 py-1">
                <span className="text-[13px] text-white/40">Langue</span>
                <LanguageToggle sombre />
              </div>

              <Link
                href="/login"
                onClick={() => setOuvert(false)}
                className="mt-2 rounded-full border border-white/[0.12] px-4 py-3 text-center text-[15px] font-medium text-white/80 transition-colors hover:bg-white/[0.06] hover:text-white"
              >
                Se connecter
              </Link>
              <Link
                href="/register"
                onClick={() => setOuvert(false)}
                className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-3 text-[15px] font-semibold text-white"
                style={{ background: accent }}
              >
                Créer un compte
                <ArrowRight className="h-4 w-4" />
              </Link>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

export function PiedDePageSite({ societe = "AI Darasa" }: { societe?: string }) {
  return (
    <footer className="border-t border-white/[0.08] bg-black py-12">
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-6 px-6 text-[13px] text-white/40 md:flex-row md:justify-between">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" className="h-10 w-auto object-contain opacity-80" />
          <span className="flex flex-col leading-none">
            <span className="font-medium text-white/70">{societe}</span>
            <span className="mt-1 text-[10px] uppercase tracking-[0.14em] text-white/30">
              Intelligent Learning Platform
            </span>
          </span>
        </div>

        <nav className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
          <Link href="/#fonctions" className="transition-colors hover:text-white">Fonctions</Link>
          <Link href="/#tarifs" className="transition-colors hover:text-white">Tarifs</Link>
          <Link href="/contact" className="transition-colors hover:text-white">Contact</Link>
          <Link href="/faq" className="transition-colors hover:text-white">FAQ</Link>
          <Link href="/login" className="transition-colors hover:text-white">Connexion</Link>
          <Link href="/terms" className="transition-colors hover:text-white">Conditions</Link>
          <Link href="/privacy" className="transition-colors hover:text-white">Confidentialité</Link>
        </nav>

        <span>© {new Date().getFullYear()} {societe}</span>
      </div>
    </footer>
  );
}
