import type { Metadata } from "next";
import { metadonneesPage } from "@/lib/seo";

export const metadata: Metadata = metadonneesPage({
  titre: "Questions fréquentes",
  description:
    "Comment créer une formation avec l'IA, importer vos documents, générer une voix off, délivrer des certificats : les réponses aux questions les plus posées sur AI Darasa.",
  chemin: "/faq",
});

export default function FaqLayout({ children }: { children: React.ReactNode }) {
  return children;
}
