"use client";

import * as React from "react";
import { PageStatique } from "@/components/landing/page-statique";
import type { PageBlock } from "@/lib/site-pages";
import { ADRESSE_SOCIETE, SOCIETE } from "@/lib/societe";

const DEFAULT_CONTENT: PageBlock[] = [
  { id: "d1", type: "heading" as const, level: 2 as const, text: "Mentions légales et conditions d'utilisation" },
  { id: "d2", type: "text" as const, text: "Dernière mise à jour : " + new Date().toLocaleDateString("fr-FR") },
  { id: "e1", type: "heading" as const, level: 3 as const, text: "Éditeur du site" },
  { id: "e2", type: "text" as const, text: `AI Darasa est un service édité par ${SOCIETE.nom}, ${ADRESSE_SOCIETE}, ${SOCIETE.pays}.` },
  { id: "d3", type: "heading" as const, level: 3 as const, text: "1. Acceptation des conditions" },
  { id: "d4", type: "text" as const, text: "En accédant à la plateforme AI Darasa, vous acceptez d'être lié par les présentes conditions d'utilisation. Si vous n'acceptez pas ces conditions, veuillez ne pas utiliser nos services." },
  { id: "d5", type: "heading" as const, level: 3 as const, text: "2. Description du service" },
  { id: "d6", type: "text" as const, text: "AI Darasa est une plateforme de formation en ligne qui utilise l'intelligence artificielle pour créer et diffuser des contenus pédagogiques. Les services incluent la création de cours, le suivi de progression et la délivrance de certificats." },
  { id: "d7", type: "heading" as const, level: 3 as const, text: "3. Compte utilisateur" },
  { id: "d8", type: "text" as const, text: "Vous êtes responsable de maintenir la confidentialité de vos informations de connexion et de toutes les activités réalisées sous votre compte." },
  { id: "d9", type: "heading" as const, level: 3 as const, text: "4. Contact" },
  { id: "d10", type: "text" as const, text: "Pour toute question relative aux présentes CGU, veuillez nous contacter via la page Contact." },
];

export default function TermsPage() {
  return (
    <PageStatique
      slug="terms"
      titre="Mentions légales"
      sousTitre="Éditeur du site, conditions d'utilisation et responsabilités."
      blocsParDefaut={DEFAULT_CONTENT}
    />
  );
}
