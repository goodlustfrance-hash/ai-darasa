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
  { id: "d1", type: "heading" as const, level: 2 as const, text: "Questions fréquentes" },
  { id: "d2", type: "heading" as const, level: 3 as const, text: "La plateforme est-elle gratuite ?" },
  { id: "d3", type: "text" as const, text: "Oui, l'accès de base est entièrement gratuit pour les formateurs et les apprenants. Des formules avancées (marque blanche, analytics, export) sont disponibles pour les organisations." },
  { id: "d4", type: "heading" as const, level: 3 as const, text: "Comment créer un cours ?" },
  { id: "d5", type: "text" as const, text: "Connectez-vous en tant qu'Admin PRO, accédez au Course Builder et entrez simplement votre sujet. L'IA génère le plan, le contenu et la voix off en quelques secondes." },
  { id: "d6", type: "heading" as const, level: 3 as const, text: "Puis-je intégrer AI Darasa à mon site ?" },
  { id: "d7", type: "text" as const, text: "Oui, via un simple code iframe ou Web Component disponible dans la section Export & Embed de votre tableau de bord." },
];

export default function FaqPage() {
  const [page, setPage] = React.useState<SitePage | null>(null);

  React.useEffect(() => {
    setPage(loadPage("faq"));
    // Puis la version publiee par le Super Admin, qui fait autorite :
    // sans elle, seuls les blocs saisis sur CE navigateur apparaissaient.
    fetchPage("faq").then(setPage).catch(() => {});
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
          <h1 className="text-4xl font-extrabold tracking-tight">FAQ</h1>
          <p className="mt-3 text-blue-200/80">Toutes vos questions, nos réponses</p>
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
