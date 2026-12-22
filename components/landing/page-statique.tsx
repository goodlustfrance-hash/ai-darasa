"use client";

import { Academie } from "@/components/landing/academie";

import * as React from "react";
import { BlockRenderer } from "@/components/block-renderer";
import { CoqueSite } from "@/components/landing/chrome";
import { fetchPage, loadPage, type PageBlock, type SitePage } from "@/lib/site-pages";

// ============================================================
// Coque des pages de contenu : FAQ, mentions légales, confidentialité,
// à propos.
//
// Elles avaient chacune leur copie du même gabarit, donc autant d'occasions
// de diverger — et c'est ce qui s'était produit : le site changeait de peau
// dès qu'on quittait l'accueil. Elles passent toutes par ici, et ici passe
// par la coque commune.
//
// Le contenu ne bouge pas : ce sont toujours les blocs publiés par le Super
// Admin, avec le même repli quand la page n'a jamais été rédigée.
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

  React.useEffect(() => {
    setPage(loadPage(slug));
    // Puis la version publiée par le Super Admin, qui fait autorité : sans
    // elle, seuls les blocs saisis sur CE navigateur apparaissaient.
    fetchPage(slug).then(setPage).catch(() => {});
  }, [slug]);

  const publiee = Boolean(page?.blocks.length);
  const blocs = publiee ? page!.blocks : blocsParDefaut;

  return (
    <CoqueSite>
      <section className="drs-page-tete">
        <Academie sujet="diplome" />
        <div className="drs-shell drs-entree">
          <h1 className="drs-h1">{titre}</h1>
          <p className="drs-chapeau">{sousTitre}</p>
        </div>
      </section>

      {/* Rédigé par le Super Admin, le texte reste dans sa langue ; notre
          texte par défaut, lui, est traduit comme le reste du site. */}
      <section style={{ paddingBottom: "clamp(4rem, 8vw, 6.5rem)" }}>
        <div className="drs-shell drs-contenu" data-no-translate={publiee ? "" : undefined}>
          <BlockRenderer blocks={blocs} />
        </div>
      </section>
    </CoqueSite>
  );
}
