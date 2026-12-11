"use client";

import * as React from "react";
import {
  adresseAvecVignette,
  cadreVideo,
  formatSelonDimensions,
  rayon,
  titreVideoAffiche,
} from "@/lib/medias-bloc";
import type { FormatVideo } from "@/lib/medias-bloc";
import type { VideoBlock } from "@/lib/types";
import { sourceVideo } from "@/lib/video";

// ============================================================
// Le cadre d'une vidéo, à la forme de la vidéo.
//
// Le même composant sert au lecteur et à l'éditeur : ce que le formateur
// règle est ce que l'apprenant verra, au point près.
//
// FICHIER IMPORTÉ SANS FORMAT CHOISI : le navigateur connaît les dimensions
// de la vidéo dès qu'il en a lu l'en-tête. Le cadre prend alors sa forme tout
// seul — les formations déjà en ligne, dont les vidéos filmées au téléphone
// flottaient entre deux bandes noires, se corrigent sans que personne ne
// rouvre l'éditeur. Un lecteur intégré (YouTube, Vimeo…) ne dit rien de ses
// dimensions : là, c'est le formateur qui choisit.
// ============================================================

export function CadreVideo({
  block,
  onFormatDetecte,
}: {
  block: Pick<VideoBlock, "url" | "title" | "arrondi" | "format" | "style">;
  /** L'éditeur s'en sert pour montrer quel format a été reconnu. */
  onFormatDetecte?: (format: FormatVideo) => void;
}) {
  const source = sourceVideo(block.url);
  const [detecte, setDetecte] = React.useState<FormatVideo | null>(null);

  // Une autre vidéo dans le même bloc : ce qu'on savait de la précédente ne vaut plus.
  React.useEffect(() => setDetecte(null), [block.url]);

  const cadre = cadreVideo(block.format ?? detecte, block.style?.maxWidth);
  const titre = titreVideoAffiche(block.title);

  return (
    <figure className="mx-auto w-full space-y-2" style={cadre.maxWidth ? { maxWidth: cadre.maxWidth } : undefined}>
      {/* Le titre, au-dessus de la vidéo : on sait ce qu'on va regarder avant de lancer. */}
      {titre && (
        <figcaption
          className="text-center text-base font-semibold leading-snug [text-wrap:balance]"
          style={{ color: block.style?.color }}
        >
          {titre}
        </figcaption>
      )}
    <div
      className="w-full overflow-hidden border bg-black"
      style={{ borderRadius: rayon(block.arrondi), aspectRatio: cadre.aspectRatio }}
    >
      {source.kind === "fichier" ? (
        // eslint-disable-next-line jsx-a11y/media-has-caption
        <video
          controls
          playsInline
          preload="metadata"
          src={adresseAvecVignette(source.src)}
          className="block h-full w-full"
          onLoadedMetadata={(e) => {
            const f = formatSelonDimensions(e.currentTarget.videoWidth, e.currentTarget.videoHeight);
            setDetecte(f);
            onFormatDetecte?.(f);
          }}
        />
      ) : (
        <iframe
          src={source.src}
          title={block.title ?? "Vidéo"}
          className="block h-full w-full border-0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowFullScreen
        />
      )}
    </div>
    </figure>
  );
}
