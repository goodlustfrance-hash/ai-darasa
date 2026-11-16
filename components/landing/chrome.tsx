"use client";

import * as React from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ArrowUpRight, Globe2, LayoutDashboard, LogOut, Menu, X } from "lucide-react";
import { Embleme, LogoComplet } from "@/components/landing/logo-anime";
import { LanguageToggle } from "@/components/language-toggle";
import { clearLocalSession, fetchSessionUser } from "@/lib/role";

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
  { href: "/formations", label: "Formations" },
  { href: "/#fonctions", label: "Fonctions" },
  { href: "/#tarifs", label: "Tarifs" },
  { href: "/contact", label: "Contact" },
];

const LIEN_NAV = "text-[13.5px] text-white/55 transition-colors hover:text-white";

// ------------------------------------------------------------
// Session du visiteur.
//
// « Je me connecte, je vais sur la page d'accueil, et je suis déconnecté. »
// La session n'était en réalité jamais détruite — aucun chemin du code ne
// touche au cookie depuis cette page. Ce que voyait l'utilisateur était
// pire qu'un bug de session : l'accueil affichait TOUJOURS « Se connecter »
// et « Créer un compte », y compris à quelqu'un déjà connecté, et
// n'offrait aucun retour vers son espace.
//
// Le geste qui déclenche tout est ordinaire : dans le tableau de bord, le
// logo de la barre latérale pointe vers « / ». On clique dessus comme on
// clique sur un logo, on arrive sur une page qui vous traite en inconnu, et
// on en conclut — raisonnablement — qu'on a été déconnecté.
//
// `undefined` = on ne sait pas encore. Cet état compte : afficher
// « Se connecter » puis le remplacer serait un clignotement, et afficher
// du vide déplacerait la barre à l'arrivée de la réponse.
// ------------------------------------------------------------

type Role = "SUPER_ADMIN" | "PRO_ADMIN" | "STUDENT";
type Session = { role: Role; name: string } | null;

/** Espace d'accueil correspondant au rôle. */
function espacePour(role: Role): string {
  if (role === "SUPER_ADMIN") return "/admin-super";
  if (role === "PRO_ADMIN") return "/admin-pro";
  return "/student";
}

function useSession(): Session | undefined {
  const [session, setSession] = React.useState<Session | undefined>(undefined);

  React.useEffect(() => {
    let vivant = true;
    // Requête partagée avec le reste de la page : la même réponse sert au
    // menu du tableau de bord et à la marque blanche.
    fetchSessionUser()
      .then((u) => {
        if (!vivant) return;
        const r = u?.role;
        setSession(
          r === "SUPER_ADMIN" || r === "PRO_ADMIN" || r === "STUDENT"
            ? { role: r, name: u?.name ?? "" }
            : null
        );
      })
      .catch(() => {
        // Hors ligne ou mode démonstration : on retombe sur l'état visiteur.
        if (vivant) setSession(null);
      });
    return () => {
      vivant = false;
    };
  }, []);

  return session;
}

async function seDeconnecter() {
  try {
    await fetch("/api/auth/logout", { method: "POST" });
  } catch {}
  // Même purge que depuis le tableau de bord : rôle et organisation active
  // survivraient sinon au changement de compte.
  clearLocalSession();
  window.location.assign("/");
}

