import type { Metadata } from "next";
import { metadonneesPage } from "@/lib/seo";

// Volontairement hors index : personne n'arrive utilement sur un formulaire
// de connexion depuis une recherche, et cette page diluerait la marque en se
// plaçant devant l'accueil sur une requête au nom du site.
export const metadata: Metadata = metadonneesPage({
  titre: "Connexion",
  description: "Accédez à votre espace AI Darasa.",
  chemin: "/login",
  indexable: false,
});

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
