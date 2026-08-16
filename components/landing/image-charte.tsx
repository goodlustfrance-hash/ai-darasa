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

const VIOLET = "#7c4dff";
const CYAN = "#22d3ee";

export function ImageCharte({
  src,
  alt = "",
  filtre = "nuit",
  accent,
  className,
  imgClassName,
  /** Intensité du voile sombre du bas, 0 à 1. */
  fondu = 0.75,
  priorite = false,
}: {
  src: string;
  alt?: string;
  filtre?: FiltreImage;
  accent: string;
  className?: string;
  imgClassName?: string;
  fondu?: number;
  priorite?: boolean;
}) {
  const bichromie = filtre === "bichromie" || filtre === "accent";

  return (
    <div className={cn("relative overflow-hidden", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        loading={priorite ? "eager" : "lazy"}
        decoding="async"
        className={cn("h-full w-full object-cover", imgClassName)}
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
          {/* Fondu vers le noir par le bas : l'image ne se termine plus
              par une arête franche sur le fond de la page. */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0"
            style={{
              background: `linear-gradient(to top, rgba(0,0,0,${fondu}) 0%, rgba(0,0,0,${fondu * 0.25}) 38%, transparent 72%)`,
            }}
          />
          {/* Grain très fin : il casse les aplats du dégradé, qui sur un
              grand format se voient en bandes sur un écran 8 bits. */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-[0.14] mix-blend-overlay"
            style={{ backgroundImage: `url("${GRAIN}")`, backgroundSize: "180px 180px" }}
          />
          {/* Liseré intérieur : il donne son bord à l'image sans ajouter
              de cadre, qui alourdirait. */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-inset ring-white/[0.09]"
          />
        </>
      )}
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
