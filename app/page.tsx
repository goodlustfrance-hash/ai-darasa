"use client";

import Link from "next/link";
import {
  ArrowRight,
  Bot,
  FileText,
  Globe,
  GraduationCap,
  Languages,
  LayoutTemplate,
  Mic,
  Palette,
  ShieldCheck,
  Sparkles,
  Award,
} from "lucide-react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "@/components/theme-toggle";
import { FadeIn, StaggerContainer, StaggerItem } from "@/components/animations";
import { demoCourses } from "@/lib/demo-data";

const FEATURES = [
  {
    icon: FileText,
    title: "Ingestion multi-sources",
    desc: "PDF, DOCX, pages web et vidéos analysés automatiquement par le moteur IA.",
  },
  {
    icon: Bot,
    title: "Génération Gemini 1.5 Pro",
    desc: "Modules, leçons, exercices et quiz structurés en quelques secondes.",
  },
  {
    icon: Mic,
    title: "Voix off FR / EN",
    desc: "Narration naturelle générée par Edge-TTS pour chaque leçon.",
  },
  {
    icon: Languages,
    title: "Sous-titres WebVTT",
    desc: "Sous-titres synchronisés en français et en anglais, générés automatiquement.",
  },
  {
    icon: LayoutTemplate,
    title: "Éditeur Drag & Drop",
    desc: "Texte, images, vidéos, PDF, quiz et blocs de code — réorganisés à la souris.",
  },
  {
    icon: Palette,
    title: "Marque blanche",
    desc: "Logo, couleurs et domaine dédiés pour chaque client PRO.",
  },
  {
    icon: Globe,
    title: "Export Iframe & Widget",
    desc: "Intégrez vos cours sur n'importe quel site, données synchronisées.",
  },
  {
    icon: Award,
    title: "Certificats PDF",
    desc: "Certificat de réussite généré et téléchargeable en fin de parcours.",
  },
];

