"use client";

import * as React from "react";
import { PageStatique } from "@/components/landing/page-statique";
import type { PageBlock } from "@/lib/site-pages";

const DEFAULT_CONTENT: PageBlock[] = [
  { id: "d1", type: "heading" as const, level: 2 as const, text: "Politique de confidentialité" },
  { id: "d2", type: "text" as const, text: "Dernière mise à jour : " + new Date().toLocaleDateString("fr-FR") },
  { id: "d3", type: "heading" as const, level: 3 as const, text: "1. Données collectées" },
  { id: "d4", type: "text" as const, text: "Nous collectons uniquement les données nécessaires au fonctionnement de la plateforme : nom, adresse email, progression dans les cours. Aucune donnée sensible n'est collectée sans votre consentement explicite." },
  { id: "d5", type: "heading" as const, level: 3 as const, text: "2. Utilisation des données" },
  { id: "d6", type: "text" as const, text: "Vos données sont utilisées exclusivement pour :\n• Gérer votre compte et votre progression\n• Générer vos certificats de formation\n• Améliorer nos services\n\nVos données ne sont jamais vendues à des tiers." },
  { id: "d7", type: "heading" as const, level: 3 as const, text: "3. Cookies" },
  { id: "d8", type: "text" as const, text: "Nous utilisons des cookies fonctionnels essentiels pour maintenir votre session. Aucun cookie de tracking tiers n'est utilisé." },
  { id: "d9", type: "heading" as const, level: 3 as const, text: "4. Vos droits" },
  { id: "d10", type: "text" as const, text: "Conformément au RGPD, vous avez le droit d'accéder, rectifier ou supprimer vos données. Contactez-nous via la page Contact pour exercer ces droits." },
];

export default function PrivacyPage() {
  return (
    <PageStatique
      slug="privacy"
      titre="Confidentialité"
      sousTitre="Ce que nous collectons, pourquoi, et ce que vous pouvez en faire."
      blocsParDefaut={DEFAULT_CONTENT}
    />
  );
}
