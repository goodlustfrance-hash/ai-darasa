import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { BrandingProvider } from "@/components/branding-provider";
import { LangProvider } from "@/lib/i18n";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: "AI Darasa — Plateforme E-Learning propulsée par l'IA",
  description:
    "Créez des cours complets en quelques minutes grâce à l'IA : ingestion de documents, génération de leçons, quiz, voix off et certificats.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <body className={`${inter.variable} font-sans`}>
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
          <LangProvider>
            <BrandingProvider>{children}</BrandingProvider>
          </LangProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