export function EnTeteSite({ accent, premium = false }: { accent: string; premium?: boolean }) {
  const [defile, setDefile] = React.useState(false);
  const [ouvert, setOuvert] = React.useState(false);
  const session = useSession();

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

  React.useEffect(() => {
    if (!premium || !ouvert) return;
    const trigger = document.activeElement as HTMLElement | null;
    const menu = document.getElementById("pd-menu");
    const focusable = () => Array.from(menu?.querySelectorAll<HTMLElement>('a[href], button, select, [tabindex="0"]') ?? []);
    focusable()[0]?.focus();
    const trapFocus = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const items = focusable();
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    };
    document.addEventListener("keydown", trapFocus);
    return () => { document.removeEventListener("keydown", trapFocus); trigger?.focus(); };
  }, [premium, ouvert]);

  if (premium) {
    // « Formations » en tête : c'est le seul lien de ce menu qui s'adresse à
    // l'apprenant. Il figurait dans l'en-tête du site précédent et dans le
    // menu mobile de celui-ci, mais pas dans sa barre sur ordinateur — où le
    // catalogue ne restait joignable que par le pied de page.
    const links = [{ href: "/formations", label: "Formations" }, { href: "/#experience", label: "La plateforme" }, { href: "/#fonctions", label: "Pourquoi AI Darasa" }, { href: "/#tarifs", label: "Les offres" }, { href: "/contact", label: "Contact" }];
    return <header className="pd-header">
      <div className="pd-header-inner pd-shell">
        <Link href="/" className="pd-wordmark" aria-label="AI Darasa, accueil" onClick={() => setOuvert(false)}><span className="pd-wordmark-icon"><Embleme className="pd-embleme" /></span><strong>ai<span>darasa</span><span style={{ color: accent }}>.</span></strong></Link>
        <nav className="pd-header-nav" aria-label="Navigation principale">{links.map(l => <Link key={l.href} href={l.href}>{l.label}</Link>)}</nav>
        <div className="pd-header-actions"><LanguageToggle sombre />
          {session ? <><Link href={espacePour(session.role)} className="pd-button pd-button-primary">Mon espace <LayoutDashboard size={14} /></Link><button type="button" className="pd-login-link" onClick={seDeconnecter} title="Se déconnecter"><LogOut size={15} /></button></> : <div className="pd-header-actions" style={{ visibility: session === undefined ? "hidden" : "visible" }}><Link href="/login" className="pd-login-link">Connexion</Link><Link href="/register" className="pd-button pd-button-primary">Créer mon académie <ArrowUpRight size={14} /></Link></div>}
        </div>
        <button className="pd-menu-button" type="button" aria-label={ouvert ? "Fermer le menu" : "Ouvrir le menu"} aria-controls="pd-menu" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)}>{ouvert ? <X size={21} /> : <Menu size={21} />}</button>
      </div>
      {ouvert && <div className="pd-mobile-menu" id="pd-menu"><nav aria-label="Navigation mobile">{links.map(l => <Link key={l.href} href={l.href} onClick={() => setOuvert(false)}>{l.label}</Link>)}{session ? <><Link className="pd-button pd-button-primary" href={espacePour(session.role)} onClick={() => setOuvert(false)}>Mon espace <ArrowUpRight size={16} /></Link><button type="button" onClick={seDeconnecter}>Se déconnecter</button></> : <><Link href="/login" onClick={() => setOuvert(false)}>Se connecter</Link><Link className="pd-button pd-button-primary" href="/register" onClick={() => setOuvert(false)}>Créer mon académie <ArrowUpRight size={16} /></Link></>}<LanguageToggle sombre className="pd-mobile-language" /></nav></div>}
    </header>;
  }

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-colors duration-300 ${
        defile || ouvert
          ? "border-b border-white/[0.08] bg-black/80 backdrop-blur-xl"
          : "border-b border-transparent"
      }`}
    >
      <div className="mx-auto flex h-24 max-w-7xl items-center justify-between gap-3 px-5 sm:px-6 lg:h-28">
        {/* `min-w-0` : sans lui, le nom refusait de se comprimer et
            recouvrait le sélecteur de langue sur un écran étroit. */}
        <Link href="/" className="flex min-w-0 items-center gap-3" onClick={() => setOuvert(false)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.png"
            alt=""
            className="h-14 w-auto shrink-0 object-contain sm:h-16 lg:h-[4.75rem]"
          />
          <span className="flex min-w-0 flex-col leading-none">
            <span className="truncate text-[17px] font-semibold tracking-[-0.01em] text-white sm:text-[19px] lg:text-[21px]">
              AI Darasa
            </span>
            <span className="mt-1.5 hidden truncate text-[10.5px] font-medium uppercase tracking-[0.14em] text-white/40 min-[420px]:block lg:text-[11.5px]">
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

          {session ? (
            <>
              <Link
                href={espacePour(session.role)}
                className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13.5px] font-semibold text-white transition-transform hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
                style={{ background: accent }}
              >
                <LayoutDashboard className="h-3.5 w-3.5" />
                Mon espace
              </Link>
              <button
                type="button"
                onClick={seDeconnecter}
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-[13.5px] text-white/55 transition-colors hover:text-white"
                title={session.name ? `Connecté en tant que ${session.name}` : undefined}
              >
                <LogOut className="h-3.5 w-3.5" />
                Se déconnecter
              </button>
            </>
          ) : (
            // `invisible` tant que la session n'est pas connue : la place est
            // réservée, donc la barre ne bouge pas à l'arrivée de la réponse,
            // et personne ne voit « Se connecter » clignoter avant d'être
            // remplacé par son propre nom.
            <div className={session === undefined ? "invisible flex items-center gap-2" : "flex items-center gap-2"}>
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
          )}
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

              {session ? (
                <>
                  <Link
                    href={espacePour(session.role)}
                    onClick={() => setOuvert(false)}
                    className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-3 text-[15px] font-semibold text-white"
                    style={{ background: accent }}
                  >
                    <LayoutDashboard className="h-4 w-4" />
                    Mon espace
                  </Link>
                  <button
                    type="button"
                    onClick={seDeconnecter}
                    className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-full border border-white/[0.12] px-4 py-3 text-[15px] font-medium text-white/80 transition-colors hover:bg-white/[0.06] hover:text-white"
                  >
                    <LogOut className="h-4 w-4" />
                    Se déconnecter
                  </button>
                </>
              ) : (
                <>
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
                </>
              )}
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

export function PiedDePageSite({ societe = "AI Darasa", premium = false }: { societe?: string; premium?: boolean }) {
  if (premium) return <footer className="pd-footer"><div className="pd-shell"><div className="pd-footer-top"><div className="pd-footer-brand"><Link href="/" className="pd-logo-plaque" aria-label="AI Darasa, accueil"><LogoComplet /></Link><p>Votre expertise mérite une expérience à sa hauteur. Créez votre académie, transmettez à votre façon.</p></div><div className="pd-footer-nav"><span>LA PLATEFORME</span><nav aria-label="Liens de la plateforme"><Link href="/#experience">Découvrir AI Darasa</Link><Link href="/formations">Catalogue des formations</Link><Link href="/#tarifs">Offres & abonnements</Link><Link href="/login">Mon espace</Link></nav></div><div className="pd-footer-nav"><span>AVANÇONS ENSEMBLE</span><nav aria-label="Informations et assistance"><Link href="/contact">Parlons de votre projet</Link><Link href="/faq">Questions fréquentes</Link><Link href="/terms">Mentions légales</Link><Link href="/privacy">Confidentialité</Link></nav></div></div><div className="pd-footer-bottom"><span>© {new Date().getFullYear()} {societe}. Tous droits réservés.</span><span>LE SAVOIR N’A PAS DE FRONTIÈRES. <Globe2 size={12} /></span></div></div></footer>;
  return (
    <footer className="border-t border-white/[0.08] bg-black py-12">
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-6 px-6 text-[13px] text-white/40 md:flex-row md:justify-between">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" className="h-16 w-auto object-contain opacity-90 sm:h-20" />
          <span className="flex flex-col leading-none">
            <span className="text-[15px] font-medium text-white/70">{societe}</span>
            <span className="mt-1.5 text-[10.5px] uppercase tracking-[0.14em] text-white/30">
              Intelligent Learning Platform
            </span>
          </span>
        </div>

        <nav className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
          <Link href="/formations" className="transition-colors hover:text-white">Formations</Link>
          <Link href="/#fonctions" className="transition-colors hover:text-white">Fonctions</Link>
          <Link href="/#tarifs" className="transition-colors hover:text-white">Tarifs</Link>
          <Link href="/contact" className="transition-colors hover:text-white">Contact</Link>
          <Link href="/faq" className="transition-colors hover:text-white">FAQ</Link>
          <Link href="/login" className="transition-colors hover:text-white">Connexion</Link>
          <Link href="/terms" className="transition-colors hover:text-white">Mentions légales</Link>
          <Link href="/privacy" className="transition-colors hover:text-white">Confidentialité</Link>
        </nav>

        <span>© {new Date().getFullYear()} {societe}</span>
      </div>
    </footer>
  );
}
