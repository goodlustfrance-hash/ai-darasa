import type { Metadata } from "next";
import { metadonneesPage } from "@/lib/seo";

// Coque serveur : elle ne rend rien, elle porte les métadonnées que la page
// — cliente — ne peut pas déclarer elle-même.
export const metadata: Metadata = metadonneesPage({
  titre: "Toutes les formations",
  description:
    "Parcourez le catalogue complet des formations publiées sur AI Darasa : bureautique, sécurité, langues, métiers. Filtrez par organisme et inscrivez-vous en ligne.",
  chemin: "/formations",
});

export default function FormationsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
