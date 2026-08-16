"use client";

import * as React from "react";
import { BlockRenderer } from "@/components/block-renderer";
import { EnTeteSite, PiedDePageSite } from "@/components/landing/chrome";
import { DegradeOrganique } from "@/components/landing/mesh-gradient";
import { Reveal, TitreRevele } from "@/components/landing/primitives";
import { fetchPage, loadPage, type PageBlock, type SitePage } from "@/lib/site-pages";
import {
  DEFAULT_SETTINGS,
  fetchHomepageSettings,
  loadHomepageSettings,
  type HomepageSettings,
} from "@/lib/homepage-settings";

// ============================================================
// Coque des pages de contenu : FAQ, mentions légales, confidentialité.
//
// Les trois avaient chacune leur copie du même gabarit — en-tête blanc,
// bandeau bleu nuit, pied de page bleu. Trois copies signifient trois
// occasions de diverger, et c'est ce qui s'était produit : le site
// changeait de peau dès qu'on quittait l'accueil.
//
// Elles partagent maintenant la charte du reste du site : fond noir,
// dégradé organique, en-tête et pied de page communs. Le contenu, lui,
// ne bouge pas — ce sont toujours les blocs publiés par le Super Admin,
// avec le même repli quand la page n'a jamais été rédigée.
// ============================================================

export function PageStatique({
  slug,
  titre,
  sousTitre,
  blocsParDefaut,
}: {
  slug: string;
  titre: string;
  sousTitre: string;
  blocsParDefaut: PageBlock[];
}) {
  const [page, setPage] = React.useState<SitePage | null>(null);
  const [reglages, setReglages] = React.useState<HomepageSettings>(DEFAULT_SETTINGS);

  React.useEffect(() => {
    setPage(loadPage(slug));
    // Puis la version publiée par le Super Admin, qui fait autorité : sans
    // elle, seuls les blocs saisis sur CE navigateur apparaissaient.
    fetchPage(slug).then(setPage).catch(() => {});
  }, [slug]);

  React.useEffect(() => {
    setReglages(loadHomepageSettings());
    fetchHomepageSettings().then(setReglages).catch(() => {});
  }, []);

  // Le fond du document, pas seulement celui de la page : sans cela, chaque
  // rebond de défilement fait un éclair blanc en bas d'un site noir.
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
  const blocs = page?.blocks.length ? page.blocks : blocsParDefaut;

  return (
    <div className="min-h-screen bg-black text-white antialiased">
      <EnTeteSite accent={accent} />

      <main>
        <section className="relative isolate overflow-hidden bg-black pb-10 pt-36 sm:pt-44">
          <DegradeOrganique intensite={0.55} />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-b from-transparent to-black"
          />
          <div className="relative mx-auto max-w-3xl px-6 text-center">
            <TitreRevele
              texte={titre}
              className="text-balance text-[2rem] font-semibold leading-[1.1] tracking-[-0.03em] text-white sm:text-[2.75rem]"
            />
            <Reveal delay={0.2}>
              <p className="mt-4 text-pretty text-[15px] leading-relaxed text-white/50">
                {sousTitre}
              </p>
            </Reveal>
          </div>
        </section>

        <section className="bg-black pb-24">
          <BlockRenderer blocks={blocs} sombre />
        </section>
      </main>

      <PiedDePageSite />
    </div>
  );
}
