import type { Metadata } from "next";

// Page de passage, atteinte par un lien à usage unique reçu par email.
// Elle n'a rien à faire dans un index.
export const metadata: Metadata = {
  title: "Vérification de l'adresse email",
  robots: { index: false, follow: false },
};

export default function VerifyEmailLayout({ children }: { children: React.ReactNode }) {
  return children;
}
