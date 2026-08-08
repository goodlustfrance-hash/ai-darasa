"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  GraduationCap,
  LayoutDashboard,
  Layers,
  Menu,
  Mic2,
  Play,
  Search,
  Sparkles,
  Star,
  Users,
  Wand2,
  X,
} from "lucide-react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "@/components/theme-toggle";
import { FadeIn, StaggerContainer, StaggerItem } from "@/components/animations";
import { cn } from "@/lib/utils";

// ── Données statiques ─────────────────────────────────────────────────────────

const TESTIMONIALS = [
  {
    initials: "SM",
    name: "Sophie Marchand",
    role: "Développeuse Full-Stack",
    gradient: "linear-gradient(135deg, #7c3aed, #2563eb)",
    achievement: "Cours créé en 12 minutes",
    text: "La plateforme est incroyable ! Les cours générés par l'IA sont clairs et structurés. La voix off rend l'apprentissage tellement plus agréable qu'un simple texte.",
  },
  {
    initials: "KB",
    name: "Karim Benali",
    role: "Chef de projet digital",
    gradient: "linear-gradient(135deg, #0891b2, #059669)",
    achievement: "Certificat obtenu en 3 semaines",
    text: "J'ai obtenu mon certificat en trois semaines. Les quiz interactifs m'ont vraiment aidé à valider mes connaissances à chaque étape du parcours.",
  },
  {
    initials: "AT",
    name: "Aïda Traoré",
    role: "Data Analyst & Formatrice",
    gradient: "linear-gradient(135deg, #f97316, #dc2626)",
    achievement: "30 étudiants formés en 1 mois",
    text: "En tant que formatrice, AI Darasa m'a permis de créer mes cours en quelques heures seulement. Mes étudiants adorent l'interface intuitive !",
  },
];

const HOW_STEPS = [
  { n: "01", icon: Users,       title: "Créez votre compte",          desc: "Inscription gratuite en moins d'une minute. Choisissez votre rôle : formateur ou apprenant." },
  { n: "02", icon: Search,      title: "Choisissez une formation",     desc: "Parcourez le catalogue, rejoignez l'organisation de votre formateur et commencez." },
  { n: "03", icon: Play,        title: "Apprenez à votre rythme",      desc: "Suivez les leçons avec voix off, répondez aux quiz et progressez module par module." },
  { n: "04", icon: Award,       title: "Obtenez votre certificat",     desc: "Terminez le cours à 100 % et téléchargez votre certificat PDF officiel." },
];

const DEMO_COURSES = [
  { id: "d1", title: "Intelligence Artificielle & Machine Learning", description: "Maîtrisez les fondamentaux de l'IA et du ML appliqués aux métiers.", modules: 5, lessons: 24, cover_gradient: "from-violet-600 to-blue-500", category: "IA & Data" },
  { id: "d2", title: "Développement Web Full-Stack Moderne",         description: "React, Node.js, bases de données et déploiement cloud.", modules: 4, lessons: 18, cover_gradient: "from-blue-500 to-cyan-400", category: "Développement" },
  { id: "d3", title: "Design UX/UI Professionnel",                   description: "Créez des interfaces utilisateur modernes et accessibles.", modules: 6, lessons: 30, cover_gradient: "from-pink-500 to-purple-500", category: "Design" },
];

// ── Helpers ───────────────────────────────────────────────────────────────────


