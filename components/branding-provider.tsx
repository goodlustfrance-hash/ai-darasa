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
  /**
   * Des retouches attendent-elles d'être enregistrées ?
   *
   * L'aperçu est appliqué en direct à toute l'interface : un logo importé
   * apparaît aussitôt dans la barre latérale, ce qui ressemble beaucoup à
   * un enregistrement réussi. Il n'en est rien tant que « Enregistrer ma
   * marque » n'a pas été cliqué, et la base restait vide sans que rien ne
   * le signale.
   */
  modifie: boolean;
}

const BrandingContext = React.createContext<BrandingContextValue>({
  branding: DEFAULT_BRANDING,
  setBranding: () => {},
  saveBranding: async () => {},
  resetBranding: () => {},
  persisted: false,
  modifie: false,
});

export function useBranding() {
  return React.useContext(BrandingContext);
}

const STORAGE_KEY = "ai-darasa-branding";

/**
 * Une clé par organisation.
 *
 * ⚠️ Un compte SANS organisation — le Super Admin — a lui aussi sa propre
 * clé, et surtout PAS la clé générique. Celle-ci était le dépotoir commun :
 * l'aperçu en direct d'un Admin PRO s'y écrivait (voir plus bas), et le
 * Super Admin, qui n'a pas d'organisation, la relisait ensuite. Sa console
 * portait donc le logo du dernier client passé sur ce navigateur — un logo
 * que la base ne contenait même pas, puisqu'il n'avait jamais été enregistré.
 */
function cleStockage(orgId: string | null) {
  return orgId ? `${STORAGE_KEY}-${orgId}` : `${STORAGE_KEY}-sans-organisation`;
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
  const [modifie, setModifie] = React.useState(false);

  React.useEffect(() => {
    let annule = false;

    (async () => {
      // 0. La clé de stockage AVANT tout le reste.
      //
      //    Elle n'était fixée que dans la branche de repli. Quand la base
      //    répondait — le cas normal d'un Admin PRO — la fonction sortait
      //    ligne plus bas, et `cle` gardait sa valeur initiale : la clé
      //    générique. Chaque retouche de l'aperçu écrivait alors le logo et
      //    les couleurs du client dans un tiroir partagé par tous les
      //    comptes de ce navigateur.
      const orgId = await sessionOrgId();
      if (annule) return;
      const k = cleStockage(orgId);
      setCle(k);

      // Reprise de l'ancienne clé unique, pour ne pas perdre la
      // configuration des organisations déjà personnalisées — puis on
      // l'efface, afin que le dépotoir ne resserve plus jamais.
      try {
        const legs = orgId ? localStorage.getItem(STORAGE_KEY) : null;
        if (legs && !localStorage.getItem(k)) localStorage.setItem(k, legs);
        localStorage.removeItem(STORAGE_KEY);
      } catch {}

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
      try {
        const saved = localStorage.getItem(k);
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
      setModifie(true);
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
    setModifie(false);
  }, [branding]);

  const resetBranding = React.useCallback(() => {
    setBrandingState(DEFAULT_BRANDING);
    setModifie(true);
    try {
      localStorage.removeItem(cle);
    } catch {}
  }, [cle]);

  return (
    <BrandingContext.Provider
      value={{ branding, setBranding, saveBranding, resetBranding, persisted, modifie }}
    >
      {children}
    </BrandingContext.Provider>
  );
}
