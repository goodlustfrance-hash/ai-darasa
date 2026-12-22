"use client";

import * as React from "react";
import { Ouverture, Accompagnement } from "@/components/landing/studio";
import { BlockRenderer } from "@/components/block-renderer";
import type { PageBlock } from "@/lib/site-pages";
import { CoqueSite } from "@/components/landing/chrome";
import {
  AVosCouleurs,
  AvisFormateurs,
  FinDeVisite,
  FormationsALaUne,
  Offres,
  ProgressionVisite,
  Programme,
  Questions,
  ZeroCommission,
} from "@/components/landing/accueil";
import { DEFAULT_SETTINGS, fetchHomepageSettings, loadHomepageSettings, type HomepageSettings } from "@/lib/homepage-settings";

// Les zones où le Super Admin glisse ses propres blocs, entre nos sections.
const ZONES = ["homepage-before-hero", "homepage-top", "homepage-after-courses", "homepage-after-builder", "homepage"] as const;
type Zone = (typeof ZONES)[number];

/** Couleurs d'accent des chartes précédentes : elles ne valent plus un choix du Super Admin. */
const ACCENTS_HERITES = new Set([DEFAULT_SETTINGS.accentColor.toLowerCase(), "#d5ee8d"]);

function ZoneBlocs({ blocs }: { blocs: PageBlock[] }) {
  if (!blocs.length) return null;
  return (
    <section className="drs-section">
      <div className="drs-shell drs-prose" data-no-translate>
        <BlockRenderer blocks={blocs} />
      </div>
    </section>
  );
}

export default function Accueil() {
  const [reglages, setReglages] = React.useState<HomepageSettings>(DEFAULT_SETTINGS);
  const [blocs, setBlocs] = React.useState<Partial<Record<Zone, PageBlock[]>>>({});

  React.useEffect(() => {
    let vivant = true;
    setReglages(loadHomepageSettings());
    fetchHomepageSettings()
      .then((s) => {
        if (vivant) setReglages(s);
      })
      .catch(() => {});
    fetch("/api/public/pages", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (!vivant) return;
        const pages = (data?.pages ?? {}) as Record<string, { blocks?: PageBlock[] }>;
        const trouves: Partial<Record<Zone, PageBlock[]>> = {};
        for (const zone of ZONES) if (Array.isArray(pages[zone]?.blocks)) trouves[zone] = pages[zone].blocks;
        setBlocs(trouves);
      })
      .catch(() => {});
    return () => {
      vivant = false;
    };
  }, []);

  // L'orange du logo par défaut ; la couleur du Super Admin s'il en a choisi une.
  const choisie = reglages.accentColor?.toLowerCase();
  const accent = choisie && !ACCENTS_HERITES.has(choisie) ? reglages.accentColor : undefined;
  const sections = { ...DEFAULT_SETTINGS.sections, ...reglages.sections };

  return (
    <CoqueSite accent={accent}>
      <ProgressionVisite />
      <ZoneBlocs blocs={blocs["homepage-before-hero"] ?? []} />
      <Ouverture quiz={sections.features} />
      <Accompagnement />
      <ZoneBlocs blocs={blocs["homepage-top"] ?? []} />
      {sections.features && <Programme />}
      {sections.courses && <FormationsALaUne />}
      {sections.how && <AVosCouleurs />}
      <ZoneBlocs blocs={blocs["homepage-after-courses"] ?? []} />
      {sections.builder && <ZeroCommission />}
      {sections.testimonials && <AvisFormateurs avis={reglages.avis ?? []} />}
      <Offres />
      <ZoneBlocs blocs={blocs["homepage-after-builder"] ?? []} />
      <Questions />
      {sections.cta && <FinDeVisite />}
      <ZoneBlocs blocs={blocs["homepage"] ?? []} />
    </CoqueSite>
  );
}