// Illustration héros (cards flottantes)
function HeroIllustration() {
  return (
    <div className="relative h-[340px] w-full select-none">
      {/* Carte principale : aperçu de cours */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4, duration: 0.6 }}
        className="absolute left-4 top-4 w-56 overflow-hidden rounded-2xl bg-white shadow-2xl shadow-black/25"
      >
        <div className="flex h-28 items-center justify-center bg-gradient-to-br from-blue-600 to-violet-600">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/20 backdrop-blur">
            <Play className="h-6 w-6 fill-white text-white" />
          </div>
        </div>
        <div className="p-4">
          <p className="text-xs font-bold text-gray-900">Intelligence Artificielle</p>
          <p className="mt-0.5 text-[10px] text-gray-400">Aïcha Diallo · 24 leçons</p>
          <div className="mt-2 flex items-center gap-1">
            {[1,2,3,4,5].map(i => <Star key={i} className="h-3 w-3 fill-amber-400 text-amber-400" />)}
            <span className="ml-1 text-[9px] text-gray-400">(128)</span>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-gray-100">
            <div className="h-full w-[68%] rounded-full bg-gradient-to-r from-blue-500 to-violet-500" />
          </div>
          <p className="mt-1 text-[9px] text-gray-400">Progression : 68 %</p>
        </div>
      </motion.div>

      {/* Badge certificat */}
      <motion.div
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.6, duration: 0.5 }}
        className="absolute right-6 top-8 flex items-center gap-2 rounded-full bg-[#f97316] px-3.5 py-2 shadow-lg shadow-orange-500/35"
      >
        <Award className="h-4 w-4 text-white" />
        <span className="text-xs font-bold text-white">Certifié ✓</span>
      </motion.div>

      {/* Carte progression */}
      <motion.div
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.7, duration: 0.6 }}
        className="absolute bottom-6 right-4 w-52 rounded-2xl bg-white p-4 shadow-2xl shadow-black/20"
      >
        <p className="mb-2.5 text-xs font-bold text-gray-800">Ma progression</p>
        <div className="space-y-2.5">
          {[
            { label: "React.js",  pct: 75, color: "from-blue-500 to-cyan-400" },
            { label: "Design UX", pct: 45, color: "from-pink-500 to-purple-400" },
            { label: "Python IA", pct: 90, color: "from-orange-500 to-amber-400" },
          ].map((item) => (
            <div key={item.label}>
              <div className="mb-1 flex justify-between">
                <span className="text-[9px] text-gray-500">{item.label}</span>
                <span className="text-[9px] font-bold text-gray-700">{item.pct} %</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-gray-100">
                <div className={cn("h-full rounded-full bg-gradient-to-r", item.color)} style={{ width: `${item.pct}%` }} />
              </div>
            </div>
          ))}
        </div>
      </motion.div>

      {/* Notification quiz */}
      <motion.div
        initial={{ opacity: 0, x: -16 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.9, duration: 0.5 }}
        className="absolute bottom-4 left-2 flex items-center gap-2.5 rounded-xl bg-white px-3 py-2.5 shadow-lg"
      >
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
        </div>
        <div>
          <p className="text-[10px] font-bold text-gray-900">Quiz réussi !</p>
          <p className="text-[9px] text-gray-400">Score : 95 % · Module 3</p>
        </div>
      </motion.div>
    </div>
  );
}

// ── Types ─────────────────────────────────────────────────────────────────────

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

// ── Page principale ───────────────────────────────────────────────────────────

