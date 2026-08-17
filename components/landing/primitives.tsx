"use client";

import * as React from "react";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type Variants,
} from "framer-motion";
import { useTraduction } from "@/lib/auto-translate";
import { cn } from "@/lib/utils";

// ============================================================
// Briques d'animation de la page d'accueil.
//
// Elles vivent à part parce qu'elles servent dans les quatre sections :
// factoriser évite quatre définitions divergentes du même ressort, et
// surtout quatre endroits où oublier `prefers-reduced-motion`.
//
// Ce réglage système n'est pas une préférence esthétique : il est coché par
// des personnes que le mouvement rend malades.
//
// Mais « sans mouvement » ne veut pas dire « sans vie ». Ce qui rend malade,
// c'est le DÉPLACEMENT — un objet qui traverse l'écran, tourne, ou remonte
// plus vite que la page. Un changement d'opacité ne déplace rien : l'œil
// n'a aucun trajet à suivre, et les recommandations d'accessibilité le
// tolèrent explicitement.
//
// La règle appliquée partout est donc : les fondus restent, les trajets
// partent. Une page qui n'anime plus rien du tout a l'air cassée, et
// c'était le cas — sur un portable où Windows avait coupé les effets
// d'animation, l'accueil était entièrement figé.
// ============================================================

/** Ressort commun : doux, sans rebond parasite. */
export const RESSORT = { type: "spring" as const, stiffness: 50, damping: 18 };

// ------------------------------------------------------------
// Apparition au défilement
// ------------------------------------------------------------

export function Reveal({
  children,
  delay = 0,
  className,
  y = 20,
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
  y?: number;
}) {
  const sansMouvement = useReducedMotion();

  return (
    <motion.div
      className={className}
      // Le fondu a lieu dans les deux cas. Seule la remontée disparaît :
      // c'est elle, et elle seule, qui pose problème.
      initial={{ opacity: 0, y: sansMouvement ? 0 : y }}
      whileInView={{ opacity: 1, y: 0 }}
      // `once` : sans lui, remonter la page rejoue toute l'animation et
      // la lecture devient une fête foraine.
      viewport={{ once: true, margin: "-80px" }}
      transition={
        sansMouvement
          ? { duration: 0.55, ease: "easeOut", delay: delay * 0.6 }
          : { ...RESSORT, delay }
      }
    >
      {children}
    </motion.div>
  );
}

// ------------------------------------------------------------
// Titre révélé mot à mot
// ------------------------------------------------------------

const CONTENEUR_MOTS: Variants = {
  cache: {},
  visible: { transition: { staggerChildren: 0.06 } },
};

const MOT: Variants = {
  cache: { opacity: 0, y: "0.35em" },
  visible: { opacity: 1, y: 0, transition: { ...RESSORT, stiffness: 90 } },
};

/**
 * Révèle un titre mot par mot.
 *
 * Le découpage se fait sur les mots et non sur les lettres : à la taille
 * d'un H1, une révélation lettre à lettre sur une phrase française —
 * accents et mots longs compris — dure trop et se lit mal. Chaque mot
 * garde son espace insécable pour que le retour à la ligne reste naturel.
 *
 * ⚠️ On traduit AVANT de découper, et le titre porte `data-no-translate`.
 *
 * Chaque mot occupe son propre nœud de texte. Le traducteur automatique, qui
 * travaille sur le DOM, y voyait donc autant de phrases que de mots et les
 * traduisait une à une. Le titre se remontait dans le désordre : « Transformez
 * n'importe quel document en formation complète. » devenait « Transform any
 * single document into a training complete course. » L'ordre des mots change
 * d'une langue à l'autre — aucun recollage après coup ne peut le rattraper.
 *
 * Ce sont les sept plus grands titres du site public : accueil, appel final,
 * vitrine, catalogue, contact, FAQ et pages légales.
 */
