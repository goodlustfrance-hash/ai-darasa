"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  GraduationCap,
  LayoutDashboard,
  Layers,
  Menu,
  Play,
  Search,
  Star,
  Users,
  X,
} from "lucide-react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "@/components/theme-toggle";
import { FadeIn, StaggerContainer, StaggerItem } from "@/components/animations";
import { cn } from "@/lib/utils";

// ── Données statiques ─────────────────────────────────────────────────────────

const INSTRUCTORS = ["Marie Dupont", "Jean Lefèvre", "Aïcha Diallo", "Thomas Berger", "Fatou Sow"];
const CATEGORIES  = ["Développement", "Design", "Management", "IA & Data", "Marketing", "Langues"];

const TESTIMONIALS = [
  {
    initials: "SM",
    name: "Sophie Marchand",
    role: "Développeuse Full-Stack",
    stars: 5,
    text: "La plateforme est incroyable ! Les cours générés par l'IA sont clairs et structurés. La voix off rend l'apprentissage tellement plus agréable qu'un simple texte.",
  },
  {
    initials: "KB",
    name: "Karim Benali",
    role: "Chef de projet digital",
    stars: 5,
    text: "J'ai obtenu mon certificat en trois semaines. Les quiz interactifs m'ont vraiment aidé à valider mes connaissances à chaque étape du parcours.",
  },
  {
    initials: "AT",
    name: "Aïda Traoré",
    role: "Data Analyst & Formatrice",
    stars: 5,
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
  { id: "d1", title: "Intelligence Artificielle & Machine Learning", description: "Maîtrisez les fondamentaux de l'IA et du ML appliqués aux métiers.", modules: 5, lessons: 24, cover_gradient: "from-violet-600 to-blue-500" },
  { id: "d2", title: "Développement Web Full-Stack Moderne",         description: "React, Node.js, bases de données et déploiement cloud.", modules: 4, lessons: 18, cover_gradient: "from-blue-500 to-cyan-400" },
  { id: "d3", title: "Design UX/UI Professionnel",                   description: "Créez des interfaces utilisateur modernes et accessibles.", modules: 6, lessons: 30, cover_gradient: "from-pink-500 to-purple-500" },
];

// ── Helpers ───────────────────────────────────────────────────────────────────

function pseudoRand(seed: string, max: number) {
  let h = 5381;
  for (let i = 0; i < seed.length; i++) h = ((h << 5) + h) ^ seed.charCodeAt(i);
  return Math.abs(h) % max;
}

function StarRating({ score }: { score: number }) {
  return (
    <span className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={cn("h-3.5 w-3.5", i <= score ? "fill-amber-400 text-amber-400" : "text-gray-300")} />
      ))}
    </span>
  );
}

