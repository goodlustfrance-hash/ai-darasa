"use client";

import * as React from "react";
import { PageStatique } from "@/components/landing/page-statique";

const DEFAULT_CONTENT = [
  { id: "d1", type: "heading" as const, level: 2 as const, text: "À propos de AI Darasa" },
  { id: "d2", type: "text" as const, text: "AI Darasa est une plateforme d'apprentissage en ligne propulsée par l'intelligence artificielle, conçue pour rendre la formation accessible à tous, partout en Afrique et dans le monde.\n\nNotre mission est de démocratiser l'accès au savoir en combinant la puissance de l'IA avec des méthodes pédagogiques éprouvées." },
  { id: "d3", type: "heading" as const, level: 3 as const, text: "Notre vision" },
  { id: "d4", type: "text" as const, text: "Nous croyons que chaque personne mérite d'accéder à une formation de qualité, quelle que soit sa localisation géographique ou sa situation économique." },
];

export default function AboutPage() {
  return (
    <PageStatique
      slug="about"
      titre="À propos"
      sousTitre="Découvrez notre mission et notre vision"
      blocsParDefaut={DEFAULT_CONTENT}
    />
  );
}
