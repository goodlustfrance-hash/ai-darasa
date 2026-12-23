"use client";

import { useMenuMobile } from "@/components/navigation-mobile";
import { InstallButton } from "@/components/install-app";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, LogOut, Menu, X } from "lucide-react";
import { Embleme, LogoComplet } from "@/components/landing/logo-anime";
import { LanguageToggle } from "@/components/language-toggle";
import { clearLocalSession, fetchSessionUser } from "@/lib/role";
import { ADRESSE_SOCIETE, SOCIETE } from "@/lib/societe";
import "@/components/landing/darasa.css";
import "./studio.css";
import "./scenes.css";

// ============================================================
// En-tête, pied de page et coque des pages publiques.
//
// UNE seule présentation. Il y en a eu deux à la fois — l'accueil portait la
// nouvelle charte, le catalogue, le contact et les pages légales l'ancienne —
// et le site changeait de peau dès qu'on quittait la première page. Toute page
// publique passe désormais par <CoqueSite>, donc ne peut plus diverger.
//
// Les ancres pointent vers « /#… » et non « #… » : depuis la page Contact,
// une ancre nue ne mène nulle part, la section n'y est pas.
// ============================================================

const LIENS = [
  { href: "/formations", label: "Formations" },
  { href: "/#formateur", label: "Formateur virtuel" },
  { href: "/#fonctions", label: "Création" },
  { href: "/#tarifs", label: "Tarifs" },
  { href: "/contact", label: "Contact" },
];

// ------------------------------------------------------------
// Session du visiteur.
//
// « Je me connecte, je vais sur la page d'accueil, et je suis déconnecté. »
// La session n'était jamais détruite : l'accueil affichait simplement
// « Se connecter » à tout le monde, y compris à quelqu'un déjà connecté, et
// n'offrait aucun retour vers son espace.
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

/**
 * `accent` et `premium` sont acceptés pour les pages qui les passaient
 * encore ; ils n'ont plus d'effet — la couleur vient de <CoqueSite>.
 */
