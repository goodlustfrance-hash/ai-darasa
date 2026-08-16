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
  { id: "d1", type: "heading" as const, level: 2 as const, text: "Politique de confidentialité" },
  { id: "d2", type: "text" as const, text: "Dernière mise à jour : " + new Date().toLocaleDateString("fr-FR") },
  { id: "d3", type: "heading" as const, level: 3 as const, text: "1. Données collectées" },
  { id: "d4", type: "text" as const, text: "Nous collectons uniquement les données nécessaires au fonctionnement de la plateforme : nom, adresse email, progression dans les cours. Aucune donnée sensible n'est collectée sans votre consentement explicite." },
  { id: "d5", type: "heading" as const, level: 3 as const, text: "2. Utilisation des données" },
  { id: "d6", type: "text" as const, text: "Vos données sont utilisées exclusivement pour :\n• Gérer votre compte et votre progression\n• Générer vos certificats de formation\n• Améliorer nos services\n\nVos données ne sont jamais vendues à des tiers." },
  { id: "d7", type: "heading" as const, level: 3 as const, text: "3. Cookies" },
  { id: "d8", type: "text" as const, text: "Nous utilisons des cookies fonctionnels essentiels pour maintenir votre session. Aucun cookie de tracking tiers n'est utilisé." },
  { id: "d9", type: "heading" as const, level: 3 as const, text: "4. Vos droits" },
  { id: "d10", type: "text" as const, text: "Conformément au RGPD, vous avez le droit d'accéder, rectifier ou supprimer vos données. Contactez-nous via la page Contact pour exercer ces droits." },
];

export default function PrivacyPage() {
  const [page, setPage] = React.useState<SitePage | null>(null);

  React.useEffect(() => {
    setPage(loadPage("privacy"));
    // Puis la version publiee par le Super Admin, qui fait autorite :
    // sans elle, seuls les blocs saisis sur CE navigateur apparaissaient.
    fetchPage("privacy").then(setPage).catch(() => {});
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
          <h1 className="text-4xl font-extrabold tracking-tight">Confidentialité</h1>
          <p className="mt-3 text-blue-200/80">Comment nous protégeons vos données</p>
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
