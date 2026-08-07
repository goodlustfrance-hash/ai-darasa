"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  Bot,
  Building2,
  CheckCircle2,
  FileText,
  Globe,
  GraduationCap,
  Languages,
  LayoutDashboard,
  LayoutTemplate,
  Layers,
  Menu,
  Mic,
  Palette,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "@/components/theme-toggle";
import { FadeIn, StaggerContainer, StaggerItem } from "@/components/animations";

const FEATURES = [
  { icon: FileText, title: "Ingestion multi-sources", desc: "PDF, DOCX, pages web et vidéos analysés automatiquement par le moteur IA." },
  { icon: Bot, title: "Génération par IA", desc: "Modules, leçons, exercices et quiz structurés en quelques secondes." },
  { icon: Mic, title: "Voix off FR / EN", desc: "Narration naturelle générée par Edge-TTS pour chaque leçon." },
  { icon: Languages, title: "Sous-titres WebVTT", desc: "Sous-titres synchronisés en français et en anglais, générés automatiquement." },
  { icon: LayoutTemplate, title: "Éditeur Drag & Drop", desc: "Texte, images, vidéos, PDF, quiz et blocs de code — réorganisés à la souris." },
  { icon: Palette, title: "Marque blanche", desc: "Logo, couleurs et domaine dédiés pour chaque client PRO." },
  { icon: Globe, title: "Export Iframe & Widget", desc: "Intégrez vos cours sur n'importe quel site, données synchronisées." },
  { icon: Award, title: "Certificats PDF", desc: "Certificat de réussite généré et téléchargeable en fin de parcours." },
];

interface PublicCourse {
  id: string;
  title: string;
  description: string;
  cover_image?: string;
  cover_gradient?: string;
  modules: number;
  lessons: number;
}

interface PublicOrg {
  id: string;
  name: string;
  logo_url?: string | null;
  primary_color: string;
  slug?: string;
  courses: PublicCourse[];
}

type SessionState = { role: string; name?: string; dashboardHref: string } | null;

function dashboardHref(role: string) {
  if (role === "SUPER_ADMIN") return "/admin-super";
  if (role === "STUDENT") return "/student";
  return "/admin-pro";
}