export default function LandingPage() {
  return (
    <div className="bg-aurora min-h-screen">
      {/* Header */}
      <header className="glass sticky top-0 z-50 border-b">
        <div className="container flex h-16 items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[hsl(var(--brand-primary))] to-[hsl(var(--brand-secondary))] text-white shadow-lg shadow-primary/30">
              <GraduationCap className="h-5 w-5" />
            </span>
            <span className="text-lg font-bold tracking-tight">AI Darasa</span>
          </Link>
          <nav className="flex items-center gap-2">
            <ThemeToggle />
            <Button variant="ghost" asChild>
              <Link href="/login">Connexion</Link>
            </Button>
            <Button variant="gradient" asChild>
              <Link href="/register">
                Commencer <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section className="container flex flex-col items-center py-24 text-center md:py-32">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5 }}
        >
          <Badge className="mb-6 gap-1.5 px-4 py-1.5 text-sm">
            <Sparkles className="h-3.5 w-3.5" />
            Propulsé par Google Gemini 1.5 Pro
          </Badge>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          className="max-w-3xl text-4xl font-bold tracking-tight md:text-6xl"
        >
          Transformez vos documents en{" "}
          <span className="text-gradient">cours complets</span> en quelques
          minutes
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="mt-6 max-w-2xl text-lg text-muted-foreground"
        >
          AI Darasa ingère vos PDF, DOCX, pages web et vidéos, puis génère des
          parcours structurés avec leçons, quiz, voix off et certificats.
          Marque blanche incluse pour vos clients.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="mt-10 flex flex-wrap items-center justify-center gap-4"
        >
          <Button variant="gradient" size="lg" asChild>
            <Link href="/admin-pro/builder">
              <Sparkles className="h-4 w-4" /> Générer un cours avec l&apos;IA
            </Link>
          </Button>
          <Button variant="outline" size="lg" asChild>
            <Link href="/student">Voir la démo étudiant</Link>
          </Button>
        </motion.div>

        {/* Aperçu des 3 espaces */}
        <StaggerContainer className="mt-20 grid w-full max-w-4xl gap-4 md:grid-cols-3">
          {[
            { href: "/admin-super", label: "Super Admin", icon: ShieldCheck, desc: "Vue globale de la plateforme" },
            { href: "/admin-pro", label: "Admin PRO", icon: Palette, desc: "Marque blanche & Course Builder" },
            { href: "/student", label: "Étudiant", icon: GraduationCap, desc: "Apprentissage & certificats" },
          ].map((item) => (
            <StaggerItem key={item.href}>
              <Link
                href={item.href}
                className="glass group flex flex-col items-center gap-2 rounded-xl p-6 transition-all hover:-translate-y-1 hover:shadow-xl hover:shadow-primary/10"
              >
                <item.icon className="h-7 w-7 text-primary transition-transform group-hover:scale-110" />
                <span className="font-semibold">{item.label}</span>
                <span className="text-xs text-muted-foreground">{item.desc}</span>
              </Link>
            </StaggerItem>
          ))}
        </StaggerContainer>
      </section>

      {/* Galerie de cours */}
      <section className="container pb-24">
        <FadeIn className="mb-10 text-center">
          <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
            Des cours <span className="text-gradient">magnifiques</span>, générés en quelques minutes
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-muted-foreground">
            Couvertures, leçons illustrées, vidéos intégrées et quiz interactifs — le
            tout structuré automatiquement par l&apos;IA.
          </p>
        </FadeIn>
        <div className="grid gap-5 md:grid-cols-3">
          {demoCourses.map((course, i) => (
            <FadeIn key={course.id} delay={i * 0.08}>
              <Link
                href={`/student/player/${course.id}`}
                className="group relative block h-64 overflow-hidden rounded-2xl border shadow-lg transition-all hover:-translate-y-1.5 hover:shadow-2xl hover:shadow-primary/20"
              >
                {course.cover_image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={course.cover_image}
                    alt={course.title}
                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-110"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-5 text-white">
                  <Badge className="mb-2 border-white/20 bg-white/15 text-white backdrop-blur">
                    {course.modules.length} modules
                  </Badge>
                  <h3 className="text-lg font-bold leading-snug drop-shadow">
                    {course.title}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-sm text-white/75">
                    {course.description}
                  </p>
                </div>
              </Link>
            </FadeIn>
          ))}
        </div>
      </section>

      {/* Section immersive */}
      <section className="container pb-24">
        <FadeIn>
          <div className="relative overflow-hidden rounded-3xl border shadow-2xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=1800&q=60"
              alt="Apprenants suivant une formation en ligne"
              className="h-[380px] w-full object-cover md:h-[440px]"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/50 to-transparent" />
            <div className="absolute inset-0 flex flex-col justify-center gap-4 p-8 md:p-14">
              <Badge className="w-fit gap-1.5 border-white/20 bg-white/15 text-white backdrop-blur">
                <Sparkles className="h-3.5 w-3.5" /> Marque blanche incluse
              </Badge>
              <h2 className="max-w-lg text-3xl font-bold tracking-tight text-white md:text-4xl">
                Votre académie, vos couleurs, votre domaine
              </h2>
              <p className="max-w-md text-white/80">
                Chaque client PRO personnalise logo, couleurs et intègre ses cours
                directement sur son propre site — la progression des étudiants reste
                synchronisée.
              </p>
              <Button variant="gradient" size="lg" className="w-fit" asChild>
                <Link href="/admin-pro/branding">
                  Essayer la marque blanche <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
            {/* Carte flottante de progression */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.3, duration: 0.6 }}
              className="glass-strong absolute bottom-6 right-6 hidden w-64 rounded-xl p-4 md:block"
            >
              <p className="text-xs font-medium text-muted-foreground">Progression moyenne</p>
              <p className="mt-1 text-2xl font-bold text-foreground">+73 %</p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-secondary">
                <motion.div
                  initial={{ width: 0 }}
                  whileInView={{ width: "73%" }}
                  viewport={{ once: true }}
                  transition={{ delay: 0.6, duration: 1 }}
                  className="h-full rounded-full bg-gradient-to-r from-[hsl(var(--brand-primary))] to-[hsl(var(--brand-secondary))]"
                />
              </div>
            </motion.div>
          </div>
        </FadeIn>
      </section>

      {/* Features */}
      <section className="container pb-28">
        <FadeIn className="mb-12 text-center">
          <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
            Tout ce qu&apos;il faut pour former, <span className="text-gradient">à grande échelle</span>
          </h2>
        </FadeIn>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f, i) => (
            <FadeIn key={f.title} delay={i * 0.05}>
              <div className="glass h-full rounded-xl p-6 transition-all hover:-translate-y-1 hover:shadow-lg hover:shadow-primary/10">
                <f.icon className="mb-4 h-6 w-6 text-primary" />
                <h3 className="mb-1.5 font-semibold">{f.title}</h3>
                <p className="text-sm text-muted-foreground">{f.desc}</p>
              </div>
            </FadeIn>
          ))}
        </div>
      </section>

      <footer className="border-t py-8 text-center text-sm text-muted-foreground">
        AI Darasa — Plateforme LMS propulsée par l&apos;IA · {new Date().getFullYear()}
      </footer>
    </div>
  );
}
