"use client";

import { Academie } from "@/components/landing/academie";

import * as React from "react";
import { Plus } from "lucide-react";
import { PricingPlans } from "@/components/pricing-plans";
import { CoqueSite } from "@/components/landing/chrome";
import { CATALOGUE_DEFAUT, fetchCatalogue, type Catalogue } from "@/lib/plans";

// Page publique des tarifs : ce que paie une organisation pour diffuser ses
// formations. Les étudiants, eux, paient la formation à leur organisme.

export default function TarifsPage() {
  const [cat, setCat] = React.useState<Catalogue>(CATALOGUE_DEFAUT);

  React.useEffect(() => {
    fetchCatalogue().then(setCat).catch(() => {});
  }, []);

  return (
    <CoqueSite>
      <section className="drs-page-tete">
        <Academie sujet="toque" />
        <div className="drs-shell drs-entree">
          <h1 className="drs-h1">{cat.textes.titre}</h1>
          <p className="drs-chapeau">{cat.textes.sousTitre}</p>
        </div>
      </section>

      <section style={{ paddingBottom: "clamp(3rem, 6vw, 5rem)" }}>
        <div className="drs-shell">
          <PricingPlans />
        </div>
      </section>

      {cat.faq.length > 0 && (
        <section className="drs-section drs-section--blanche">
          <div className="drs-shell drs-faq">
            <h2 className="drs-h2">Questions fréquentes</h2>
            <div>
              {cat.faq.map(({ q, r }, i) => (
                <details key={i} className="drs-question" open={i === 0}>
                  <summary>
                    {q}
                    <Plus size={20} aria-hidden />
                  </summary>
                  <p>{r}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      )}
    </CoqueSite>
  );
}