export function TitreRevele({
  texte,
  className,
  as: Balise = "h1",
}: {
  texte: string;
  className?: string;
  as?: "h1" | "h2";
}) {
  const sansMouvement = useReducedMotion();
  const traduire = useTraduction();
  const affiche = traduire(texte);
  const mots = affiche.split(" ");

  // Sans mouvement, le titre ne se construit plus mot à mot — mais il
  // n'apparaît pas non plus d'un bloc, déjà là avant qu'on ait regardé.
  // Il monte en lumière : c'est le premier élément vu de la page, et son
  // arrivée donne le ton du reste.
  if (sansMouvement) {
    const BaliseAnimee = Balise === "h2" ? motion.h2 : motion.h1;
    return (
      <BaliseAnimee
        className={className}
        data-no-translate
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.7, ease: "easeOut" }}
      >
        {affiche}
      </BaliseAnimee>
    );
  }

  return (
    <Balise className={className} data-no-translate>
      <motion.span
        initial="cache"
        animate="visible"
        variants={CONTENEUR_MOTS}
        // `inline` et non `block` : le titre doit continuer à se répartir
        // sur plusieurs lignes comme du texte ordinaire.
        style={{ display: "inline" }}
      >
        {mots.map((mot, i) => (
          <motion.span
            key={`${mot}-${i}`}
            variants={MOT}
            style={{ display: "inline-block", whiteSpace: "pre" }}
          >
            {mot}
            {i < mots.length - 1 ? " " : ""}
          </motion.span>
        ))}
      </motion.span>
    </Balise>
  );
}

// ------------------------------------------------------------
// Bouton magnétique
// ------------------------------------------------------------

/**
 * Bouton dont le contenu est légèrement attiré par le curseur.
 *
 * L'amplitude est volontairement faible (8 px) : au-delà, le bouton fuit
 * sous le doigt et devient plus difficile à cliquer qu'un bouton immobile.
 */
