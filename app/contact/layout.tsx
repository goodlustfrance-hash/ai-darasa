import type { Metadata } from "next";
import { metadonneesPage } from "@/lib/seo";

export const metadata: Metadata = metadonneesPage({
  titre: "Contact",
  description:
    "Une question sur AI Darasa, une demande de démonstration ou un devis pour votre organisme de formation ? Écrivez-nous, nous répondons sous 48 heures ouvrées.",
  chemin: "/contact",
});

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return children;
}
