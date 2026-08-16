import type { Metadata } from "next";
import { metadonneesPage } from "@/lib/seo";

export const metadata: Metadata = metadonneesPage({
  titre: "Mentions légales",
  description:
    "Éditeur du site, hébergement, conditions d'utilisation et responsabilités de la plateforme de formation AI Darasa.",
  chemin: "/terms",
});

export default function TermsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