export function BoutonMagnetique({
  children,
  className,
  onClick,
  href,
  couleur = "#7c4dff",
}: {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  href?: string;
  couleur?: string;
}) {
  const sansMouvement = useReducedMotion();
  const ref = React.useRef<HTMLElement>(null);
  const x = useSpring(useMotionValue(0), { stiffness: 200, damping: 20 });
  const y = useSpring(useMotionValue(0), { stiffness: 200, damping: 20 });

  function suivre(e: React.MouseEvent) {
    if (sansMouvement || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    x.set(((e.clientX - r.left) / r.width - 0.5) * 16);
    y.set(((e.clientY - r.top) / r.height - 0.5) * 16);
  }

  function relacher() {
    x.set(0);
    y.set(0);
  }

  const contenu = (
    <>
      {/* Lueur interne — un dégradé radial posé sous le texte. */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-70 transition-opacity duration-300 group-hover:opacity-100"
        style={{
          background: `radial-gradient(120% 140% at 50% 0%, ${couleur}cc 0%, ${couleur}00 70%)`,
        }}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-[inherit]"
        style={{ boxShadow: `inset 0 1px 0 rgba(255,255,255,.35), inset 0 -12px 24px -12px ${couleur}` }}
      />
      <motion.span style={{ x, y }} className="relative z-10 flex items-center gap-2">
        {children}
      </motion.span>
    </>
  );

  const classes = cn(
    "group relative inline-flex items-center justify-center overflow-hidden rounded-full",
    "px-7 py-3.5 text-sm font-semibold text-white",
    "border border-white/15 bg-white/[0.06] backdrop-blur-sm",
    "transition-transform duration-200 hover:scale-[1.02] active:scale-[0.99]",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-black",
    className
  );

  if (href) {
    return (
      <a
        ref={ref as React.RefObject<HTMLAnchorElement>}
        href={href}
        className={classes}
        onMouseMove={suivre}
        onMouseLeave={relacher}
      >
        {contenu}
      </a>
    );
  }

  return (
    <button
      ref={ref as React.RefObject<HTMLButtonElement>}
      type="button"
      onClick={onClick}
      className={classes}
      onMouseMove={suivre}
      onMouseLeave={relacher}
    >
      {contenu}
    </button>
  );
}

// ------------------------------------------------------------
// Carte à bordure lumineuse
// ------------------------------------------------------------

/**
 * Carte en verre dont la bordure s'illumine à l'endroit du curseur.
 *
 * La lueur est peinte dans une couche `::before` pilotée par deux variables
 * CSS, plutôt que par un rendu React à chaque `mousemove` : à 60 images par
 * seconde, un `setState` par mouvement de souris ferait ramer la page
 * entière pour un effet décoratif.
 */
export function CarteLumineuse({
  children,
  className,
  couleur = "#7c4dff",
}: {
  children: React.ReactNode;
  className?: string;
  couleur?: string;
}) {
  const ref = React.useRef<HTMLDivElement>(null);

  function suivre(e: React.MouseEvent<HTMLDivElement>) {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--souris-x", `${e.clientX - r.left}px`);
    el.style.setProperty("--souris-y", `${e.clientY - r.top}px`);
  }

  return (
    <div
      ref={ref}
      onMouseMove={suivre}
      className={cn(
        "group relative overflow-hidden rounded-3xl border border-white/[0.08]",
        "bg-white/[0.02] backdrop-blur-xl",
        "transition-colors duration-500 hover:border-white/20",
        className
      )}
      style={{ ["--lueur" as string]: couleur }}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100"
        style={{
          background:
            "radial-gradient(320px circle at var(--souris-x,50%) var(--souris-y,50%), color-mix(in srgb, var(--lueur) 22%, transparent), transparent 70%)",
        }}
      />
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}

// ------------------------------------------------------------
// Compteur de prix
// ------------------------------------------------------------

/**
 * Prix qui défile chiffre par chiffre quand il change.
 *
 * Le nombre n'est pas remplacé d'un coup : chaque colonne de chiffres
 * glisse vers sa nouvelle valeur, façon compteur mécanique. C'est ce qui
 * rend le passage mensuel/annuel lisible — on VOIT le prix baisser au lieu
 * de le trouver déjà changé.
 */
export function Compteur({ valeur, className }: { valeur: number; className?: string }) {
  const sansMouvement = useReducedMotion();
  // Séparateur de milliers français : espace insécable fine.
  const texte = new Intl.NumberFormat("fr-FR").format(Math.round(valeur));

  // `dir="ltr"` n'est pas décoratif : il est INDISPENSABLE en arabe.
  //
  // Chaque chiffre est rendu dans sa propre boîte, pour pouvoir le faire
  // défiler. Ce ne sont donc plus des caractères mais des éléments de flex —
  // et un conteneur flex en `rtl` dispose ses enfants de DROITE À GAUCHE.
  // Les chiffres se retrouvaient posés à l'envers : « 290 » s'affichait
  // « 092 », et « 1 990 » devenait « 099 1 ». Les tarifs de la page d'accueil
  // étaient donc faux pour tout visiteur arabophone.
  //
  // L'algorithme bidirectionnel d'Unicode, lui, n'y était pour rien : sur du
  // vrai texte il place correctement les nombres, comme le fait la page
  // /tarifs. Le découpage en boîtes le court-circuite, et il faut alors
  // rétablir soi-même le sens de lecture. Un nombre s'écrit de gauche à
  // droite dans toutes les langues, l'arabe compris.
  if (sansMouvement) {
    return (
      <span dir="ltr" className={className}>
        {texte}
      </span>
    );
  }

  return (
    <span dir="ltr" className={cn("inline-flex tabular-nums", className)} aria-label={texte}>
      {texte.split("").map((c, i) =>
        /\d/.test(c) ? (
          <Chiffre key={`${i}-${texte.length}`} valeur={Number(c)} />
        ) : (
          <span key={`${i}-${texte.length}`} aria-hidden>
            {c}
          </span>
        )
      )}
    </span>
  );
}

function Chiffre({ valeur }: { valeur: number }) {
  const ressort = useSpring(valeur, { stiffness: 90, damping: 20 });
  const y = useTransform(ressort, (v) => `${-v * 10}%`);

  React.useEffect(() => {
    ressort.set(valeur);
  }, [valeur, ressort]);

  return (
    <span aria-hidden className="relative inline-block h-[1em] w-[0.62em] overflow-hidden align-baseline">
      <motion.span style={{ y }} className="absolute inset-x-0 top-0 flex flex-col items-center">
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
          <span key={n} className="flex h-[1em] items-center justify-center leading-none">
            {n}
          </span>
        ))}
      </motion.span>
    </span>
  );
}