export default function LandingPage() {
  const [orgs, setOrgs]         = React.useState<PublicOrg[]>([]);
  const [session, setSession]   = React.useState<SessionState>(null);
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [search, setSearch]     = React.useState("");

  React.useEffect(() => {
    fetch("/api/public/courses")
      .then((r) => r.json())
      .then((d) => setOrgs(d.orgs ?? []))
      .catch(() => {});

    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        if (d.user?.role) {
          setSession({ role: d.user.role, name: d.user.name, dashboardHref: dashboardHref(d.user.role) });
        } else if (d.demo) {
          const stored = typeof localStorage !== "undefined" ? localStorage.getItem("ai-darasa-role") : null;
          if (stored) setSession({ role: stored, dashboardHref: dashboardHref(stored) });
        }
      })
      .catch(() => {});
  }, []);

  const allCourses = orgs.flatMap((o) =>
    o.courses.map((c) => ({ ...c, orgName: o.name, orgColor: o.primary_color, orgSlug: o.slug ?? o.id }))
  );

  const displayCourses = allCourses.length > 0 ? allCourses : DEMO_COURSES.map((c) => ({ ...c, orgName: "AI Darasa", orgColor: "#1a56db", orgSlug: "" }));
  const isDemo = allCourses.length === 0;

  const filtered = search.trim()
    ? displayCourses.filter((c) => c.title.toLowerCase().includes(search.toLowerCase()))
    : displayCourses;

  return (
    <div className="min-h-screen overflow-x-hidden bg-white text-gray-900">

      {/* ══════════════════════════════════════════════════════════════
          EN-TÊTE / NAVIGATION
      ══════════════════════════════════════════════════════════════ */}
      <header className="sticky top-0 z-50 border-b border-gray-200 bg-white/95 shadow-sm backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4">

          {/* Logo */}
          <Link href="/" className="flex shrink-0 items-center" onClick={() => setMenuOpen(false)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="AI Darasa" className="h-9 sm:h-11 w-auto object-contain" />
          </Link>

          {/* Navigation desktop */}
          <nav className="hidden items-center gap-7 text-sm font-medium text-gray-500 md:flex">
            <a href="#courses"       className="transition-colors hover:text-[#0f1f3d]">Formations</a>
            <a href="#how"           className="transition-colors hover:text-[#0f1f3d]">Comment ça marche</a>
            <a href="#testimonials"  className="transition-colors hover:text-[#0f1f3d]">Témoignages</a>
            <Link href="/contact"    className="transition-colors hover:text-[#0f1f3d]">Contact</Link>
          </nav>

          {/* Actions desktop */}
          <div className="hidden items-center gap-3 md:flex">
            <ThemeToggle />
            {session ? (
              <Button asChild className="rounded-full bg-[#f97316] px-5 text-white hover:bg-[#e8650a]">
                <Link href={session.dashboardHref}>
                  <LayoutDashboard className="h-4 w-4" /> Tableau de bord
                </Link>
              </Button>
            ) : (
              <>
                <Button variant="ghost" asChild className="font-medium text-gray-700">
                  <Link href="/login">Connexion</Link>
                </Button>
                <Button asChild className="rounded-full bg-[#f97316] px-5 text-white hover:bg-[#e8650a]">
                  <Link href="/register">S&apos;inscrire gratuitement</Link>
                </Button>
              </>
            )}
          </div>

          {/* Menu hamburger mobile */}
          <div className="flex items-center gap-1 md:hidden">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label={menuOpen ? "Fermer le menu" : "Ouvrir le menu"}
              className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-gray-100"
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Menu mobile déroulant */}
        {menuOpen && (
          <div className="border-t bg-white px-4 py-4 md:hidden">
            <nav className="flex flex-col gap-1 text-sm font-medium">
              <a href="#courses"      onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2.5 hover:bg-gray-50">Formations</a>
              <a href="#how"          onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2.5 hover:bg-gray-50">Comment ça marche</a>
              <a href="#testimonials" onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2.5 hover:bg-gray-50">Témoignages</a>
            </nav>
            <div className="mt-3 flex flex-col gap-2">
              {session ? (
                <Button asChild className="w-full rounded-full bg-[#f97316] text-white hover:bg-[#e8650a]" onClick={() => setMenuOpen(false)}>
                  <Link href={session.dashboardHref}><LayoutDashboard className="h-4 w-4" /> Tableau de bord</Link>
                </Button>
              ) : (
                <>
                  <Button variant="outline" asChild className="w-full" onClick={() => setMenuOpen(false)}>
                    <Link href="/login">Connexion</Link>
                  </Button>
                  <Button asChild className="w-full rounded-full bg-[#f97316] text-white hover:bg-[#e8650a]" onClick={() => setMenuOpen(false)}>
                    <Link href="/register">S&apos;inscrire gratuitement</Link>
                  </Button>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* ══════════════════════════════════════════════════════════════
          SECTION HÉROS
      ══════════════════════════════════════════════════════════════ */}
      <section className="overflow-hidden bg-[#0f1f3d] text-white">
        <div className="mx-auto max-w-7xl px-4 py-16 md:py-28">
          <div className="grid items-center gap-12 md:grid-cols-2">

            {/* Texte gauche */}
            <motion.div
              initial={{ opacity: 0, y: 28 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            >
              <Badge className="mb-5 rounded-full border-[#f97316]/40 bg-[#f97316]/15 px-4 py-1.5 text-sm font-semibold text-[#f97316]">
                ✦ Plateforme LMS propulsée par l&apos;IA
              </Badge>

              <h1 className="text-4xl font-extrabold leading-tight tracking-tight md:text-5xl lg:text-6xl">
                Apprenez.<br />Formez.<br />
                <span className="text-[#f97316]">Évoluez ensemble.</span>
              </h1>

              <p className="mt-5 max-w-lg text-lg leading-relaxed text-blue-200/80">
                AI Darasa génère des formations complètes en quelques secondes — cours IA, voix off neurale, quiz interactifs et certificats PDF. Pour les formateurs et les apprenants.
              </p>

              {/* Barre de recherche */}
              <div className="mt-8 flex overflow-hidden rounded-full border border-white/20 bg-white/10 backdrop-blur-sm transition focus-within:border-[#f97316] focus-within:ring-1 focus-within:ring-[#f97316]">
                <span className="flex items-center pl-4 text-blue-300">
                  <Search className="h-4 w-4" />
                </span>
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Rechercher une formation…"
                  className="flex-1 bg-transparent px-3 py-3.5 text-sm text-white placeholder:text-blue-300/60 focus:outline-none"
                />
                <a
                  href="#courses"
                  className="m-1.5 rounded-full bg-[#f97316] px-5 py-2 text-sm font-semibold text-white transition hover:bg-[#e8650a]"
                >
                  Chercher
                </a>
              </div>

              {/* Boutons CTA */}
              <div className="mt-6 flex flex-wrap gap-3">
                {session ? (
                  <Button asChild size="lg" className="rounded-full bg-[#f97316] px-7 text-white hover:bg-[#e8650a]">
                    <Link href={session.dashboardHref}>
                      <LayoutDashboard className="h-4 w-4" /> Mon tableau de bord
                    </Link>
                  </Button>
                ) : (
                  <>
                    <Button asChild size="lg" className="rounded-full bg-[#f97316] px-7 text-white hover:bg-[#e8650a]">
                      <Link href="/register">
                        Créer un compte gratuit <ArrowRight className="h-4 w-4" />
                      </Link>
                    </Button>
                    <Button
                      asChild
                      size="lg"
                      variant="outline"
                      className="rounded-full border-white/30 bg-white/10 px-7 text-white backdrop-blur hover:bg-white/20"
                    >
                      <Link href="/login">Se connecter</Link>
                    </Button>
                  </>
                )}
              </div>
            </motion.div>

            {/* Illustration droite */}
            <div className="hidden md:block">
              <HeroIllustration />
            </div>
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════
          FONCTIONNALITÉS CLÉS
      ══════════════════════════════════════════════════════════════ */}
      <section className="border-b bg-white">
        <div className="mx-auto max-w-7xl px-4 py-10">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {([
              { icon: Wand2,     title: "Cours IA en 30 s",   desc: "Saisissez un sujet, l'IA génère modules, leçons et quiz.", gradFrom: "from-blue-500",    gradTo: "to-violet-500", bg: "bg-blue-50"    },
              { icon: Mic2,      title: "Voix neurale",        desc: "14 voix réalistes FR/EN synchronisées automatiquement.",  gradFrom: "from-violet-500", gradTo: "to-pink-500",   bg: "bg-violet-50"  },
              { icon: BarChart3, title: "Analytics temps réel",desc: "Progression de chaque apprenant, leçon par leçon.",       gradFrom: "from-orange-500", gradTo: "to-amber-400",  bg: "bg-orange-50"  },
              { icon: Award,     title: "Certificat PDF",       desc: "Généré automatiquement à 100 % de complétion du cours.",  gradFrom: "from-emerald-500",gradTo: "to-teal-400",   bg: "bg-emerald-50" },
            ] as const).map(({ icon: Icon, title, desc, gradFrom, gradTo, bg }) => (
              <FadeIn key={title}>
                <div className={cn("flex flex-col gap-3 rounded-2xl p-5 transition-all duration-200 hover:-translate-y-1 hover:shadow-md", bg)}>
                  <div className={cn("flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-md", gradFrom, gradTo)}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-bold text-[#0f1f3d]">{title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-gray-500">{desc}</p>
                  </div>
                </div>
              </FadeIn>
            ))}
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════
          FORMATIONS POPULAIRES
      ══════════════════════════════════════════════════════════════ */}
      <section id="courses" className="bg-gray-50 py-20">
        <div className="mx-auto max-w-7xl px-4">
          <FadeIn className="mb-10 text-center">
            <h2 className="text-3xl font-extrabold tracking-tight text-[#0f1f3d] md:text-4xl">
              Formations <span className="text-[#f97316]">populaires</span>
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-gray-500">
              Rejoignez des milliers d&apos;apprenants et développez vos compétences avec nos meilleures formations.
            </p>
            {isDemo && (
              <Badge variant="secondary" className="mt-3">Exemples · Les formations réelles apparaîtront ici</Badge>
            )}
          </FadeIn>

          {filtered.length === 0 ? (
            <p className="text-center text-gray-400">Aucune formation ne correspond à votre recherche.</p>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((course, i) => {
                const orgSlug  = (course as { orgSlug?: string }).orgSlug ?? "";
                const category = (course as { category?: string }).category;

                return (
                  <FadeIn key={course.id} delay={i * 0.05}>
                    <div className="group flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm transition-all hover:-translate-y-1 hover:shadow-xl hover:shadow-gray-300/60">
                      {/* Couverture */}
                      <div className={cn("relative h-44 overflow-hidden bg-gradient-to-br", course.cover_gradient ?? "from-blue-600 to-cyan-400")}>
                        {(course as { cover_image?: string }).cover_image && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={(course as { cover_image?: string }).cover_image}
                            alt={course.title}
                            className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
                        {category && (
                          <span className="absolute left-3 top-3 rounded-full bg-[#f97316] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                            {category}
                          </span>
                        )}
                      </div>

                      {/* Informations */}
                      <div className="flex flex-1 flex-col gap-3 p-5">
                        <h3 className="line-clamp-2 font-bold leading-snug text-[#0f1f3d] transition-colors group-hover:text-[#f97316]">
                          {course.title}
                        </h3>

                        {course.description && (
                          <p className="line-clamp-2 text-xs leading-relaxed text-gray-500">
                            {course.description}
                          </p>
                        )}

                        {/* Modules / leçons */}
                        <div className="flex items-center gap-4 text-xs text-gray-400">
                          <span className="inline-flex items-center gap-1">
                            <Layers className="h-3.5 w-3.5" /> {course.modules} module{course.modules !== 1 ? "s" : ""}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <BookOpen className="h-3.5 w-3.5" /> {course.lessons} leçon{course.lessons !== 1 ? "s" : ""}
                          </span>
                        </div>

                        {/* Gratuit + bouton */}
                        <div className="mt-auto flex items-center justify-between">
                          <span className="text-base font-extrabold text-[#f97316]">Gratuit</span>
                          <Button
                            asChild
                            size="sm"
                            className="rounded-full bg-[#0f1f3d] text-white hover:bg-[#1a3060]"
                          >
                            <Link href={orgSlug ? `/register?org=${orgSlug}` : "/register"}>
                              S&apos;inscrire <ChevronRight className="h-3.5 w-3.5" />
                            </Link>
                          </Button>
                        </div>
                      </div>
                    </div>
                  </FadeIn>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════
          VITRINE AI BUILDER
      ══════════════════════════════════════════════════════════════ */}
      <section className="overflow-hidden bg-[#f0f4ff] py-20">
        <div className="mx-auto max-w-7xl px-4">
          <div className="grid items-center gap-12 lg:grid-cols-2">

            {/* Mockup plateforme */}
            <motion.div
              initial={{ opacity: 0, x: -30 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
              className="relative"
            >
              {/* Fenêtre navigateur simulée */}
              <div className="relative overflow-hidden rounded-2xl shadow-2xl shadow-blue-900/20">
                {/* Chrome bar */}
                <div className="flex items-center gap-2 bg-[#1a2f50] px-4 py-3">
                  <div className="flex gap-1.5">
                    <div className="h-2.5 w-2.5 rounded-full bg-red-400/80" />
                    <div className="h-2.5 w-2.5 rounded-full bg-yellow-400/80" />
                    <div className="h-2.5 w-2.5 rounded-full bg-green-400/80" />
                  </div>
                  <div className="mx-auto flex h-6 items-center rounded-full bg-white/10 px-6 text-[9px] text-white/40">
                    ai-darasa.com/builder
                  </div>
                </div>
                {/* Builder UI */}
                <div className="flex bg-[#f9fafb]" style={{ height: 280 }}>
                  {/* Sidebar structure */}
                  <div className="w-40 shrink-0 space-y-1 border-r border-gray-200 bg-white p-3">
                    <p className="mb-2 text-[8px] font-bold uppercase tracking-wider text-gray-400">Structure</p>
                    {["Module 1 · Intro", "Leçon 1.1", "Leçon 1.2", "Quiz · Module 1", "Module 2 · Pratique"].map((item, i) => (
                      <div
                        key={item}
                        className={cn(
                          "rounded-lg px-2.5 py-1.5 text-[9px] font-medium",
                          i === 0 ? "bg-[#0f1f3d] text-white" :
                          i === 1 ? "ml-3 bg-blue-50 text-blue-700 ring-1 ring-blue-200" :
                          "ml-3 text-gray-400"
                        )}
                      >
                        {item}
                      </div>
                    ))}
                  </div>
                  {/* Editor area */}
                  <div className="flex-1 p-4">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <div className="h-3 w-1/2 rounded-full bg-gray-200" />
                      <div className="flex h-6 items-center rounded-full bg-[#f97316] px-3 text-[8px] font-bold text-white">
                        Publier
                      </div>
                    </div>
                    {/* Video thumbnail */}
                    <div className="mb-3 flex h-24 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 shadow-md">
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/25 backdrop-blur">
                        <Play className="h-4 w-4 fill-white text-white" />
                      </div>
                    </div>
                    {/* Content lines */}
                    <div className="mb-4 space-y-1.5">
                      <div className="h-2 w-full rounded-full bg-gray-100" />
                      <div className="h-2 w-4/5 rounded-full bg-gray-100" />
                      <div className="h-2 w-3/5 rounded-full bg-gray-100" />
                    </div>
                    {/* AI bar */}
                    <div className="flex items-center gap-2 rounded-xl border border-[#f97316]/30 bg-[#f97316]/8 px-3 py-2">
                      <Sparkles className="h-3.5 w-3.5 text-[#f97316]" />
                      <span className="flex-1 text-[9px] text-gray-400">Générer le contenu avec l&apos;IA…</span>
                      <div className="flex h-5 w-5 items-center justify-center rounded-full bg-[#f97316]">
                        <ArrowRight className="h-3 w-3 text-white" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Badge flottant haut-droit */}
              <motion.div
                initial={{ opacity: 0, scale: 0.8 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ delay: 0.4, duration: 0.4 }}
                className="absolute -right-3 -top-4 flex items-center gap-2 rounded-full bg-[#f97316] px-4 py-2 shadow-lg shadow-orange-500/30"
              >
                <Wand2 className="h-3.5 w-3.5 text-white" />
                <span className="text-xs font-bold text-white">Cours généré en 30 s</span>
              </motion.div>

              {/* Badge flottant bas-gauche */}
              <motion.div
                initial={{ opacity: 0, scale: 0.8 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ delay: 0.6, duration: 0.4 }}
                className="absolute -bottom-4 -left-3 flex items-center gap-2 rounded-2xl bg-white px-4 py-2.5 shadow-lg shadow-black/10"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-100">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                </div>
                <div>
                  <p className="text-[10px] font-bold text-gray-900">Voix off générée</p>
                  <p className="text-[9px] text-gray-400">14 voix FR/EN incluses</p>
                </div>
              </motion.div>
            </motion.div>

            {/* Texte droite */}
            <motion.div
              initial={{ opacity: 0, x: 30 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-6"
            >
              <Badge className="rounded-full border-[#f97316]/40 bg-[#f97316]/10 px-4 py-1.5 text-sm font-semibold text-[#f97316]">
                ✦ Powered by AI
              </Badge>
              <h2 className="text-3xl font-extrabold tracking-tight text-[#0f1f3d] md:text-4xl">
                Votre cours, de zéro à publié,{" "}
                <span className="text-[#f97316]">en quelques minutes.</span>
              </h2>
              <p className="text-gray-500 leading-relaxed">
                Décrivez votre sujet. AI Darasa construit la structure, rédige le contenu de chaque leçon, enregistre la voix off et génère les quiz. Vous n'avez qu'à relire et publier.
              </p>
              <ul className="space-y-3">
                {[
                  { icon: Wand2,     color: "bg-blue-100 text-blue-700",    text: "Génération IA : titre, modules, leçons, quiz" },
                  { icon: Mic2,      color: "bg-violet-100 text-violet-700", text: "Voix off neurale (14 voix FR/EN) en 1 clic"   },
                  { icon: BarChart3, color: "bg-orange-100 text-orange-700", text: "Analytics et progression par apprenant"        },
                  { icon: Award,     color: "bg-emerald-100 text-emerald-700",text: "Certificat PDF automatique à 100 %"           },
                ].map(({ icon: Icon, color, text }) => (
                  <li key={text} className="flex items-center gap-3 text-sm text-gray-700">
                    <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-xl", color)}>
                      <Icon className="h-4 w-4" />
                    </span>
                    {text}
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-3 pt-2">
                <Button asChild size="lg" className="rounded-full bg-[#0f1f3d] px-7 text-white hover:bg-[#1a3060]">
                  <Link href="/register">
                    Créer mon premier cours <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline" className="rounded-full border-[#0f1f3d]/30 text-[#0f1f3d] hover:bg-[#0f1f3d]/5">
                  <Link href="/admin-pro/builder">Voir le builder</Link>
                </Button>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════
          COMMENT ÇA MARCHE
      ══════════════════════════════════════════════════════════════ */}
      <section id="how" className="bg-white py-20">
        <div className="mx-auto max-w-7xl px-4">
          <FadeIn className="mb-12 text-center">
            <h2 className="text-3xl font-extrabold tracking-tight text-[#0f1f3d] md:text-4xl">
              Comment ça <span className="text-[#f97316]">marche ?</span>
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-gray-500">
              Quatre étapes simples pour passer du zéro au certificat.
            </p>
          </FadeIn>

          <StaggerContainer className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_STEPS.map((step) => (
              <StaggerItem key={step.n}>
                <div className="relative flex flex-col items-center rounded-2xl border border-gray-100 bg-gray-50 p-6 text-center shadow-sm transition-all hover:-translate-y-1 hover:shadow-md">
                  <span className="mb-3 text-4xl font-black text-[#0f1f3d]/10">{step.n}</span>
                  <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#0f1f3d] text-white shadow-md">
                    <step.icon className="h-5 w-5" />
                  </div>
                  <h3 className="mb-2 font-bold text-[#0f1f3d]">{step.title}</h3>
                  <p className="text-sm leading-relaxed text-gray-500">{step.desc}</p>
                </div>
              </StaggerItem>
            ))}
          </StaggerContainer>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════
          TÉMOIGNAGES ÉTUDIANTS
      ══════════════════════════════════════════════════════════════ */}
      <section id="testimonials" className="overflow-hidden bg-[#0f1f3d] py-20 text-white">
        <div className="mx-auto max-w-7xl px-4">
          <FadeIn className="mb-14 text-center">
            <Badge className="mb-4 rounded-full border-[#f97316]/40 bg-[#f97316]/15 px-4 py-1.5 text-sm font-semibold text-[#f97316]">
              ✦ Ils nous font confiance
            </Badge>
            <h2 className="text-3xl font-extrabold tracking-tight md:text-4xl">
              Des apprenants qui <span className="text-[#f97316]">progressent vraiment</span>
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-blue-200/70">
              Rejoignez des milliers d&apos;étudiants et de formateurs qui transforment leurs compétences avec AI Darasa.
            </p>
          </FadeIn>

          <div className="grid gap-6 md:grid-cols-3">
            {TESTIMONIALS.map((t, i) => (
              <motion.div
                key={t.name}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.12, duration: 0.5 }}
                className="flex h-full flex-col rounded-2xl border border-white/10 bg-white/5 p-6 backdrop-blur-sm transition-all duration-300 hover:-translate-y-1 hover:bg-white/10 hover:shadow-xl hover:shadow-black/30"
              >
                {/* Avatar + infos */}
                <div className="mb-5 flex items-center gap-3">
                  <div
                    className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-lg font-extrabold text-white shadow-lg"
                    style={{ background: t.gradient }}
                  >
                    {t.initials}
                  </div>
                  <div>
                    <p className="font-bold">{t.name}</p>
                    <p className="text-xs text-blue-300/70">{t.role}</p>
                    <div className="mt-1 flex gap-0.5">
                      {[1,2,3,4,5].map((s) => (
                        <div key={s} className="h-2.5 w-2.5 rounded-sm bg-[#f97316]" />
                      ))}
                    </div>
                  </div>
                </div>
                {/* Texte */}
                <p className="flex-1 text-sm leading-relaxed text-blue-100/85 before:content-['“'] after:content-['”']">
                  {t.text}
                </p>
                {/* Badge résultat */}
                <div className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-[#f97316]/30 bg-[#f97316]/10 px-3 py-1 text-xs font-semibold text-[#f97316]">
                  <CheckCircle2 className="h-3.5 w-3.5" /> {t.achievement}
                </div>
              </motion.div>
            ))}
          </div>

          {/* Bande de logos / avatars étudiants */}
          <div className="mt-14 flex flex-wrap items-center justify-center gap-4">
            <p className="w-full text-center text-xs text-blue-300/50 mb-2">Rejoignez notre communauté</p>
            {[
              { initials: "AK", color: "from-violet-500 to-purple-600" },
              { initials: "MB", color: "from-blue-500 to-cyan-500" },
              { initials: "FT", color: "from-emerald-500 to-teal-500" },
              { initials: "LD", color: "from-orange-500 to-amber-500" },
              { initials: "PS", color: "from-pink-500 to-rose-500" },
              { initials: "YO", color: "from-indigo-500 to-blue-600" },
              { initials: "CK", color: "from-red-500 to-pink-500" },
              { initials: "NB", color: "from-teal-500 to-green-500" },
            ].map(({ initials, color }, i) => (
              <motion.div
                key={initials}
                initial={{ opacity: 0, scale: 0.7 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.06, type: "spring", stiffness: 200 }}
                className={`flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br ${color} text-sm font-bold text-white shadow-lg ring-2 ring-white/10`}
              >
                {initials}
              </motion.div>
            ))}
            <div className="flex h-12 items-center rounded-full border border-white/20 bg-white/10 px-4 text-sm font-semibold text-white">
              +2 000 apprenants
            </div>
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════
          POUR LES FORMATEURS & ORGANISATIONS
      ══════════════════════════════════════════════════════════════ */}
      <section className="bg-gray-50 py-20">
        <div className="mx-auto max-w-7xl px-4">
          <FadeIn className="mb-10 text-center">
            <h2 className="text-3xl font-extrabold tracking-tight text-[#0f1f3d] md:text-4xl">
              Une plateforme <span className="text-[#f97316]">pour chaque profil</span>
            </h2>
          </FadeIn>

          <div className="grid gap-6 md:grid-cols-2">
            {/* Formateur */}
            <FadeIn>
              <div className="flex h-full flex-col rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
                <div className="mb-5 flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-violet-500 text-white shadow">
                    <GraduationCap className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="font-bold text-[#0f1f3d]">Formateur · Admin PRO</p>
                    <p className="text-xs text-gray-400">Créez et gérez votre académie</p>
                  </div>
                </div>
                <ul className="flex-1 space-y-3 text-sm text-gray-600">
                  {[
                    "Générez des cours complets avec l'IA en quelques secondes",
                    "Éditeur drag & drop : textes, images, vidéos, quiz, iframes",
                    "Voix off neurale (14 voix FR/EN) et sous-titres automatiques",
                    "Gérez les inscriptions et les accès de vos étudiants",
                    "Personnalisez l'interface à vos couleurs (marque blanche)",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                      {item}
                    </li>
                  ))}
                </ul>
                <Button asChild className="mt-7 w-full rounded-full bg-[#0f1f3d] text-white hover:bg-[#1a3060]">
                  <Link href="/register">
                    Créer mon espace formateur <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </FadeIn>

            {/* Apprenant */}
            <FadeIn delay={0.1}>
              <div className="flex h-full flex-col rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
                <div className="mb-5 flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#f97316] to-amber-400 text-white shadow">
                    <BookOpen className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="font-bold text-[#0f1f3d]">Apprenant · Étudiant</p>
                    <p className="text-xs text-gray-400">Apprenez à votre rythme</p>
                  </div>
                </div>
                <ul className="flex-1 space-y-3 text-sm text-gray-600">
                  {[
                    "Accédez aux formations assignées par votre formateur",
                    "Lecteur immersif avec voix off et navigation module par module",
                    "Quiz interactifs avec correction et explication immédiates",
                    "Suivez votre progression leçon par leçon",
                    "Obtenez un certificat PDF à la fin de chaque parcours",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#f97316]" />
                      {item}
                    </li>
                  ))}
                </ul>
                <Button asChild variant="outline" className="mt-7 w-full rounded-full border-[#0f1f3d] text-[#0f1f3d] hover:bg-[#0f1f3d] hover:text-white">
                  <Link href="/register">
                    <Users className="h-4 w-4" /> Rejoindre une formation
                  </Link>
                </Button>
              </div>
            </FadeIn>
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════
          APPEL À L'ACTION FINAL
      ══════════════════════════════════════════════════════════════ */}
      <section className="bg-white py-20">
        <div className="mx-auto max-w-4xl px-4 text-center">
          <FadeIn>
            <div className="rounded-3xl bg-gradient-to-br from-[#0f1f3d] to-[#1a3875] px-8 py-14 shadow-2xl">
              <Badge className="mb-5 rounded-full border-[#f97316]/40 bg-[#f97316]/15 px-4 py-1.5 text-sm font-semibold text-[#f97316]">
                ✦ Commencez dès aujourd&apos;hui — c&apos;est gratuit
              </Badge>
              <h2 className="text-3xl font-extrabold tracking-tight text-white md:text-4xl">
                Votre académie, vos règles,<br />votre succès.
              </h2>
              <p className="mx-auto mt-4 max-w-md text-blue-200/80">
                Créez gratuitement votre espace formateur ou rejoignez une formation existante en quelques secondes.
              </p>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
                <Button asChild size="lg" className="rounded-full bg-[#f97316] px-8 text-white hover:bg-[#e8650a]">
                  <Link href="/register">
                    Créer un compte gratuit <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="rounded-full border-white/30 bg-white/10 px-8 text-white backdrop-blur hover:bg-white/20"
                >
                  <Link href="/login">Se connecter</Link>
                </Button>
              </div>
            </div>
          </FadeIn>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════
          PIED DE PAGE
      ══════════════════════════════════════════════════════════════ */}
      <footer className="border-t bg-[#0a1628] py-10 text-center text-sm text-blue-300/60">
        <div className="mx-auto flex max-w-7xl flex-col items-center gap-4 px-4 md:flex-row md:justify-between">
          <div className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="AI Darasa" className="h-9 w-auto object-contain" />
            <span className="font-bold text-white">AI Darasa</span>
            <span className="text-blue-300/40">·</span>
            <span>Plateforme LMS propulsée par l&apos;IA</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-5 text-xs">
            <a href="#courses" className="hover:text-white transition-colors">Formations</a>
            <Link href="/contact"  className="hover:text-white transition-colors">Contact</Link>
            <Link href="/login"    className="hover:text-white transition-colors">Connexion</Link>
            <Link href="/register" className="hover:text-white transition-colors">Inscription</Link>
          </div>
          <span className="text-xs">© {new Date().getFullYear()} AI Darasa. Tous droits réservés.</span>
        </div>
      </footer>

    </div>
  );
}