export function EnTeteSite(_: { accent?: string; premium?: boolean } = {}) {
  const [defile, setDefile] = React.useState(false);
  const [ouvert, setOuvert] = React.useState(false);
  useMenuMobile(ouvert, setOuvert, 980);
  const session = useSession();
  const chemin = usePathname();

  React.useEffect(() => {
    const surDefilement = () => setDefile(window.scrollY > 8);
    surDefilement();
    window.addEventListener("scroll", surDefilement, { passive: true });
    return () => window.removeEventListener("scroll", surDefilement);
  }, []);

  // Menu ouvert : Échap le ferme, le corps ne défile plus derrière lui, et la
  // tabulation reste à l'intérieur — sans quoi le clavier part se promener
  // dans une page qu'on ne voit plus.
  React.useEffect(() => {
    if (!ouvert) return;
    const origine = document.querySelector<HTMLElement>(".drs-menu-bouton");
    const menu = document.getElementById("drs-menu");
    const atteignables = () =>
      Array.from(menu?.querySelectorAll<HTMLElement>("a[href], button") ?? []);
    atteignables()[0]?.focus({ preventScroll: true });

    const surTouche = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const elements = atteignables();
      const premier = elements[0];
      const dernier = elements[elements.length - 1];
      if (e.shiftKey && document.activeElement === premier) {
        e.preventDefault();
        dernier?.focus();
      } else if (!e.shiftKey && document.activeElement === dernier) {
        e.preventDefault();
        premier?.focus();
      }
    };
    document.addEventListener("keydown", surTouche);
    return () => {
      document.removeEventListener("keydown", surTouche);
      origine?.focus({ preventScroll: true });
    };
  }, [ouvert]);

  const fermer = () => setOuvert(false);

  return (
    <header className="drs-entete" data-defile={defile || ouvert}>
      <div className="drs-shell drs-entete-rang">
        <Link href="/" className="drs-marque" aria-label="AI Darasa, accueil" onClick={fermer}>
          <Embleme className="drs-marque-embleme" />
          <span className="drs-marque-nom" data-no-translate>
            <b>AI</b> Darasa
          </span>
        </Link>

        <nav className="drs-nav" aria-label="Navigation principale">
          {LIENS.map((l) => (
            <Link key={l.href} href={l.href} aria-current={chemin === l.href ? "page" : undefined}>
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="drs-entete-actions">
          <LanguageToggle />
          {session ? (
            <>
              <Link href={espacePour(session.role)} className="drs-btn drs-btn--petit">
                <LayoutDashboard size={16} aria-hidden />
                Mon espace
              </Link>
              <button type="button" className="drs-entete-lien" onClick={seDeconnecter} aria-label="Se déconnecter" title="Se déconnecter">
                <LogOut size={17} aria-hidden />
              </button>
            </>
          ) : (
            // Invisible tant que la session n'est pas connue : la place est
            // réservée, donc la barre ne bouge pas à l'arrivée de la réponse.
            <div className="drs-entete-actions" style={{ visibility: session === undefined ? "hidden" : "visible" }}>
              <Link href="/login" className="drs-entete-lien">
                Connexion
              </Link>
              <Link href="/register" className="drs-btn drs-btn--petit">
                Créer mon académie
              </Link>
            </div>
          )}
        </div>

        <button
          type="button"
          className="drs-menu-bouton"
          aria-label={ouvert ? "Fermer le menu" : "Ouvrir le menu"}
          aria-controls="drs-menu"
          aria-expanded={ouvert}
          onClick={() => setOuvert((v) => !v)}
        >
          {ouvert ? <X size={22} aria-hidden /> : <Menu size={22} aria-hidden />}
        </button>
      </div>

      {ouvert && (
        <div className="drs-menu" id="drs-menu">
          <nav className="drs-shell" aria-label="Navigation mobile">
            {LIENS.map((l) => (
              <Link key={l.href} href={l.href} onClick={fermer}>
                {l.label}
              </Link>
            ))}
            <InstallButton />
            {session ? (
              <>
                <Link href={espacePour(session.role)} className="drs-btn" onClick={fermer}>
                  Mon espace
                </Link>
                <button type="button" onClick={seDeconnecter}>
                  Se déconnecter
                </button>
              </>
            ) : (
              <>
                <Link href="/login" onClick={fermer}>
                  Se connecter
                </Link>
                <Link href="/register" className="drs-btn" onClick={fermer}>
                  Créer mon académie
                </Link>
              </>
            )}
            <div className="drs-menu-pied">
              <span className="drs-note">Langue</span>
              <LanguageToggle />
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}

export function PiedDePageSite(_: { societe?: string; premium?: boolean } = {}) {
  return (
    <footer className="drs-pied">
      <div className="drs-shell">
        <div className="drs-pied-haut">
          <div>
            <Link href="/" className="drs-pied-marque" aria-label="AI Darasa, accueil">
              <LogoComplet />
            </Link>
            <p>Votre expertise mérite une expérience à sa hauteur. Créez votre académie, transmettez à votre façon.</p>
          </div>

          <div>
            <h3>La plateforme</h3>
            <nav aria-label="Liens de la plateforme">
              <Link href="/formations">Catalogue des formations</Link>
              <Link href="/#fonctions">Découvrir AI Darasa</Link>
              <Link href="/#tarifs">Offres & abonnements</Link>
              <Link href="/login">Mon espace</Link>
              <InstallButton />
            </nav>
          </div>

          <div>
            <h3>Aide et informations</h3>
            <nav aria-label="Informations et assistance">
              <Link href="/contact">Parlons de votre projet</Link>
              <Link href="/faq">Questions fréquentes</Link>
              <Link href="/terms">Mentions légales</Link>
              <Link href="/privacy">Confidentialité</Link>
            </nav>
          </div>
        </div>

        {/* L'éditeur du site : qui est derrière le service, et où lui écrire. */}
        <div className="drs-pied-societe">
          <address>
            <span>AI Darasa est un service édité par</span> <b data-no-translate>{SOCIETE.nom}</b>
            <br />
            <span data-no-translate>{ADRESSE_SOCIETE}</span>, {SOCIETE.pays}
          </address>
          <span>
            © {new Date().getFullYear()} {SOCIETE.nom}. Tous droits réservés.
          </span>
        </div>
      </div>
    </footer>
  );
}

/**
 * La coque de toute page publique : charte, en-tête, contenu, pied de page.
 *
 * `accent` : la couleur choisie par le Super Admin, quand il en a choisi une.
 */
export function CoqueSite({
  children,
  accent,
  className = "",
}: {
  children: React.ReactNode;
  accent?: string;
  className?: string;
}) {
  // Le fond du document, pas seulement celui de la page : sans cela, chaque
  // rebond de défilement laisse voir une autre couleur au-dessus de l'en-tête.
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
    <div
      className={`drs-site ${className}`}
      style={accent ? ({ "--drs-accent": accent } as React.CSSProperties) : undefined}
    >
      <a className="drs-saut" href="#contenu">
        Aller au contenu
      </a>
      <EnTeteSite />
      <main id="contenu">{children}</main>
      <PiedDePageSite />
    </div>
  );
}
