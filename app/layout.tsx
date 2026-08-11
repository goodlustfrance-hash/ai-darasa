import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { BrandingProvider } from "@/components/branding-provider";
import { LangProvider } from "@/lib/i18n";
import { AutoTranslate } from "@/lib/auto-translate";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: "AI Darasa — Plateforme E-Learning propulsée par l'IA",
  description:
    "Créez des cours complets en quelques minutes grâce à l'IA : ingestion de documents, génération de leçons, quiz, voix off et certificats.",
  // Icône d'onglet. `public/logo.png` n'est pas carré (1056 × 576) : les
  // navigateurs le mettent à l'échelle sans le déformer. Pour un rendu plus
  // net à 32 px, déposer un `logo-icon.png` carré dans `public/` et le
  // référencer ici à la place.
  icons: {
    icon: [{ url: "/logo.png", type: "image/png" }],
    shortcut: "/logo.png",
    apple: "/logo.png",
  },
};

// La balise générée par défaut ne portait que `width=device-width`, sans
// `initial-scale`. Certains navigateurs mobiles appliquent alors leur propre
// échelle initiale : la page démarre zoomée et sa partie droite reste hors
// écran. `maximumScale` est volontairement omis pour ne pas désactiver le
// zoom des personnes qui en ont besoin.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <body className={`${inter.variable} font-sans`}>
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
          <LangProvider>
            {/* Traduit l'interface affichée dès qu'une autre langue est
                choisie. Inerte en français : aucun coût, aucun effet. */}
            <AutoTranslate />
            <BrandingProvider>{children}</BrandingProvider>
          </LangProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
