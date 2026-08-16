"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Sparkles } from "lucide-react";
import { DegradeOrganique } from "./mesh-gradient";
import { BoutonMagnetique, Reveal, TitreRevele } from "./primitives";

// ============================================================
// Héros.
//
// La scène 3D est chargée à part, jamais dans le paquet initial : three.js
// et ses compagnons pèsent plus lourd que tout le reste de la page réuni.
// `ssr: false` est obligatoire — WebGL n'existe pas sur le serveur.
//
// Le substitut affiché pendant le chargement n'est pas un vide : c'est un
// disque flouté aux mêmes couleurs, à la même place. Le texte ne saute donc
// jamais quand la sphère arrive, et le décalage de mise en page — la moitié
// d'un score Lighthouse — reste nul.
// ============================================================

const Scene3D = dynamic(() => import("./scene-3d"), {
  ssr: false,
  loading: () => <SubstitutSphere />,
});

function SubstitutSphere() {
  return (
    <div className="flex h-full w-full items-center justify-center" aria-hidden>
      <div
        className="h-[62%] w-[62%] rounded-full opacity-70"
        style={{
          background:
            "radial-gradient(circle at 35% 30%, rgba(196,181,253,.85), rgba(34,211,238,.45) 45%, rgba(5,5,9,0) 72%)",
          filter: "blur(28px)",
        }}
      />
    </div>
  );
}

export function Hero({
  titre,
  description,
  accent,
}: {
  titre: string;
  description: string;
  accent: string;
}) {
  const sansMouvement = useReducedMotion();

  // La 3D n'est demandée qu'après le premier rendu utile : elle ne doit
  // jamais disputer la bande passante au texte, qui est ce que le visiteur
  // est venu lire.
  const [scenePrete, setScenePrete] = React.useState(false);
  React.useEffect(() => {
    const lancer = () => setScenePrete(true);
    type AvecRepos = { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    const w = window as unknown as AvecRepos;
    if (typeof w.requestIdleCallback === "function") {
      w.requestIdleCallback(lancer, { timeout: 2000 });
    } else {
      const t = setTimeout(lancer, 600);
      return () => clearTimeout(t);
    }
  }, []);

  return (
    <section className="relative isolate overflow-hidden bg-black">
      <DegradeOrganique />

      {/* Fondu vers le noir en bas : la section suivante doit naître du
          dégradé, pas être coupée net par une arête. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-black"
      />

      {/* `pt` suit la hauteur de l'en-tête fixe (h-24, h-28 en grand écran) :
          le logo ayant grandi, un padding calé sur l'ancienne barre laissait
          le badge passer dessous. */}
      <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-6 pb-24 pt-32 lg:grid-cols-[1.05fr_0.95fr] lg:pb-32 lg:pt-44">
        {/* ---- Colonne texte ---- */}
        <div className="max-w-2xl">
          <motion.div
            initial={sansMouvement ? { opacity: 1 } : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="mb-7 inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.04] px-4 py-1.5 text-[12px] font-medium text-white/70 backdrop-blur-sm"
          >
            <Sparkles className="h-3.5 w-3.5" style={{ color: accent }} />
            Formations générées par intelligence artificielle
          </motion.div>

          <TitreRevele
            texte={titre}
            className="text-balance text-[2.6rem] font-semibold leading-[1.05] tracking-[-0.03em] text-white sm:text-6xl lg:text-[4.1rem]"
          />

          <Reveal delay={0.25}>
            <p className="mt-6 max-w-xl text-pretty text-base leading-relaxed text-white/55 sm:text-lg">
              {description}
            </p>
          </Reveal>

          <Reveal delay={0.35}>
            <div className="mt-10 flex flex-wrap items-center gap-3">
              <BoutonMagnetique href="/register" couleur={accent} className="px-8 py-4 text-[15px]">
                Créer ma première formation
                <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5" />
              </BoutonMagnetique>

              <Link
                href="#tarifs"
                className="rounded-full border border-white/[0.08] px-7 py-4 text-[15px] font-medium text-white/70 transition-colors hover:border-white/20 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
              >
                Voir les tarifs
              </Link>
            </div>
          </Reveal>

          <Reveal delay={0.45}>
            <p className="mt-8 text-[13px] text-white/35">
              Sans carte bancaire · Vos propres clés IA, facturées au prix coûtant
            </p>
          </Reveal>
        </div>

        {/* ---- Colonne 3D ----

            Hauteurs explicites plutôt qu'un `aspect-square` : le rapport
            d'aspect n'est résolu qu'après un premier passage de mise en
            page, et la scène, montée entre-temps, mesurait zéro. Elle
            restait alors figée à la taille par défaut d'un canevas —
            300 × 150 pixels dans un cadre de 559. */}
        <div className="relative mx-auto h-[20rem] w-full max-w-[34rem] sm:h-[28rem] lg:h-[34rem] lg:max-w-none">
          {scenePrete ? <Scene3D /> : <SubstitutSphere />}
        </div>
      </div>
    </section>
  );
}
