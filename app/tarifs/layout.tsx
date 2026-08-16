import type { Metadata } from "next";
import { metadonneesPage } from "@/lib/seo";

export const metadata: Metadata = metadonneesPage({
  titre: "Tarifs et formules",
  description:
    "Les formules AI Darasa pour organismes de formation et entreprises : nombre de formations, comptes administrateurs et fonctions incluses. Sans engagement.",
  chemin: "/tarifs",
});

export default function TarifsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
