"use client";

import * as React from "react";
import { Quote, Star } from "lucide-react";
import { Reveal } from "./primitives";
import type { Avis as AvisItem } from "@/lib/homepage-settings";

// ============================================================
// Bandeau d'avis défilant en continu.
//
// Deux pistes de défilement à contresens, l'une plus lente que l'autre :
// une seule ligne se lit comme un bandeau d'aéroport, deux à vitesses
// différentes donnent l'impression d'un mur qui respire.
//
// La boucle est SANS COUTURE, et c'est tout l'enjeu. Le contenu est
// dupliqué exactement une fois, et l'animation translate le rail de
// -50 % : à la fin du cycle, la seconde copie occupe très précisément la
// place qu'occupait la première au départ. Le saut est invisible parce
// qu'il n'y a rien à sauter. Toute autre valeur que -50 % pour un
// doublement produit un à-coup à chaque tour — c'est l'erreur classique
// de ce motif.
//
// Le défilement est en CSS pur, pas en JavaScript : il tourne sur le fil
// de composition du navigateur, sans réveiller la page à chaque image, et
// il se met en pause tout seul quand l'onglet passe en arrière-plan.
//
// Il s'arrête au survol — un avis qui s'échappe pendant qu'on le lit est
// une frustration — et ne démarre pas du tout si le système demande moins
// d'animation.
//
// La copie dupliquée est masquée aux lecteurs d'écran : sans cela, chaque
// témoignage est annoncé deux fois.
// ============================================================

export function Avis({ avis, accent }: { avis: AvisItem[]; accent: string }) {
  // Sans avis publiés, pas de section. Un bandeau vide, ou pire, rempli
  // d'exemples inventés, vaut moins que rien sur une page de vente.
  if (!avis.length) return null;

  // Deux pistes seulement si la matière suffit : couper trois avis en deux
  // lignes de un ou deux donne un rail qui se répète tous les deux mètres.
  const deuxPistes = avis.length >= 4;
  const moitie = Math.ceil(avis.length / 2);
  const piste1 = deuxPistes ? avis.slice(0, moitie) : avis;
  const piste2 = deuxPistes ? avis.slice(moitie) : [];

  return (
    <section id="avis" className="relative bg-black py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-6">
        <Reveal>
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.04] px-4 py-1.5 text-[12px] font-medium text-white/70">
              <Star className="h-3.5 w-3.5" style={{ color: accent }} />
              Ce qu&apos;ils en disent
            </span>
            <h2 className="mt-6 text-balance text-[1.9rem] font-semibold leading-[1.12] tracking-[-0.03em] text-white sm:text-[2.5rem]">
              Des organismes qui forment déjà avec AI Darasa.
            </h2>
          </div>
        </Reveal>
      </div>

      {/* Les rails débordent volontairement de la largeur du site : c'est
          ce débordement qui fait sentir que le mouvement continue au-delà
          de l'écran. Le masque latéral les fait naître et mourir dans le
          noir plutôt que d'être tranchés net par le bord. */}
      <div className="relative mt-14 space-y-5">
        <Piste items={piste1} accent={accent} duree={46} sens="gauche" />
        {deuxPistes && <Piste items={piste2} accent={accent} duree={62} sens="droite" />}

        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-black to-transparent sm:w-32"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 w-16 bg-gradient-to-l from-black to-transparent sm:w-32"
        />
      </div>

      <style jsx global>{`
        @keyframes avis-defile-gauche {
          from { transform: translate3d(0, 0, 0); }
          to   { transform: translate3d(-50%, 0, 0); }
        }
        @keyframes avis-defile-droite {
          from { transform: translate3d(-50%, 0, 0); }
          to   { transform: translate3d(0, 0, 0); }
        }
        .avis-rail {
          display: flex;
          width: max-content;
          gap: 1.25rem;
          animation-timing-function: linear;
          animation-iteration-count: infinite;
          will-change: transform;
        }
        .avis-piste:hover .avis-rail,
        .avis-piste:focus-within .avis-rail {
          animation-play-state: paused;
        }
        @media (prefers-reduced-motion: reduce) {
          .avis-rail { animation: none !important; }
          /* Sans mouvement, le rail devient une bande qu'on fait défiler
             au doigt ou au clavier : le contenu reste atteignable. */
          .avis-piste { overflow-x: auto; }
        }
      `}</style>
    </section>
  );
}

function Piste({
  items,
  accent,
  duree,
  sens,
}: {
  items: AvisItem[];
  accent: string;
  duree: number;
  sens: "gauche" | "droite";
}) {
  if (!items.length) return null;

  return (
    <div className="avis-piste overflow-hidden">
      <div
        className="avis-rail"
        style={{
          animationName: `avis-defile-${sens}`,
          animationDuration: `${duree}s`,
        }}
      >
        {items.map((a, i) => (
          <CarteAvis key={`a-${i}`} avis={a} accent={accent} />
        ))}
        {/* Copie exacte : c'est elle qui rend la boucle invisible. */}
        {items.map((a, i) => (
          <CarteAvis key={`b-${i}`} avis={a} accent={accent} duplicata />
        ))}
      </div>
    </div>
  );
}

function CarteAvis({
  avis,
  accent,
  duplicata = false,
}: {
  avis: AvisItem;
  accent: string;
  duplicata?: boolean;
}) {
  const note = Math.max(0, Math.min(5, avis.note ?? 5));

  return (
    <figure
      aria-hidden={duplicata || undefined}
      className="w-[19rem] shrink-0 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 backdrop-blur-sm sm:w-[23rem]"
    >
      <div className="flex items-center justify-between">
        <div className="flex gap-0.5">
          {Array.from({ length: 5 }, (_, i) => (
            <Star
              key={i}
              className="h-3.5 w-3.5"
              style={{
                color: i < note ? accent : "rgba(255,255,255,0.16)",
                fill: i < note ? accent : "transparent",
              }}
            />
          ))}
        </div>
        <Quote className="h-4 w-4 text-white/15" />
      </div>

      <blockquote className="mt-4 text-[14px] leading-relaxed text-white/70">
        {avis.texte}
      </blockquote>

      <figcaption className="mt-5 flex items-center gap-3 border-t border-white/[0.07] pt-4">
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white"
          style={{ background: `${accent}2e`, color: accent }}
        >
          {initiales(avis.nom)}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[13px] font-medium text-white/85">{avis.nom}</span>
          {avis.role && (
            <span className="block truncate text-[11.5px] text-white/40">{avis.role}</span>
          )}
        </span>
      </figcaption>
    </figure>
  );
}

function initiales(nom: string): string {
  return nom
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((m) => m[0]?.toUpperCase() ?? "")
    .join("");
}
