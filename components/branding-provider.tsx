"use client";

import * as React from "react";
import { hexToHslTriplet } from "@/lib/utils";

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

/**
 * Marque blanche multi-tenant : applique dynamiquement les couleurs
 * de l'organisation via les variables CSS --brand-primary / --brand-secondary.
 * En production, la valeur initiale vient de la table `organizations`.
 */
export function BrandingProvider({ children }: { children: React.ReactNode }) {
  const [branding, setBrandingState] = React.useState<Branding>(DEFAULT_BRANDING);

  React.useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) setBrandingState({ ...DEFAULT_BRANDING, ...JSON.parse(saved) });
    } catch {}
  }, []);

  React.useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--brand-primary", hexToHslTriplet(branding.primaryColor));
    root.style.setProperty("--brand-secondary", hexToHslTriplet(branding.secondaryColor));
  }, [branding.primaryColor, branding.secondaryColor]);

  const setBranding = React.useCallback((partial: Partial<Branding>) => {
    setBrandingState((prev) => {
      const next = { ...prev, ...partial };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const resetBranding = React.useCallback(() => {
    setBrandingState(DEFAULT_BRANDING);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
  }, []);

  return (
    <BrandingContext.Provider value={{ branding, setBranding, resetBranding }}>
      {children}
    </BrandingContext.Provider>
  );
}