// Logo SVG AI Darasa (inspiré du logo officiel : livre ouvert + nœuds IA + lettre D)
function AiDarasaLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 44 44" xmlns="http://www.w3.org/2000/svg" className={className} aria-label="AI Darasa">
      {/* Pages du livre */}
      <path d="M22 30 L6 36 L6 14 L22 8 Z"  fill="#1a56db" opacity="0.9" />
      <path d="M22 30 L38 36 L38 14 L22 8 Z" fill="#f97316" opacity="0.9" />
      {/* Tranche */}
      <rect x="21" y="8" width="2" height="22" fill="#0c2e82" />
      {/* Lettre D */}
      <text x="22" y="26" textAnchor="middle" fontFamily="Arial Black, sans-serif" fontSize="11" fontWeight="900" fill="white">D</text>
      {/* Nœuds IA */}
      <circle cx="22" cy="4"  r="2.2" fill="#f97316" />
      <circle cx="14" cy="6"  r="1.6" fill="#60a5fa" />
      <circle cx="30" cy="5"  r="1.6" fill="#60a5fa" />
      <circle cx="10" cy="11" r="1.1" fill="#93c5fd" />
      <circle cx="34" cy="10" r="1.1" fill="#93c5fd" />
      {/* Lignes de connexion */}
      <line x1="22" y1="4"  x2="14" y2="6"  stroke="#93c5fd" strokeWidth="0.9" />
      <line x1="22" y1="4"  x2="30" y2="5"  stroke="#93c5fd" strokeWidth="0.9" />
      <line x1="14" y1="6"  x2="10" y2="11" stroke="#bfdbfe" strokeWidth="0.6" />
      <line x1="30" y1="5"  x2="34" y2="10" stroke="#bfdbfe" strokeWidth="0.6" />
      <line x1="22" y1="6"  x2="22" y2="8"  stroke="#1a56db" strokeWidth="1.2" />
      {/* Étoiles décoratives */}
      <circle cx="6"  cy="5"  r="1.1" fill="#fbbf24" />
      <circle cx="38" cy="3"  r="1.3" fill="#fbbf24" />
      <circle cx="35" cy="1"  r="0.8" fill="#fbbf24" />
    </svg>
  );
}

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
    <div className="min-h-screen bg-white text-gray-900">

      {/* ══════════════════════════════════════════════════════════════
          EN-TÊTE / NAVIGATION
      ══════════════════════════════════════════════════════════════ */}
      <header className="sticky top-0 z-50 border-b border-gray-200 bg-white/95 shadow-sm backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4">

          {/* Logo */}
          <Link href="/" className="flex shrink-0 items-center gap-2.5" onClick={() => setMenuOpen(false)}>
            <AiDarasaLogo className="h-10 w-10" />
            <span className="text-xl font-extrabold tracking-tight text-[#0f1f3d]">
              AI <span className="text-[#f97316]">Darasa</span>
            </span>
          </Link>

          {/* Navigation desktop */}
          <nav className="hidden items-center gap-7 text-sm font-medium text-gray-500 md:flex">
            <a href="#courses"       className="transition-colors hover:text-[#0f1f3d]">Formations</a>
            <a href="#how"           className="transition-colors hover:text-[#0f1f3d]">Comment ça marche</a>
            <a href="#testimonials"  className="transition-colors hover:text-[#0f1f3d]">Témoignages</a>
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
      <section className="bg-[#0f1f3d] text-white">
        <div className="mx-auto max-w-7xl px-4 py-20 md:py-28">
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
          BARRE DE STATISTIQUES
      ══════════════════════════════════════════════════════════════ */}
      <section className="border-b bg-white shadow-sm">
        <div className="mx-auto max-w-7xl px-4 py-7">
          <div className="grid grid-cols-2 gap-6 text-center md:grid-cols-4">
            {[
              { icon: BookOpen,          value: allCourses.length > 0 ? `${allCourses.length}+` : "∞", label: "Formations disponibles" },
              { icon: Users,             value: "2 000+",  label: "Apprenants actifs"    },
              { icon: Star,              value: "4,9 / 5", label: "Satisfaction moyenne" },
              { icon: Award,             value: "500+",    label: "Certificats délivrés" },
            ].map((s) => (
              <FadeIn key={s.label} className="flex flex-col items-center gap-1">
                <s.icon className="mb-1 h-5 w-5 text-[#f97316]" />
                <span className="text-2xl font-extrabold text-[#0f1f3d]">{s.value}</span>
                <span className="text-xs text-gray-500">{s.label}</span>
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
                const stars        = 4 + (pseudoRand(course.id, 2) === 0 ? 0 : 1);
                const reviewCount  = 40 + pseudoRand(course.id + "r", 200);
                const instructor   = INSTRUCTORS[pseudoRand(course.id + "i", INSTRUCTORS.length)];
                const category     = CATEGORIES[pseudoRand(course.id + "c", CATEGORIES.length)];
                const orgSlug      = (course as { orgSlug?: string }).orgSlug ?? "";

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
                        <span className="absolute left-3 top-3 rounded-full bg-[#f97316] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                          {category}
                        </span>
                      </div>

                      {/* Informations */}
                      <div className="flex flex-1 flex-col gap-3 p-5">
                        <h3 className="line-clamp-2 font-bold leading-snug text-[#0f1f3d] transition-colors group-hover:text-[#f97316]">
                          {course.title}
                        </h3>

                        {/* Instructeur */}
                        <div className="flex items-center gap-2 text-xs text-gray-500">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0f1f3d] text-[10px] font-bold text-white">
                            {instructor[0]}
                          </span>
                          <span>{instructor}</span>
                        </div>

                        {/* Étoiles */}
                        <div className="flex items-center gap-2">
                          <StarRating score={stars} />
                          <span className="text-xs font-semibold text-amber-600">{stars}.0</span>
                          <span className="text-xs text-gray-400">({reviewCount} avis)</span>
                        </div>

                        {/* Modules / leçons */}
                        <div className="flex items-center gap-4 text-xs text-gray-400">
                          <span className="inline-flex items-center gap-1">
                            <Layers className="h-3.5 w-3.5" /> {course.modules} module{course.modules !== 1 ? "s" : ""}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <BookOpen className="h-3.5 w-3.5" /> {course.lessons} leçon{course.lessons !== 1 ? "s" : ""}
                          </span>
                        </div>

                        {/* Prix + bouton */}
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
          TÉMOIGNAGES
      ══════════════════════════════════════════════════════════════ */}
      <section id="testimonials" className="bg-[#0f1f3d] py-20 text-white">
        <div className="mx-auto max-w-7xl px-4">
          <FadeIn className="mb-12 text-center">
            <h2 className="text-3xl font-extrabold tracking-tight md:text-4xl">
              Ce que disent nos <span className="text-[#f97316]">apprenants</span>
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-blue-200/70">
              Des milliers d&apos;étudiants font confiance à AI Darasa pour progresser dans leur carrière.
            </p>
          </FadeIn>

          <div className="grid gap-6 md:grid-cols-3">
            {TESTIMONIALS.map((t, i) => (
              <FadeIn key={t.name} delay={i * 0.1}>
                <div className="flex h-full flex-col rounded-2xl border border-white/10 bg-white/5 p-6 backdrop-blur transition hover:bg-white/10">
                  {/* Étoiles */}
                  <div className="mb-4 flex gap-1">
                    {[1,2,3,4,5].map((s) => <Star key={s} className="h-4 w-4 fill-[#f97316] text-[#f97316]" />)}
                  </div>
                  {/* Texte */}
                  <p className="flex-1 text-sm leading-relaxed text-blue-100/90">&ldquo;{t.text}&rdquo;</p>
                  {/* Auteur */}
                  <div className="mt-5 flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f97316] text-sm font-bold text-white">
                      {t.initials}
                    </div>
                    <div>
                      <p className="text-sm font-bold">{t.name}</p>
                      <p className="text-xs text-blue-300/70">{t.role}</p>
                    </div>
                  </div>
                </div>
              </FadeIn>
            ))}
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
            <AiDarasaLogo className="h-7 w-7" />
            <span className="font-bold text-white">AI Darasa</span>
            <span className="text-blue-300/40">·</span>
            <span>Plateforme LMS propulsée par l&apos;IA</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-5 text-xs">
            <a href="#courses" className="hover:text-white transition-colors">Formations</a>
            <Link href="/login"    className="hover:text-white transition-colors">Connexion</Link>
            <Link href="/register" className="hover:text-white transition-colors">Inscription</Link>
          </div>
          <span className="text-xs">© {new Date().getFullYear()} AI Darasa. Tous droits réservés.</span>
        </div>
      </footer>

    </div>
  );
}