export default function LandingPage() {
  const [orgs, setOrgs] = React.useState<PublicOrg[]>([]);
  const [session, setSession] = React.useState<SessionState>(null);
  const [menuOpen, setMenuOpen] = React.useState(false);

  React.useEffect(() => {
    fetch("/api/public/courses")
      .then((r) => r.json())
      .then((d) => setOrgs(d.orgs ?? []))
      .catch(() => {});

    // Détection de session : DB mode d'abord, sinon localStorage (mode démo)
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        if (d.user?.role) {
          setSession({ role: d.user.role, name: d.user.name, dashboardHref: dashboardHref(d.user.role) });
        } else if (d.demo) {
          // Mode démo : rôle stocké dans localStorage
          const stored = typeof localStorage !== "undefined" ? localStorage.getItem("ai-darasa-role") : null;
          if (stored) setSession({ role: stored, dashboardHref: dashboardHref(stored) });
        }
      })
      .catch(() => {});
  }, []);

  const totalCourses = orgs.reduce((a, o) => a + o.courses.length, 0);

  return (
    <div className="bg-aurora min-h-screen">
      {/* Header */}
      <header className="glass sticky top-0 z-50 border-b">
        <div className="container flex h-16 items-center justify-between gap-3">
          <Link href="/" className="flex shrink-0 items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[hsl(var(--brand-primary))] to-[hsl(var(--brand-secondary))] text-white shadow-lg shadow-primary/30">
              <GraduationCap className="h-5 w-5" />
            </span>
            <span className="text-lg font-bold tracking-tight">AI Darasa</span>
          </Link>

          {/* Desktop nav */}
          <nav className="hidden items-center gap-2 sm:flex">
            <ThemeToggle />
            {session ? (
              <Button variant="gradient" asChild>
                <Link href={session.dashboardHref}>
                  <LayoutDashboard className="h-4 w-4" /> Tableau de bord
                </Link>
              </Button>
            ) : (
              <>
                <Button variant="ghost" asChild>
                  <Link href="/login">Connexion</Link>
                </Button>
                <Button variant="gradient" asChild>
                  <Link href="/register">
                    S&apos;inscrire <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </>
            )}
          </nav>

          {/* Mobile: theme toggle + hamburger */}
          <div className="flex items-center gap-1 sm:hidden">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label={menuOpen ? "Fermer le menu" : "Ouvrir le menu"}
              className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-secondary"
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile dropdown menu */}
        {menuOpen && (
          <div className="glass-strong border-t px-4 py-3 sm:hidden">
            {session ? (
              <Button variant="gradient" className="w-full" asChild onClick={() => setMenuOpen(false)}>
                <Link href={session.dashboardHref}>
                  <LayoutDashboard className="h-4 w-4" /> Tableau de bord
                </Link>
              </Button>
            ) : (
              <div className="flex flex-col gap-2">
                <Button variant="outline" className="w-full" asChild onClick={() => setMenuOpen(false)}>
                  <Link href="/login">Connexion</Link>
                </Button>
                <Button variant="gradient" className="w-full" asChild onClick={() => setMenuOpen(false)}>
                  <Link href="/register">
                    S&apos;inscrire <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </div>
            )}
          </div>
        )}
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
            Plateforme LMS propulsée par l&apos;IA
          </Badge>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          className="max-w-3xl text-4xl font-bold tracking-tight md:text-6xl"
        >
          Apprenez, formez,{" "}
          <span className="text-gradient">évoluez ensemble</span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="mt-6 max-w-2xl text-lg text-muted-foreground"
        >
          AI Darasa réunit formateurs et apprenants sur une plateforme moderne :
          cours IA, voix off, quiz interactifs et certificats. Rejoignez une
          organisation ou créez la vôtre.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="mt-10 flex flex-wrap items-center justify-center gap-4"
        >
          {session ? (
            <Button variant="gradient" size="lg" asChild>
              <Link href={session.dashboardHref}>
                <LayoutDashboard className="h-4 w-4" /> Accéder au tableau de bord
              </Link>
            </Button>
          ) : (
            <>
              <Button variant="gradient" size="lg" asChild>
                <Link href="/register">
                  <GraduationCap className="h-4 w-4" /> Créer un compte gratuit
                </Link>
              </Button>
              <Button variant="outline" size="lg" asChild>
                <Link href="/login">Se connecter</Link>
              </Button>
            </>
          )}
        </motion.div>

        {/* Stats rapides */}
        {totalCourses > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.5 }}
            className="mt-12 flex flex-wrap items-center justify-center gap-8 text-sm text-muted-foreground"
          >
            <span className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-primary" />
              <strong className="text-foreground">{totalCourses}</strong> formation{totalCourses > 1 ? "s" : ""} disponible{totalCourses > 1 ? "s" : ""}
            </span>
            <span className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-primary" />
              <strong className="text-foreground">{orgs.length}</strong> organisation{orgs.length > 1 ? "s" : ""}
            </span>
          </motion.div>
        )}
      </section>

      {/* ===== Catalogue des formations par organisation ===== */}
      {orgs.length > 0 && (
        <section className="container pb-24">
          <FadeIn className="mb-10 text-center">
            <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
              Formations <span className="text-gradient">disponibles</span>
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-muted-foreground">
              Inscrivez-vous à une formation et commencez à apprendre dès aujourd&apos;hui.
            </p>
          </FadeIn>

          <div className="space-y-14">
            {orgs.map((org) => (
              <div key={org.id}>
                {/* En-tête organisation */}
                <div className="mb-6 flex items-center gap-3">
                  {org.logo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={org.logo_url} alt={org.name} className="h-9 w-9 rounded-lg object-contain" />
                  ) : (
                    <span
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-white text-sm font-bold"
                      style={{ background: org.primary_color }}
                    >
                      {org.name.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                  <div>
                    <h3 className="font-semibold">{org.name}</h3>
                    <p className="text-xs text-muted-foreground">{org.courses.length} cours</p>
                  </div>
                </div>

                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {org.courses.map((course, i) => (
                    <FadeIn key={course.id} delay={i * 0.06}>
                      <div className="group flex flex-col overflow-hidden rounded-2xl border bg-card shadow-sm transition-all hover:-translate-y-1 hover:shadow-xl hover:shadow-primary/10">
                        {/* Couverture */}
                        <div
                          className={`relative h-44 overflow-hidden bg-gradient-to-br ${course.cover_gradient ?? "from-violet-500 to-cyan-400"}`}
                        >
                          {course.cover_image && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={course.cover_image}
                              alt={course.title}
                              className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                            />
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
                        </div>

                        {/* Infos */}
                        <div className="flex flex-1 flex-col gap-3 p-5">
                          <h4 className="line-clamp-2 font-semibold leading-snug group-hover:text-primary">
                            {course.title}
                          </h4>
                          <p className="line-clamp-2 flex-1 text-sm text-muted-foreground">
                            {course.description}
                          </p>
                          <div className="flex items-center gap-4 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1">
                              <Layers className="h-3.5 w-3.5" /> {course.modules} module{course.modules !== 1 ? "s" : ""}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <BookOpen className="h-3.5 w-3.5" /> {course.lessons} leçon{course.lessons !== 1 ? "s" : ""}
                            </span>
                          </div>
                          <Button variant="gradient" size="sm" className="w-full" asChild>
                            <Link href={`/register?org=${org.slug ?? org.id}`}>
                              S&apos;inscrire à ce cours <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                          </Button>
                        </div>
                      </div>
                    </FadeIn>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ===== Qui est cette plateforme pour vous ? ===== */}
      <section className="container pb-24">
        <FadeIn className="mb-12 text-center">
          <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
            Une plateforme <span className="text-gradient">pour chaque profil</span>
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-muted-foreground">
            Formateur ou apprenant, AI Darasa s&apos;adapte à vos besoins.
          </p>
        </FadeIn>

        <div className="grid gap-6 md:grid-cols-2">
          {/* Admin PRO */}
          <FadeIn>
            <div className="glass h-full rounded-2xl border p-8">
              <div className="mb-5 flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-cyan-400 text-white">
                  <Building2 className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-bold">Formateur · Admin PRO</p>
                  <p className="text-xs text-muted-foreground">Créez et gérez votre académie</p>
                </div>
              </div>
              <ul className="space-y-3 text-sm">
                {[
                  "Générez des cours complets avec l'IA (PDF, vidéo, URL…)",
                  "Éditeur drag & drop : textes, images, vidéos, quiz, iframes",
                  "Voix off neurale (14 voix FR/EN) et sous-titres automatiques",
                  "Gérez les inscriptions et les accès de vos étudiants",
                  "Suivez la progression et les scores en temps réel",
                  "Exportez vos cours en HTML autonome ou iframe",
                  "Personnalisez l'interface à vos couleurs (marque blanche)",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    {item}
                  </li>
                ))}
              </ul>
              <Button variant="gradient" className="mt-8 w-full" asChild>
                <Link href="/register">
                  Créer mon espace formateur <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          </FadeIn>

          {/* Étudiant */}
          <FadeIn delay={0.1}>
            <div className="glass h-full rounded-2xl border p-8">
              <div className="mb-5 flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-400 text-white">
                  <GraduationCap className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-bold">Apprenant · Étudiant</p>
                  <p className="text-xs text-muted-foreground">Apprenez à votre rythme</p>
                </div>
              </div>
              <ul className="space-y-3 text-sm">
                {[
                  "Accédez aux formations assignées par votre formateur",
                  "Lecteur immersif : voix off, navigation module par module",
                  "Quiz interactifs avec correction et explication immédiates",
                  "Suivez votre progression leçon par leçon",
                  "Téléchargez les supports de cours partagés",
                  "Obtenez un certificat PDF à la fin de chaque parcours",
                  "Interface disponible sur tous les appareils (mobile, tablette, PC)",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    {item}
                  </li>
                ))}
              </ul>
              <Button variant="outline" className="mt-8 w-full" asChild>
                <Link href="/register">
                  <Users className="h-4 w-4" /> Rejoindre une formation
                </Link>
              </Button>
            </div>
          </FadeIn>
        </div>
      </section>

      {/* Section Super Admin — discrète, pour les opérateurs */}
      <section className="container pb-16">
        <FadeIn>
          <div className="glass flex flex-wrap items-center gap-6 rounded-2xl border p-6">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-400 text-white">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div className="flex-1 min-w-0">
              <p className="font-semibold">Opérateur de la plateforme</p>
              <p className="text-sm text-muted-foreground">
                Le Super Admin valide les comptes formateurs, gère toutes les organisations et supervise l&apos;ensemble de l&apos;activité depuis un tableau de bord global.
              </p>
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link href="/login">Accès opérateur <ArrowRight className="h-3.5 w-3.5" /></Link>
            </Button>
          </div>
        </FadeIn>
      </section>

      {/* Features */}
      <section className="container pb-28">
        <FadeIn className="mb-12 text-center">
          <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
            Tout ce qu&apos;il faut pour former,{" "}
            <span className="text-gradient">à grande échelle</span>
          </h2>
        </FadeIn>
        <StaggerContainer className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <StaggerItem key={f.title}>
              <div className="glass h-full rounded-xl p-6 transition-all hover:-translate-y-1 hover:shadow-lg hover:shadow-primary/10">
                <f.icon className="mb-4 h-6 w-6 text-primary" />
                <h3 className="mb-1.5 font-semibold">{f.title}</h3>
                <p className="text-sm text-muted-foreground">{f.desc}</p>
              </div>
            </StaggerItem>
          ))}
        </StaggerContainer>
      </section>

      {/* CTA finale */}
      <section className="container pb-28">
        <FadeIn>
          <div className="relative overflow-hidden rounded-3xl border shadow-2xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=1800&q=60"
              alt="Apprenants"
              className="h-[320px] w-full object-cover md:h-[380px]"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/50 to-transparent" />
            <div className="absolute inset-0 flex flex-col justify-center gap-4 p-8 md:p-14">
              <Badge className="w-fit gap-1.5 border-white/20 bg-white/15 text-white backdrop-blur">
                <Sparkles className="h-3.5 w-3.5" /> Commencez dès aujourd&apos;hui
              </Badge>
              <h2 className="max-w-lg text-3xl font-bold tracking-tight text-white md:text-4xl">
                Votre académie, vos règles, votre succès
              </h2>
              <p className="max-w-md text-white/80">
                Créez gratuitement votre espace formateur ou rejoignez une formation existante.
              </p>
              <div className="flex flex-wrap gap-3">
                <Button variant="gradient" size="lg" className="w-fit" asChild>
                  <Link href="/register">
                    Créer un compte <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Button
                  size="lg"
                  className="w-fit border-white/30 bg-white/10 text-white backdrop-blur hover:bg-white/20"
                  asChild
                >
                  <Link href="/login">Se connecter</Link>
                </Button>
              </div>
            </div>
          </div>
        </FadeIn>
      </section>

      <footer className="border-t py-8 text-center text-sm text-muted-foreground">
        AI Darasa — Plateforme LMS propulsée par l&apos;IA · {new Date().getFullYear()}
      </footer>
    </div>
  );
}
