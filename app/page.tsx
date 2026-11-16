"use client";

import * as React from "react";
import { BlockRenderer } from "@/components/block-renderer";
import type { PageBlock } from "@/lib/site-pages";
import { EnTeteSite, PiedDePageSite } from "@/components/landing/chrome";
import { PREMIUM_ACCENT, PremiumBusiness, PremiumEditorial, PremiumExperience, PremiumFaq, PremiumFinalCta, PremiumHero, PremiumPricing, PremiumTestimonials, PremiumValue, ScrollProgress } from "@/components/landing/premium";
import { DEFAULT_SETTINGS, fetchHomepageSettings, loadHomepageSettings, type HomepageSettings } from "@/lib/homepage-settings";
import "@/components/landing/premium.css";

const ZONES = ["homepage-before-hero", "homepage-top", "homepage-after-courses", "homepage-after-builder", "homepage"] as const;
type Zone = (typeof ZONES)[number];

function ZoneBlocs({ blocs }: { blocs: PageBlock[] }) {
  if (!blocs.length) return null;
  return <section className="pd-custom-blocks"><div className="prose prose-invert max-w-none"><BlockRenderer blocks={blocs} /></div></section>;
}

export default function Accueil() {
  const [reglages, setReglages] = React.useState<HomepageSettings>(DEFAULT_SETTINGS);
  const [blocs, setBlocs] = React.useState<Partial<Record<Zone, PageBlock[]>>>({});

  React.useEffect(() => {
    let alive = true;
    setReglages(loadHomepageSettings());
    fetchHomepageSettings().then(s => { if (alive) setReglages(s); }).catch(() => {});
    fetch("/api/public/pages", { cache: "no-store" }).then(r => r.json()).then(data => {
      if (!alive) return;
      const pages = (data?.pages ?? {}) as Record<string, { blocks?: PageBlock[] }>;
      const found: Partial<Record<Zone, PageBlock[]>> = {};
      for (const zone of ZONES) if (Array.isArray(pages[zone]?.blocks)) found[zone] = pages[zone].blocks;
      setBlocs(found);
    }).catch(() => {});
    return () => { alive = false; };
  }, []);

  React.useEffect(() => {
    const html = document.documentElement;
    const { body } = document;
    const previous = { html: html.style.backgroundColor, body: body.style.backgroundColor };
    html.style.backgroundColor = "#101e25";
    body.style.backgroundColor = "#101e25";
    return () => { html.style.backgroundColor = previous.html; body.style.backgroundColor = previous.body; };
  }, []);

  // Replace the former default orange; preserve other custom admin accents.
  const accent = reglages.accentColor && reglages.accentColor !== DEFAULT_SETTINGS.accentColor ? reglages.accentColor : PREMIUM_ACCENT;
  const sections = { ...DEFAULT_SETTINGS.sections, ...reglages.sections };

  return <div className="premium-site" style={{ "--pd-accent": accent } as React.CSSProperties}>
    <a className="pd-skip-link" href="#main-content">Aller au contenu</a>
    <ScrollProgress />
    <EnTeteSite accent={accent} premium />
    <main id="main-content">
      <ZoneBlocs blocs={blocs["homepage-before-hero"] ?? []} />
      <PremiumHero />
      <ZoneBlocs blocs={blocs["homepage-top"] ?? []} />
      {sections.features && <PremiumValue />}
      {sections.how && <PremiumExperience settings={reglages} />}
      <ZoneBlocs blocs={blocs["homepage-after-courses"] ?? []} />
      {sections.profiles && <PremiumEditorial heroImage={reglages.heroImage} />}
      {sections.builder && <PremiumBusiness />}
      {sections.testimonials && <PremiumTestimonials avis={reglages.avis ?? []} />}
      <PremiumPricing />
      <ZoneBlocs blocs={blocs["homepage-after-builder"] ?? []} />
      <PremiumFaq />
      {sections.cta && <PremiumFinalCta />}
      <ZoneBlocs blocs={blocs["homepage"] ?? []} />
    </main>
    <PiedDePageSite premium />
  </div>;
}
