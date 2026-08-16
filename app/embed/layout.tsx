import type { Metadata } from "next";

// Version destinée à être affichée DANS le site d'un tiers. Elle ne doit
// jamais apparaître seule dans les résultats à la place de la fiche.
export const metadata: Metadata = {
  title: "Formation intégrée",
  robots: { index: false, follow: false },
};

export default function EmbedLayout({ children }: { children: React.ReactNode }) {
  return children;
}
