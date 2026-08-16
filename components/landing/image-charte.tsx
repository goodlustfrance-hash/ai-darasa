"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

// ============================================================
// Image importée, mise à la charte.
//
// Le problème que cela résout est banal et très visible : une photo de
// banque d'images posée telle quelle sur un fond noir violet-cyan jure.
// Elle arrive avec sa propre lumière — bureaux blancs, ciel bleu, peau
// chaude — et le contraste ne fait pas « riche », il fait « collé ».
//
// Trois traitements, dans l'ordre où on les choisit en pratique :
//
//   • NUIT — l'image garde ses couleurs, mais elle est assombrie et
//     fondue dans le noir par le bas. Convient aux photos déjà sombres
//     ou déjà bleutées. C'est le réglage par défaut, le moins brutal.
//
//   • BICHROMIE — l'image est désaturée puis reteintée dans les deux
//     couleurs de la marque. Le résultat n'a plus rien d'une photo de
//     stock : c'est un visuel de marque. C'est le traitement qui
//     rattrape le mieux une image trop claire ou trop bariolée.
//
//   • ACCENT — même principe, mais sur une seule couleur : celle de
//     l'accent choisi dans les réglages. Plus sage, plus uni.
//
//   • AUCUN — l'image brute, pour qui a déjà fait son étalonnage.
//
// Comment marche la bichromie : l'image est passée en niveaux de gris,
// puis un calque de couleur est appliqué en fusion `color`. Ce mode
// prend la teinte et la saturation du calque, la luminosité de ce qu'il
// y a dessous — soit exactement la définition d'une bichromie. Aucune
// retouche, aucun fichier supplémentaire, et cela s'adapte tout seul
// quand la couleur d'accent change.
//
// Le voile sombre du bas n'est pas décoratif : sans lui, l'image se
// termine par une arête franche sur le noir de la page. Avec, elle s'y
// dissout.
// ============================================================

export type FiltreImage = "aucun" | "nuit" | "bichromie" | "accent";

export const FILTRES: { valeur: FiltreImage; label: string; aide: string }[] = [
  { valeur: "nuit",      label: "Nuit",      aide: "Assombrie et fondue dans le noir — garde ses couleurs" },
  { valeur: "bichromie", label: "Bichromie", aide: "Reteintée en violet et cyan — rattrape une photo trop claire" },
  { valeur: "accent",    label: "Accent",    aide: "Reteintée dans la couleur d'accent, en une seule teinte" },
  { valeur: "aucun",     label: "Aucun",     aide: "Image brute, sans retouche" },
];

// ============================================================
// Estompe — le dégradé d'effacement.
//
// Le filtre corrige les COULEURS de l'image ; l'estompe s'attaque à son
// CONTOUR. Une photo, même parfaitement étalonnée, reste un rectangle
// posé sur la page. Sur un fond noir sans grille apparente, ce rectangle
// est ce qui trahit le plus sûrement la photo rapportée.
//
// L'estompe efface progressivement l'image jusqu'à la transparence :
// elle ne s'arrête plus, elle se dissout dans le fond. Trois formes :
//
//   • BAS    — s'efface vers le bas seulement. L'image garde un cadrage
//              franc en haut, utile quand le sujet est haut placé.
//   • BORDS  — s'efface des quatre côtés. Le sujet doit être centré.
//   • HALO   — disparition circulaire depuis le centre. La plus douce,
//              et la seule qui n'a plus aucune arête.
//
// C'est un masque (`mask-image`), pas un voile noir : ce qui disparaît
// devient réellement transparent. La différence se voit dès que le fond
// n'est pas noir pur — sur le dégradé organique du héros, un voile noir
// laisse une tache sombre là où un masque laisse passer les couleurs.
//
// Les masques sont posés par imbrication — un conteneur par direction —
// plutôt que combinés par `mask-composite`. Ce dernier ferait exactement
// la même chose en un seul élément, mais son support a longtemps différé
// entre navigateurs (`intersect` d'un côté, `source-in` préfixé de
// l'autre), et deux div imbriquées ne coûtent rien.
// ============================================================

export type EstompeImage = "aucune" | "bas" | "bords" | "halo";

export const ESTOMPES: { valeur: EstompeImage; label: string; aide: string }[] = [
  { valeur: "aucune", label: "Nette",  aide: "Bord franc — l'image reste un rectangle" },
  { valeur: "bas",    label: "Bas",    aide: "S'efface vers le bas — pour un sujet haut placé" },
  { valeur: "bords",  label: "Bords",  aide: "S'efface des quatre côtés — pour un sujet centré" },
  { valeur: "halo",   label: "Halo",   aide: "Disparition circulaire, sans aucune arête" },
];

/** Masques verticaux et horizontaux, par forme d'estompe. */
const MASQUES: Record<EstompeImage, { v?: string; h?: string }> = {
  aucune: {},
  bas: {
    v: "linear-gradient(to bottom, #000 0%, #000 52%, rgba(0,0,0,0.55) 78%, transparent 100%)",
  },
  bords: {
    v: "linear-gradient(to bottom, transparent 0%, #000 14%, #000 80%, transparent 100%)",
    h: "linear-gradient(to right, transparent 0%, #000 12%, #000 88%, transparent 100%)",
  },
  halo: {
    v: "radial-gradient(ellipse 76% 74% at 50% 46%, #000 42%, rgba(0,0,0,0.55) 72%, transparent 100%)",
  },
};

function styleMasque(gradient?: string): React.CSSProperties {
  if (!gradient) return {};
  return {
    WebkitMaskImage: gradient,
    maskImage: gradient,
    WebkitMaskRepeat: "no-repeat",
    maskRepeat: "no-repeat",
    WebkitMaskSize: "100% 100%",
    maskSize: "100% 100%",
  };
}

