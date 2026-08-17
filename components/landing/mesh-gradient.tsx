"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

// ============================================================
// Dégradé organique animé.
//
// Quatre taches de couleur très floutées dérivent lentement les unes sur
// les autres. Le mélange n'est jamais deux fois le même, sans qu'aucune
// image ne soit chargée.
//
// Pourquoi du CSS et non un shader : l'effet recherché est un flou de 120 px
// sur de larges aplats, exactement ce que le compositeur du navigateur fait
// de mieux — sur la carte graphique, sans repeindre. Un shader WebGL
// coûterait un contexte de rendu supplémentaire pour un résultat que
// personne ne saurait distinguer.
//
// `will-change` est délibérément absent : sur une surface de cette taille,
// il force la création d'une couche énorme en mémoire vidéo et fait chuter
// le défilement sur les machines modestes.
// ============================================================

interface Tache {
  couleur: string;
  taille: string;
  depart: { x: string; y: string };
  trajet: { x: string[]; y: string[] };
  duree: number;
}

const TACHES: Tache[] = [
  {
    couleur: "#7c4dff",
    taille: "46rem",
    depart: { x: "-10%", y: "-15%" },
    trajet: { x: ["-10%", "8%", "-4%", "-10%"], y: ["-15%", "-2%", "10%", "-15%"] },
    duree: 26,
  },
  {
    couleur: "#22d3ee",
    taille: "38rem",
    depart: { x: "58%", y: "-8%" },
    trajet: { x: ["58%", "44%", "64%", "58%"], y: ["-8%", "12%", "2%", "-8%"] },
    duree: 32,
  },
  {
    couleur: "#c026d3",
    taille: "34rem",
    depart: { x: "22%", y: "42%" },
    trajet: { x: ["22%", "38%", "14%", "22%"], y: ["42%", "30%", "48%", "42%"] },
    duree: 38,
  },
  {
    couleur: "#1d4ed8",
    taille: "42rem",
    depart: { x: "66%", y: "38%" },
    trajet: { x: ["66%", "52%", "72%", "66%"], y: ["38%", "50%", "28%", "38%"] },
    duree: 44,
  },
];

export function DegradeOrganique({
  className,
  intensite = 1,
}: {
  className?: string;
  /** 0 à 1 — la section finale en veut moins que le héros */
  intensite?: number;
}) {
  const sansMouvement = useReducedMotion();

  return (
    <div
      aria-hidden
      className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}
    >
      {TACHES.map((t, i) => (
        <motion.div
          key={i}
          className="absolute rounded-full"
          style={{
            width: t.taille,
            height: t.taille,
            background: `radial-gradient(circle, ${t.couleur} 0%, transparent 68%)`,
            filter: "blur(120px)",
            opacity: 0.55 * intensite,
            left: t.depart.x,
            top: t.depart.y,
          }}
          // Sans mouvement, les taches ne dérivent plus — elles respirent.
          // Le fond reste vivant sans qu'aucune forme ne traverse l'écran,
          // ce qui est exactement ce que le réglage demande d'éviter.
          animate={
            sansMouvement
              ? { opacity: [0.38 * intensite, 0.62 * intensite, 0.38 * intensite] }
              : { left: t.trajet.x, top: t.trajet.y }
          }
          transition={
            sansMouvement
              ? {
                  // Décalé d'une tache à l'autre : en phase, les trois
                  // pulseraient ensemble et le fond clignoterait.
                  duration: 14 + i * 3,
                  repeat: Infinity,
                  ease: "easeInOut",
                }
              : {
                  duration: t.duree,
                  repeat: Infinity,
                  ease: "easeInOut",
                  times: [0, 0.33, 0.66, 1],
                }
          }
        />
      ))}

      {/* Grain : sans lui, un dégradé aussi flou se dégrade en bandes
          visibles sur les écrans 8 bits. Le bruit casse ces marches. */}
      <div
        className="absolute inset-0 opacity-[0.035] mix-blend-overlay"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)'/%3E%3C/svg%3E\")",
        }}
      />
    </div>
  );
}
