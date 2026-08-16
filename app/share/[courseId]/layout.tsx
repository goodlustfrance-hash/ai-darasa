import type { Metadata } from "next";

// Ancienne adresse : elle redirige presque toujours vers la belle adresse,
// qui porte désormais les métadonnées et le balisage de la formation.
// Ce qui subsiste ici ne sert qu'au cas de repli — une formation sans slug.
// Hors index, pour ne jamais concurrencer l'adresse de référence.
export const metadata: Metadata = {
  title: "Formation",
  robots: { index: false, follow: true },
};

export default function ShareLayout({ children }: { children: React.ReactNode }) {
  return children;
}