const VIOLET = "#7c4dff";
const CYAN = "#22d3ee";

export function ImageCharte({
  src,
  alt = "",
  filtre = "nuit",
  estompe = "aucune",
  accent,
  className,
  imgClassName,
  arrondi = "rounded-2xl",
  entiere = false,
  /** Intensité du voile sombre du bas, 0 à 1. */
  fondu = 0.75,
  priorite = false,
  onErreur,
}: {
  src: string;
  alt?: string;
  filtre?: FiltreImage;
  /** Dégradé d'effacement appliqué au contour. */
  estompe?: EstompeImage;
  accent: string;
  className?: string;
  imgClassName?: string;
  /** Classe d'arrondi des coins — appliquée dans tous les modes. */
  arrondi?: string;
  /**
   * Montrer l'image ENTIÈRE plutôt que remplir le cadre.
   *
   * Par défaut une image est recadrée pour occuper tout le cadre : c'est
   * ce qu'on veut d'une photographie, dont on peut couper les bords sans
   * rien perdre. Une infographie, un schéma, une illustration au contraire
   * ne survivent pas au recadrage — on leur coupe la moitié du propos.
   */
  entiere?: boolean;
  fondu?: number;
  priorite?: boolean;
  /** Appelé si le fichier est introuvable — permet de retomber sur un repli. */
  onErreur?: () => void;
}) {
  const bichromie = filtre === "bichromie" || filtre === "accent";
  const masque = MASQUES[estompe];

  // Une image estompée ne doit PAS être rognée par `overflow-hidden` ni
  // arrondie : le masque fait déjà le bord, et un coin arrondi par-dessus
  // un dégradé d'effacement se voit comme une découpe.
  const dissoute = estompe !== "aucune";

  const contenu = (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        loading={priorite ? "eager" : "lazy"}
        decoding="async"
        onError={onErreur}
        className={cn(
          "h-full w-full",
          entiere ? "object-contain" : "object-cover",
          imgClassName
        )}
        style={{
          filter:
            filtre === "aucun"
              ? undefined
              : bichromie
                ? "grayscale(1) contrast(1.12) brightness(0.82)"
                : "saturate(0.72) contrast(1.06) brightness(0.62)",
        }}
      />

      {bichromie && (
        <>
          {/* La teinte. `color` = teinte + saturation du calque,
              luminosité de l'image → bichromie propre. */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0"
            style={{
              mixBlendMode: "color",
              background:
                filtre === "accent"
                  ? accent
                  : `linear-gradient(135deg, ${VIOLET}, ${CYAN})`,
            }}
          />
          {/* Une pointe de lumière colorée dans les hautes lumières,
              sans quoi la bichromie paraît plate. */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-40"
            style={{
              mixBlendMode: "overlay",
              background: `linear-gradient(135deg, ${filtre === "accent" ? accent : VIOLET}, transparent 65%)`,
            }}
          />
        </>
      )}

      {filtre !== "aucun" && (
        <>
          {/* Voile sombre par le bas. Inutile quand l'image est déjà
              estompée : elle s'y efface pour de bon, le voile ne ferait
              qu'y ajouter une tache noire visible sur le dégradé du
              héros. */}
          {!dissoute && (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0"
              style={{
                background: `linear-gradient(to top, rgba(0,0,0,${fondu}) 0%, rgba(0,0,0,${fondu * 0.25}) 38%, transparent 72%)`,
              }}
            />
          )}
          {/* Grain très fin : il casse les aplats du dégradé, qui sur un
              grand format se voient en bandes sur un écran 8 bits. */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-[0.14] mix-blend-overlay"
            style={{ backgroundImage: `url("${GRAIN}")`, backgroundSize: "180px 180px" }}
          />
          {/* Liseré intérieur : il donne son bord à l'image sans ajouter
              de cadre. Retiré quand l'image s'estompe — un liseré net
              autour d'un contour qui s'efface est une contradiction. */}
          {!dissoute && (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-inset ring-white/[0.09]"
            />
          )}
        </>
      )}
    </>
  );

  // Sans estompe : un seul cadre, rogné et arrondi.
  if (!dissoute) {
    return (
      <div className={cn("relative overflow-hidden", arrondi, className)}>{contenu}</div>
    );
  }

  // Avec estompe : les masques sur les cadres extérieurs, l'arrondi et le
  // rognage sur le cadre intérieur.
  //
  // L'ordre compte. Un `overflow-hidden` place sur l'element qui porte le
  // masque n'arrondirait rien : le masque s'applique au rendu final du
  // sous-arbre, une fois le rognage fait. En le descendant d'un cran, les
  // coins sont arrondis d'abord, puis l'ensemble s'efface — et les deux
  // effets cohabitent au lieu de s'annuler.
  return (
    <div className={cn("relative", className)} style={styleMasque(masque.v)}>
      <div className="relative h-full w-full" style={styleMasque(masque.h)}>
        <div className={cn("relative h-full w-full overflow-hidden", arrondi)}>
          {contenu}
        </div>
      </div>
    </div>
  );
}

/**
 * Bruit fractal en SVG, encodé sur place.
 *
 * En `data:` plutôt qu'en fichier : c'est une centaine d'octets, et une
 * requête réseau supplémentaire pour cela coûterait plus cher que la
 * texture elle-même.
 */
const GRAIN =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180">
       <filter id="b"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3"/></filter>
       <rect width="180" height="180" filter="url(#b)" opacity="0.55"/>
     </svg>`
  );
