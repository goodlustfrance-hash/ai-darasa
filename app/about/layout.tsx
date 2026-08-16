import type { Metadata } from "next";
import { metadonneesPage } from "@/lib/seo";

export const metadata: Metadata = metadonneesPage({
  titre: "À propos",
  description:
    "AI Darasa est une plateforme de formation en ligne qui transforme vos documents en parcours pédagogiques complets grâce à l'intelligence artificielle.",
  chemin: "/about",
});

export default function AboutLayout({ children }: { children: React.ReactNode }) {
  return children;
}
