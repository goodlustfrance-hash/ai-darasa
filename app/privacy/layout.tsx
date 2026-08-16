import type { Metadata } from "next";
import { metadonneesPage } from "@/lib/seo";

export const metadata: Metadata = metadonneesPage({
  titre: "Politique de confidentialité",
  description:
    "Quelles données AI Darasa collecte, pourquoi, combien de temps elles sont conservées, et comment exercer vos droits d'accès et de suppression.",
  chemin: "/privacy",
});

export default function PrivacyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
