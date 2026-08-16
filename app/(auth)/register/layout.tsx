import type { Metadata } from "next";
import { metadonneesPage } from "@/lib/seo";

// Indexée, elle : c'est une page d'entrée légitime — quelqu'un qui cherche
// « créer un compte AI Darasa » veut atterrir exactement ici.
export const metadata: Metadata = metadonneesPage({
  titre: "Créer un compte",
  description:
    "Ouvrez votre compte AI Darasa : rejoignez un organisme de formation ou créez le vôtre, et publiez votre première formation générée par l'IA.",
  chemin: "/register",
});

export default function RegisterLayout({ children }: { children: React.ReactNode }) {
  return children;
}
