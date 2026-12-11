"use client";

import * as React from "react";
import { blockStyleToCss } from "@/lib/block-style";
import { origineCanonique } from "@/lib/origine";
import { cadreDiapos, sourceDiapos } from "@/lib/slides";
import type { SlidesBlock } from "@/lib/types";

// ============================================================
// Le cadre d'un support de présentation, à la forme des diapositives.
//
// Le même composant sert au lecteur et à l'éditeur : ce que le formateur
// règle est ce que l'apprenant voit. L'éditeur montrait un aperçu de 220 px
// de haut quel que soit le réglage, et le lecteur un cadre de hauteur fixe —
// dans les deux, la visionneuse posait la diapositive entre deux bandes
// noires.
//
// La forme se donne à un bloc en `content-box` : `aspect-ratio` mesure alors
// la zone des diapositives seule, et le `padding-bottom` ajoute, dessous, la
// place de la barre de la visionneuse. L'iframe recouvre le tout.
// ============================================================

export function CadreDiapos({ block }: { block: SlidesBlock }) {
  const cadre = cadreDiapos(block);

  return (
    <div
      className="mx-auto w-full overflow-hidden rounded-xl border"
      style={cadre.largeurMax ? { maxWidth: cadre.largeurMax } : undefined}
    >
      {block.title && (
        // Le style du bloc s'applique ICI, sur le titre : taille, police,
        // couleur, graisse et alignement viennent du panneau « Style ».
        <div
          className="border-b bg-secondary/50 px-4 py-2"
          style={{ fontSize: 14, fontWeight: 500, ...blockStyleToCss(block.style) }}
        >
          {block.title}
        </div>
      )}
      {block.url ? (
        <div
          className="relative w-full bg-white"
          style={
            cadre.aspectRatio
              ? { boxSizing: "content-box", aspectRatio: cadre.aspectRatio, paddingBottom: cadre.barre }
              : { height: cadre.hauteur ?? undefined }
          }
        >
          <iframe
            src={sourceDiapos(block.url, block.format ?? "auto", origineCanonique())}
            title={block.title ?? "Diapositives"}
            className="absolute inset-0 block h-full w-full border-0"
            allowFullScreen
            loading="lazy"
          />
        </div>
      ) : (
        <p className="px-4 py-6 text-center text-sm text-muted-foreground">
          Aucun support de présentation n&apos;a encore été ajouté.
        </p>
      )}
    </div>
  );
}
