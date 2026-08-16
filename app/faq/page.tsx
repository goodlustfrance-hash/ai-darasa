"use client";

import * as React from "react";
import { PageStatique } from "@/components/landing/page-statique";
import type { PageBlock } from "@/lib/site-pages";

const DEFAULT_CONTENT: PageBlock[] = [
  { id: "d1", type: "heading" as const, level: 2 as const, text: "Questions fréquentes" },
  { id: "d2", type: "heading" as const, level: 3 as const, text: "La plateforme est-elle gratuite ?" },
  { id: "d3", type: "text" as const, text: "Oui, l'accès de base est entièrement gratuit pour les formateurs et les apprenants. Des formules avancées (marque blanche, analytics, export) sont disponibles pour les organisations." },
  { id: "d4", type: "heading" as const, level: 3 as const, text: "Comment créer un cours ?" },
  { id: "d5", type: "text" as const, text: "Connectez-vous en tant qu'Admin PRO, accédez au Course Builder et entrez simplement votre sujet. L'IA génère le plan, le contenu et la voix off en quelques secondes." },
  { id: "d6", type: "heading" as const, level: 3 as const, text: "Puis-je intégrer AI Darasa à mon site ?" },
  { id: "d7", type: "text" as const, text: "Oui, via un simple code iframe ou Web Component disponible dans la section Export & Embed de votre tableau de bord." },
];

export default function FaqPage() {
  return (
    <PageStatique
      slug="faq"
      titre="Questions fréquentes"
      sousTitre="Ce qu'on nous demande le plus souvent, et nos réponses."
      blocsParDefaut={DEFAULT_CONTENT}
    />
  );
}
