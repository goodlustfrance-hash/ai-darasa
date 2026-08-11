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
  /** Modification locale immédiate (aperçu en direct) */
  setBranding: (b: Partial<Branding>) => void;
  /** Enregistrement sur l'organisation — visible par tous */
  saveBranding: () => Promise<void>;
  resetBranding: () => void;
  /** La marque est-elle partagée (base) ou seulement locale (démo) ? */
  persisted: boolean;
}

const BrandingContext = React.createContext<BrandingContextValue>({
  branding: DEFAULT_BRANDING,
  setBranding: () => {},
  saveBranding: async () => {},
  resetBranding: () => {},
  persisted: false,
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
  const [persisted, setPersisted] = React.useState(false);

  React.useEffect(() => {
    let annule = false;

    (async () => {
      // 1. La marque de l'organisation, si la session en a une : c'est elle
      //    qui fait foi, et c'est elle que voient les étudiants.
      try {
        const res = await fetch("/api/admin/branding", { cache: "no-store" });
        const data = await res.json();
        if (annule) return;
        if (data?.branding) {
          setBrandingState({ ...DEFAULT_BRANDING, ...data.branding });
          setPersisted(true);
          return;
        }
      } catch {
        // Hors session ou base absente : repli local ci-dessous
      }
      if (annule) return;

      // 2. Sinon, le navigateur — mode démonstration
      const orgId = await sessionOrgId();
      if (annule) return;
      const k = cleStockage(orgId);
      setCle(k);
      try {
        // Reprise de l'ancienne clé unique, pour ne pas perdre la
        // configuration des organisations déjà personnalisées.
        const saved = localStorage.getItem(k) ?? (orgId ? localStorage.getItem(STORAGE_KEY) : null);
        setBrandingState(saved ? { ...DEFAULT_BRANDING, ...JSON.parse(saved) } : DEFAULT_BRANDING);
      } catch {}
    })();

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

  /** Publie la marque sur l'organisation : fiches partagées, catalogue, étudiants. */
  const saveBranding = React.useCallback(async () => {
    const res = await fetch("/api/admin/branding", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(branding),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error ?? "Enregistrement impossible.");
    setPersisted(true);
  }, [branding]);

  const resetBranding = React.useCallback(() => {
    setBrandingState(DEFAULT_BRANDING);
    try {
      localStorage.removeItem(cle);
    } catch {}
  }, [cle]);

  return (
    <BrandingContext.Provider
      value={{ branding, setBranding, saveBranding, resetBranding, persisted }}
    >
      {children}
    </BrandingContext.Provider>
  );
}
