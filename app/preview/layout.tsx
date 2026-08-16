import type { Metadata } from "next";

// Aperçu réservé au formateur : même contenu que la fiche publique, à une
// autre adresse. Laissé indexable, il ferait doublon avec `/share/…` et les
// deux se disputeraient la même place.
export const metadata: Metadata = {
  title: "Aperçu de la formation",
  robots: { index: false, follow: false },
};

export default function PreviewLayout({ children }: { children: React.ReactNode }) {
  return children;
}
