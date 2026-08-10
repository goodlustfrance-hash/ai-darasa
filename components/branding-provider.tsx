"use client";

import * as React from "react";
import { hexToHslTriplet } from "@/lib/utils";
import { sessionOrgId } from "@/lib/role";

interface Branding {
  name: string;
  logoUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  domain: string;
}

const DEFAULT_BRANDING: Branding = {
  name: "AI Darasa",
  logoUrl: null,
  primaryColor: "#8b5cf6",
  secondaryColor: "#06b6d4",
  domain: "",
};

interface BrandingContextValue {
  branding: Branding;
  setBranding: (b: Partial<Branding>) => void;
  resetBranding: () => void;
}

const BrandingContext = React.createContext<BrandingContextValue>({
  branding: DEFAULT_BRANDING,
  setBranding: () => {},
  resetBranding: () => {},
});

export function useBranding() {
  return React.useContext(BrandingContext);
}

const STORAGE_KEY = "ai-darasa-branding";

/** Une clé par organisation : sans cela, le logo et les couleurs du dernier
 *  Admin PRO connecté restaient affichés pour le compte suivant. */
function cleStockage(orgId: string | null) {
  return orgId ? `${STORAGE_KEY}-${orgId}` : STORAGE_KEY;
}

/**
 * Marque blanche multi-tenant : applique dynamiquement les couleurs
 * de l'organisation via les variables CSS --brand-primary / --brand-secondary.
 * En production, la valeur initiale vient de la table `organizations`.
 */
export function BrandingProvider({ children }: { children: React.ReactNode }) {
  const [branding, setBrandingState] = React.useState<Branding>(DEFAULT_BRANDING);
  const [cle, setCle] = React.useState(STORAGE_KEY);

  React.useEffect(() => {
    let annule = false;

    sessionOrgId().then((orgId) => {
      if (annule) return;
      const k = cleStockage(orgId);
      setCle(k);
      try {
        // Reprise de l'ancienne clé unique, pour ne pas perdre la
        // configuration des organisations déjà personnalisées.
        const saved = localStorage.getItem(k) ?? (orgId ? localStorage.getItem(STORAGE_KEY) : null);
        setBrandingState(saved ? { ...DEFAULT_BRANDING, ...JSON.parse(saved) } : DEFAULT_BRANDING);
      } catch {}
    });

    return () => {
      annule = true;
    };
  }, []);

  React.useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--brand-primary", hexToHslTriplet(branding.primaryColor));
    root.style.setProperty("--brand-secondary", hexToHslTriplet(branding.secondaryColor));
  }, [branding.primaryColor, branding.secondaryColor]);

  const setBranding = React.useCallback(
    (partial: Partial<Branding>) => {
      setBrandingState((prev) => {
        const next = { ...prev, ...partial };
        try {
          localStorage.setItem(cle, JSON.stringify(next));
        } catch {}
        return next;
      });
    },
    [cle]
  );

  const resetBranding = React.useCallback(() => {
    setBrandingState(DEFAULT_BRANDING);
    try {
      localStorage.removeItem(cle);
    } catch {}
  }, [cle]);

  return (
    <BrandingContext.Provider value={{ branding, setBranding, resetBranding }}>
      {children}
    </BrandingContext.Provider>
  );
}
