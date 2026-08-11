"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PricingPlans } from "@/components/pricing-plans";

// Page publique des tarifs : ce que paie une organisation pour diffuser ses
// formations. Les étudiants, eux, paient la formation à leur organisme.

export default function TarifsPage() {
  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <header className="sticky top-0 z-50 border-b border-gray-200 bg-white/95 shadow-sm backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4">
          <Link href="/" className="shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="AI Darasa" className="h-9 w-auto object-contain" />
          </Link>
          <div className="flex-1" />
          <Button variant="ghost" size="sm" asChild>
            <Link href="/">
              <ArrowLeft className="h-4 w-4" /> Accueil
            </Link>
          </Button>
        </div>
      </header>

      <section className="bg-[#0f1f3d] py-14 text-white">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="mx-auto max-w-3xl px-4 text-center"
        >
          <h1 className="text-4xl font-extrabold tracking-tight">Tarifs</h1>
          <p className="mt-3 text-blue-200/80">
            Une formule par taille d&apos;organisme. Vos formations, votre marque, vos
            étudiants — et vos propres clés d&apos;IA.
          </p>
        </motion.div>
      </section>

      <main className="mx-auto max-w-6xl px-4 py-16">
        <PricingPlans actionLabel="Commencer" />

        <div className="mx-auto mt-16 max-w-3xl space-y-6">
          <h2 className="text-center text-2xl font-extrabold text-[#0f1f3d]">
            Questions fréquentes
          </h2>
          {[
            {
              q: "Les frais d'IA sont-ils compris ?",
              r: "Non, et c'est volontaire : chaque organisation branche ses propres clés (Gemini, OpenAI, Mistral, OpenRouter…) et paie sa consommation directement au fournisseur, au prix coûtant. Vous ne payez ici que la plateforme.",
            },
            {
              q: "Puis-je faire payer mes formations à mes étudiants ?",
              r: "Oui. Chaque formation a son prix et sa devise, ou reste gratuite. L'argent va à votre organisation.",
            },
            {
              q: "Que se passe-t-il si je dépasse les limites de ma formule ?",
              r: "Rien ne s'efface. Vous êtes prévenu et vous pouvez passer à la formule supérieure ; le reliquat de la période en cours est déduit.",
            },
            {
              q: "La licence à vie est-elle vraiment sans échéance ?",
              r: "Oui. Un paiement unique, aucun renouvellement, et toutes les évolutions futures de la plateforme comprises.",
            },
          ].map(({ q, r }) => (
            <div key={q} className="rounded-xl border border-gray-200 bg-white p-5">
              <p className="font-semibold text-[#0f1f3d]">{q}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-gray-600">{r}</p>
            </div>
          ))}
        </div>
      </main>

      <footer className="border-t bg-[#0a1628] py-8 text-center text-sm text-blue-300/60">
        <p>© {new Date().getFullYear()} AI Darasa. Tous droits réservés.</p>
      </footer>
    </div>
  );
}
