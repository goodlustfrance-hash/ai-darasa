"use client";

import * as React from "react";
import Link from "next/link";
import { BlockRenderer } from "@/components/block-renderer";
import type { PageBlock } from "@/lib/site-pages";
import { EnTeteSite, PiedDePageSite } from "@/components/landing/chrome";
import { Bento } from "@/components/landing/bento";
import { CtaFinal } from "@/components/landing/cta-final";
import { Hero } from "@/components/landing/hero";
import { Tarifs } from "@/components/landing/tarifs";
import { Vitrine } from "@/components/landing/vitrine";
import { Avis } from "@/components/landing/avis";
import {
  DEFAULT_SETTINGS,
  fetchHomepageSettings,
  loadHomepageSettings,
  type HomepageSettings,
} from "@/lib/homepage-settings";

// ============================================================
// Page d'accueil.
//
// Sombre en toutes circonstances, indépendamment du thème choisi ailleurs
// sur le site : le noir absolu et les lueurs colorées n'ont pas d'équivalent
// clair qui tienne debout. C'est le parti pris des vitrines de ce niveau —
// le tableau de bord, lui, garde son bouton clair/sombre.
//
// Deux réglages du Super Admin survivent et sont respectés ici :
//   • la couleur d'accent, qui pilote les boutons et la formule vedette ;
//   • les sections à afficher.
// Les réglages propres à l'ancien héros (image de fond, dégradé, police,
// échelle du titre) n'ont plus d'objet : le héros est désormais un dégradé
// animé et une scène 3D.
// ============================================================

/**
 * Les cinq emplacements où le Super Admin peut poser ses propres blocs,
 * dans l'ordre de la page. Ils ne s'affichent que s'ils contiennent quelque
 * chose : une zone vide ne doit pas creuser un trou dans la mise en page.
 */
const ZONES = [
  "homepage-before-hero",
  "homepage-top",
  "homepage-after-courses",
  "homepage-after-builder",
  "homepage",
] as const;

type Zone = (typeof ZONES)[number];

function ZoneBlocs({ blocs }: { blocs: PageBlock[] }) {
  if (!blocs.length) return null;
  return (
    <section className="bg-black py-14">
      {/* `prose-invert` : les blocs sont composés pour un fond clair — c'est
          la seule partie de la page dont le contenu n'est pas de moi. Sans
          cette inversion, un texte noir sur fond noir.
          La colonne n'est plus imposée ici : chaque bloc porte sa propre
          largeur, sans quoi « pleine page » resterait prisonnier du
          `max-w-3xl` de la zone. */}
      <div className="prose prose-invert max-w-none">
        <BlockRenderer blocks={blocs} />
      </div>
    </section>
  );
}

export default function Accueil() {
  const [reglages, setReglages] = React.useState<HomepageSettings>(DEFAULT_SETTINGS);

  React.useEffect(() => {
    // Le cache local évite que la page s'affiche d'abord avec la couleur
    // par défaut avant de sauter sur la vraie ; la version distante fait
    // ensuite autorité.
    setReglages(loadHomepageSettings());
    fetchHomepageSettings().then(setReglages).catch(() => {});
  }, []);

  // Le fond de la page enveloppe le contenu, mais pas la zone que le
  // navigateur peint au-delà — celle qu'on découvre en tirant sur la page.
  // Le document restait blanc : sur un portable, chaque rebond de
  // défilement faisait un éclair blanc au bas d'une page noire.
  React.useEffect(() => {
    const html = document.documentElement;
    const { body } = document;
    const avant = { html: html.style.backgroundColor, body: body.style.backgroundColor };
    html.style.backgroundColor = "#000";
    body.style.backgroundColor = "#000";
    return () => {
      html.style.backgroundColor = avant.html;
      body.style.backgroundColor = avant.body;
    };
  }, []);

  const accent = reglages.accentColor || DEFAULT_SETTINGS.accentColor;
  const sections = reglages.sections ?? DEFAULT_SETTINGS.sections;

  // Blocs libres des cinq zones. Un seul appel réseau les rapporte tous —
  // cinq requêtes pour cinq emplacements dont la plupart sont vides serait
  // du gaspillage sur la page la plus visitée du site.
  const [blocs, setBlocs] = React.useState<Partial<Record<Zone, PageBlock[]>>>({});

  React.useEffect(() => {
    let vivant = true;
    fetch("/api/public/pages", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (!vivant) return;
        const pages = (data?.pages ?? {}) as Record<string, { blocks?: PageBlock[] }>;
        const trouves: Partial<Record<Zone, PageBlock[]>> = {};
        for (const zone of ZONES) {
          const b = pages[zone]?.blocks;
          if (Array.isArray(b) && b.length) trouves[zone] = b;
        }
        setBlocs(trouves);
      })
      .catch(() => {});
    return () => {
      vivant = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-black text-white antialiased">
      <EnTeteSite accent={accent} />

      <main>
        <ZoneBlocs blocs={blocs["homepage-before-hero"] ?? []} />

        <Hero
          accent={accent}
          titre="Transformez n'importe quel document en formation complète."
          description="AI Darasa rédige le cours, le met en voix, écrit les quiz et délivre les certificats. Vous gardez la main sur le fond, la marque et les tarifs."
        />

        <ZoneBlocs blocs={blocs["homepage-top"] ?? []} />
        {sections.features && <Bento />}
        {/* La vitrine réutilise le réglage « Comment ça marche » : c'est
            exactement ce qu'elle montre, et cela évite d'ajouter un
            interrupteur de plus à un écran qui en compte déjà sept. */}
        {sections.how && (
          <Vitrine
            accent={accent}
            images={reglages.vitrineImages}
            entieres={reglages.vitrineEntiere}
            filtre={reglages.vitrineFiltre ?? "nuit"}
            estompe={reglages.vitrineEstompe ?? "halo"}
          />
        )}
        <ZoneBlocs blocs={blocs["homepage-after-courses"] ?? []} />
        {/* Les avis avant les tarifs : on rassure sur la valeur juste
            avant de demander le prix, jamais après. Le bandeau ne
            s'affiche pas tant qu'aucun avis n'est publié. */}
        {sections.testimonials && <Avis avis={reglages.avis ?? []} accent={accent} />}
        <Tarifs accent={accent} />
        <ZoneBlocs blocs={blocs["homepage-after-builder"] ?? []} />
        {sections.cta && <CtaFinal />}
        <ZoneBlocs blocs={blocs["homepage"] ?? []} />
      </main>

      <PiedDePageSite />
    </div>
  );
}
