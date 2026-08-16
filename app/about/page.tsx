"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BlockRenderer } from "@/components/block-renderer";
import { fetchPage, loadPage } from "@/lib/site-pages";
import type { SitePage } from "@/lib/site-pages";

const DEFAULT_CONTENT = [
  { id: "d1", type: "heading" as const, level: 2 as const, text: "À propos de AI Darasa" },
  { id: "d2", type: "text" as const, text: "AI Darasa est une plateforme d'apprentissage en ligne propulsée par l'intelligence artificielle, conçue pour rendre la formation accessible à tous, partout en Afrique et dans le monde.\n\nNotre mission est de démocratiser l'accès au savoir en combinant la puissance de l'IA avec des méthodes pédagogiques éprouvées." },
  { id: "d3", type: "heading" as const, level: 3 as const, text: "Notre vision" },
  { id: "d4", type: "text" as const, text: "Nous croyons que chaque personne mérite d'accéder à une formation de qualité, quelle que soit sa localisation géographique ou sa situation économique." },
];

export default function AboutPage() {
  const [page, setPage] = React.useState<SitePage | null>(null);

  React.useEffect(() => {
    setPage(loadPage("about"));
    // Puis la version publiee par le Super Admin, qui fait autorite :
    // sans elle, seuls les blocs saisis sur CE navigateur apparaissaient.
    fetchPage("about").then(setPage).catch(() => {});
  }, []);

  const blocks = page?.blocks.length ? page.blocks : DEFAULT_CONTENT;

  return (
    <div className="min-h-screen bg-white text-gray-900">
      <header className="sticky top-0 z-50 border-b border-gray-200 bg-white/95 shadow-sm backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4">
          <Link href="/" className="shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="AI Darasa" className="h-9 w-auto object-contain" />
          </Link>
          <div className="flex-1" />
          <Button variant="ghost" size="sm" asChild>
            <Link href="/"><ArrowLeft className="h-4 w-4" /> Accueil</Link>
          </Button>
        </div>
      </header>

      <section className="bg-[#0f1f3d] py-14 text-white">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}
          className="mx-auto max-w-3xl px-4 text-center">
          <h1 className="text-4xl font-extrabold tracking-tight">À propos</h1>
          <p className="mt-3 text-blue-200/80">Découvrez notre mission et notre vision</p>
        </motion.div>
      </section>

      <main className="mx-auto max-w-3xl px-4 py-16">
        <BlockRenderer blocks={blocks} />
      </main>

      <footer className="border-t bg-[#0a1628] py-8 text-center text-sm text-blue-300/60">
        <p>© {new Date().getFullYear()} AI Darasa. Tous droits réservés.</p>
        <div className="mt-3 flex justify-center gap-5 text-xs">
          <Link href="/" className="hover:text-white transition-colors">Accueil</Link>
          <Link href="/contact" className="hover:text-white transition-colors">Contact</Link>
        </div>
      </footer>
    </div>
  );
}
