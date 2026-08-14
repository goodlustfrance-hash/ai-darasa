"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight, Award, BarChart3, BookOpen, CheckCircle2,
  ChevronRight, GraduationCap, LayoutDashboard, Layers,
  LogOut, Menu, Mic2, Play, Search, Sparkles, Star, Users, Wand2, X,
} from "lucide-react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "@/components/theme-toggle";
import { LanguageToggle } from "@/components/language-toggle";
import { FadeIn, StaggerContainer, StaggerItem } from "@/components/animations";
import { useT } from "@/lib/i18n";
import {
  loadHomepageSettings, fetchHomepageSettings, btnRadius, heroSkin,
  DEFAULT_SETTINGS, HERO_GRADIENTS,
  type HomepageSettings,
} from "@/lib/homepage-settings";
import { loadFeaturedCourses, type FeaturedCourse } from "@/lib/featured-courses";
import { loadPage } from "@/lib/site-pages";
import { clearLocalSession } from "@/lib/role";
import { BlockRenderer } from "@/components/block-renderer";
import { cn } from "@/lib/utils";
import { encreSur, lisibleSur } from "@/lib/couleurs";
import { useModeSombre } from "@/lib/use-mode-sombre";
import type { PageBlock } from "@/lib/site-pages";

// ── Illustration héros ────────────────────────────────────────────────────────

function HeroIllustration() {
  return (
    <div className="relative h-[400px] w-full select-none">
      <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl">
        <div className="absolute inset-0 rounded-3xl bg-gradient-to-br from-blue-800/40 via-violet-800/30 to-cyan-900/20" />
        <div
          className="absolute inset-0 opacity-25"
          style={{
            backgroundImage: "radial-gradient(circle, rgba(255,255,255,0.5) 1px, transparent 1px)",
            backgroundSize: "22px 22px",
          }}
        />
        <motion.div
          animate={{ scale: [1, 1.15, 1], opacity: [0.25, 0.4, 0.25] }}
          transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
          className="absolute left-1/2 top-1/3 h-48 w-48 -translate-x-1/2 -translate-y-1/2 rounded-full bg-blue-500/30 blur-3xl"
        />
        <motion.div
          animate={{ scale: [1, 1.2, 1], opacity: [0.2, 0.35, 0.2] }}
          transition={{ duration: 8, repeat: Infinity, ease: "easeInOut", delay: 1 }}
          className="absolute bottom-1/4 right-1/4 h-36 w-36 rounded-full bg-violet-500/30 blur-3xl"
        />
        <motion.div
          animate={{ scale: [1, 1.1, 1], opacity: [0.15, 0.3, 0.15] }}
          transition={{ duration: 5, repeat: Infinity, ease: "easeInOut", delay: 2 }}
          className="absolute right-1/3 top-1/4 h-28 w-28 rounded-full bg-cyan-400/20 blur-2xl"
        />
        <svg className="absolute inset-0 h-full w-full opacity-10" viewBox="0 0 400 400" fill="none">
          <circle cx="200" cy="200" r="160" stroke="white" strokeWidth="0.5" strokeDasharray="4 6" />
          <circle cx="200" cy="200" r="110" stroke="white" strokeWidth="0.5" strokeDasharray="3 8" />
        </svg>
        <div className="absolute inset-0 rounded-3xl ring-1 ring-inset ring-white/10" />
      </div>

      {/* Carte cours */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4, duration: 0.6 }}
        className="absolute left-4 top-6 w-56 overflow-hidden rounded-2xl bg-white shadow-2xl shadow-black/30"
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

      {/* Badge certifié */}
      <motion.div
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.6, duration: 0.5 }}
        className="absolute right-4 top-8 flex items-center gap-2 rounded-full px-3.5 py-2 shadow-lg"
        style={{ backgroundColor: "#f97316", boxShadow: "0 4px 14px rgba(249,115,22,0.4)" }}
      >
        <Award className="h-4 w-4 text-white" />
        <span className="text-xs font-bold text-white">Certifié ✓</span>
      </motion.div>

      {/* Carte progression */}
      <motion.div
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.7, duration: 0.6 }}
        className="absolute bottom-8 right-2 w-52 rounded-2xl bg-white p-4 shadow-2xl shadow-black/25"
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
        className="absolute bottom-4 left-2 flex items-center gap-2.5 rounded-xl bg-white px-3 py-2.5 shadow-lg shadow-black/15"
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
  id: string; title: string; description: string;
  cover_image?: string; cover_gradient?: string;
  modules: number; lessons: number;
}
interface PublicOrg {
  id: string; name: string; logo_url?: string | null;
  primary_color: string; slug?: string; courses: PublicCourse[];
}
type SessionState = { role: string; name?: string; dashboardHref: string } | null;

function getDashboardHref(role: string) {
  if (role === "SUPER_ADMIN") return "/admin-super";
  if (role === "STUDENT")     return "/student";
  return "/admin-pro";
}


const FEAT_ICONS = [Wand2, Mic2, BarChart3, Award] as const;

// ── Zone de blocs inline ──────────────────────────────────────────────────────

function BlockZone({ blocks }: { blocks: PageBlock[] }) {
  if (!blocks.length) return null;
  return (
    <section className="bg-white py-12">
      <div className="mx-auto max-w-4xl px-4">
        <BlockRenderer blocks={blocks} />
      </div>
    </section>
  );
}

// ── Page principale ───────────────────────────────────────────────────────────

export default function LandingPage() {
  const t = useT();
  const router = useRouter();
  const sombre = useModeSombre();

  const [orgs, setOrgs]           = React.useState<PublicOrg[]>([]);
  const [session, setSession]     = React.useState<SessionState>(null);
  const [menuOpen, setMenuOpen]   = React.useState(false);
  const [search, setSearch]       = React.useState("");
  // DEFAULT_SETTINGS et non le localStorage : lire le navigateur pendant le
  // rendu donnait au premier rendu client un résultat différent de celui du
  // serveur, React abandonnait l'hydratation et refabriquait toute la page.
  // Les réglages réels arrivent juste après, dans l'effet ci-dessous.
  const [hp, setHp]               = React.useState<HomepageSettings>(DEFAULT_SETTINGS);
  const [demoCourses, setDemoCourses] = React.useState<FeaturedCourse[]>([]);
  const [homeBlocks,           setHomeBlocks]           = React.useState<PageBlock[]>([]);
  const [blocksBeforeHero,     setBlocksBeforeHero]     = React.useState<PageBlock[]>([]);
  const [blocksTop,            setBlocksTop]            = React.useState<PageBlock[]>([]);
  const [blocksAfterCourses,   setBlocksAfterCourses]   = React.useState<PageBlock[]>([]);
  const [blocksAfterBuilder,   setBlocksAfterBuilder]   = React.useState<PageBlock[]>([]);

  React.useEffect(() => {
    fetch("/api/public/courses")
      .then(r => r.json()).then(d => setOrgs(d.orgs ?? [])).catch(() => {});

    fetch("/api/auth/me")
      .then(r => r.json())
      .then(d => {
        if (d.user?.role) {
          setSession({ role: d.user.role, name: d.user.name, dashboardHref: getDashboardHref(d.user.role) });
        } else if (d.demo) {
          const stored = typeof localStorage !== "undefined" ? localStorage.getItem("ai-darasa-role") : null;
          if (stored) setSession({ role: stored, dashboardHref: getDashboardHref(stored) });
        }
      }).catch(() => {});

    // Blocs personnalisés de la homepage (5 zones)
    setBlocksBeforeHero(loadPage("homepage-before-hero").blocks);
    setHomeBlocks(loadPage("homepage").blocks);
    setBlocksTop(loadPage("homepage-top").blocks);
    setBlocksAfterCourses(loadPage("homepage-after-courses").blocks);
    setBlocksAfterBuilder(loadPage("homepage-after-builder").blocks);

    // Formations en vedette (éditables depuis admin)
    setDemoCourses(loadFeaturedCourses());

    // Habillage publié par le Super Admin : il fait foi pour tous les
    // visiteurs, là où le localStorage ne parlait qu'à son propre navigateur.
    fetchHomepageSettings().then(setHp).catch(() => {});

    // Mise à jour en temps réel quand l'admin modifie les settings
    const onSettingsChange = () => setHp(loadHomepageSettings());
    const onFeaturedChange = () => setDemoCourses(loadFeaturedCourses());
    // Même onglet : événements custom
    const onPageSaved = (e: Event) => {
      const slug = (e as CustomEvent<string>).detail;
      if (slug === "homepage-before-hero")   setBlocksBeforeHero(loadPage("homepage-before-hero").blocks);
      if (slug === "homepage")               setHomeBlocks(loadPage("homepage").blocks);
      if (slug === "homepage-top")           setBlocksTop(loadPage("homepage-top").blocks);
      if (slug === "homepage-after-courses") setBlocksAfterCourses(loadPage("homepage-after-courses").blocks);
      if (slug === "homepage-after-builder") setBlocksAfterBuilder(loadPage("homepage-after-builder").blocks);
    };
    // Onglets différents : événement storage localStorage
    const onStorage = (e: StorageEvent) => {
      if (!e.key) return;
      if (e.key === "ai-darasa-featured-courses") setDemoCourses(loadFeaturedCourses());
      if (e.key === "hp-settings")                setHp(loadHomepageSettings());
      if (e.key.startsWith("ai-darasa-page-")) {
        const slug = e.key.replace("ai-darasa-page-", "");
        if (slug === "homepage-before-hero")   setBlocksBeforeHero(loadPage(slug).blocks);
        if (slug === "homepage")               setHomeBlocks(loadPage(slug).blocks);
        if (slug === "homepage-top")           setBlocksTop(loadPage(slug).blocks);
        if (slug === "homepage-after-courses") setBlocksAfterCourses(loadPage(slug).blocks);
        if (slug === "homepage-after-builder") setBlocksAfterBuilder(loadPage(slug).blocks);
      }
    };
    window.addEventListener("hp-settings-changed", onSettingsChange);
    window.addEventListener("featured-courses-changed", onFeaturedChange);
    window.addEventListener("site-page-saved", onPageSaved);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("hp-settings-changed", onSettingsChange);
      window.removeEventListener("featured-courses-changed", onFeaturedChange);
      window.removeEventListener("site-page-saved", onPageSaved);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const allCourses = orgs.flatMap(o =>
    o.courses.map(c => ({
      ...c,
      orgName: o.name,
      orgColor: o.primary_color,
      orgLogo: o.logo_url ?? null,
      orgSlug: o.slug ?? o.id,
    }))
  );
  const displayCourses = allCourses.length > 0
    ? allCourses
    : demoCourses.map(c => ({ ...c, orgName: "AI Darasa", orgColor: "#1a56db", orgLogo: null, orgSlug: "" }));
  const isDemo    = allCourses.length === 0;
  const filtered  = search.trim()
    ? displayCourses.filter(c => c.title.toLowerCase().includes(search.toLowerCase()))
    : displayCourses;

  async function handleLogout() {
    try { await fetch("/api/auth/logout", { method: "POST" }); } catch {}
    clearLocalSession();
    setSession(null);
    setMenuOpen(false);
    router.push("/");
  }

  // Raccourcis personnalisation
  const accent    = hp.accentColor;
  // Les couleurs de marque sont posées en style en ligne : aucune feuille de
  // style ne peut les corriger. Mesuré en mode sombre : le prix d'un cours à
  // 1,88:1, « Gratuit » en noir sur noir à 1,12:1. On distingue donc l'ENCRE
  // (corrigée pour rester lisible) du FOND (inchangé, sinon le texte blanc
  // des boutons casserait à son tour).
  const FOND_CARTE = sombre ? "#121216" : "#ffffff";
  const encreAccent = lisibleSur(accent, FOND_CARTE);
  const encreSurAccent = encreSur(accent);
  const br        = btnRadius(hp.buttonShape);
  const heroBg    = HERO_GRADIENTS[hp.heroGradient].bg;
  const sec       = hp.sections;

  // Habillage du héros : teinte du voile, police et taille du titre, blocs
  // affichés. Le même calcul sert à l'aperçu de l'éditeur.
  const skin      = heroSkin(hp);
  const clair     = skin.texteClair;

  // Style bouton principal (accent + forme)
  const primaryBtn = (extra = "") =>
    cn(br, "px-5 transition-opacity hover:opacity-90", extra);

  return (
    <div className="min-h-screen overflow-x-hidden bg-white text-gray-900">


      {/* ══ EN-TÊTE ══════════════════════════════════════════════════════════ */}
      <header className="sticky top-0 z-50 border-b border-gray-200 bg-white/95 shadow-sm backdrop-blur-md">
        <div className="mx-auto flex h-20 max-w-7xl items-center justify-between gap-4 px-4">

          <Link href="/" className="flex shrink-0 flex-col items-center" onClick={() => setMenuOpen(false)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="AI Darasa" className="h-14 sm:h-16 w-auto object-contain" />
            <span className="hidden sm:block text-[9px] font-semibold tracking-[0.18em] text-gray-400 uppercase -mt-0.5">
              Intelligent Learning Platform
            </span>
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-medium text-gray-500 md:flex">
            <a href="#courses"      className="transition-colors hover:text-[#0f1f3d]">{t.nav.courses}</a>
            <a href="#how"          className="transition-colors hover:text-[#0f1f3d]">{t.nav.how}</a>
            <a href="#testimonials" className="transition-colors hover:text-[#0f1f3d]">{t.nav.testimonials}</a>
            <Link href="/tarifs"    className="transition-colors hover:text-[#0f1f3d]">{t.nav.pricing}</Link>
            <Link href="/contact"   className="transition-colors hover:text-[#0f1f3d]">{t.nav.contact}</Link>
          </nav>

          <div className="hidden items-center gap-2 md:flex">
            <LanguageToggle />
            <ThemeToggle />
            {session ? (
              <Button asChild className={primaryBtn("px-5")} style={{ backgroundColor: accent, color: encreSurAccent }}>
                <Link href={session.dashboardHref}>
                  <LayoutDashboard className="h-4 w-4" /> {t.nav.dashboard}
                </Link>
              </Button>
            ) : (
              <>
                <Button variant="ghost" asChild className="font-medium text-gray-700">
                  <Link href="/login">{t.nav.login}</Link>
                </Button>
                <Button asChild className={primaryBtn("px-5")} style={{ backgroundColor: accent, color: encreSurAccent }}>
                  <Link href="/register">{t.nav.register}</Link>
                </Button>
              </>
            )}
          </div>

          <div className="flex items-center gap-1 md:hidden">
            <LanguageToggle />
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setMenuOpen(v => !v)}
              aria-label={menuOpen ? "Fermer le menu" : "Ouvrir le menu"}
              className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-gray-100"
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <div className="border-t bg-white px-4 py-4 md:hidden">
            <nav className="flex flex-col gap-1 text-sm font-medium">
              <a href="#courses"      onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2.5 hover:bg-gray-50">{t.nav.courses}</a>
              <a href="#how"          onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2.5 hover:bg-gray-50">{t.nav.how}</a>
              <a href="#testimonials" onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2.5 hover:bg-gray-50">{t.nav.testimonials}</a>
              <Link href="/tarifs"    onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2.5 hover:bg-gray-50">{t.nav.pricing}</Link>
              <Link href="/contact"   onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2.5 hover:bg-gray-50">{t.nav.contact}</Link>
            </nav>
            <div className="mt-3 flex flex-col gap-2">
              {session ? (
                <>
                  <Button asChild className={cn(primaryBtn("w-full"))} style={{ backgroundColor: accent, color: encreSurAccent }} onClick={() => setMenuOpen(false)}>
                    <Link href={session.dashboardHref}><LayoutDashboard className="h-4 w-4" /> {t.nav.dashboard}</Link>
                  </Button>
                  <Button variant="outline" className="w-full gap-2 border-red-200 text-red-600 hover:bg-red-50" onClick={handleLogout}>
                    <LogOut className="h-4 w-4" /> Se déconnecter
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="outline" asChild className="w-full" onClick={() => setMenuOpen(false)}>
                    <Link href="/login">{t.nav.login}</Link>
                  </Button>
                  <Button asChild className={cn(primaryBtn("w-full"))} style={{ backgroundColor: accent, color: encreSurAccent }} onClick={() => setMenuOpen(false)}>
                    <Link href="/register">{t.nav.register}</Link>
                  </Button>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* ── Zone : avant le héro ─────────────────────────────────────────── */}
      <BlockZone blocks={blocksBeforeHero} />

      {/* ══ SECTION HÉROS ════════════════════════════════════════════════════ */}
      <section
        className={cn("relative overflow-hidden", clair ? "text-white" : "text-gray-900")}
        style={{ background: heroBg }}
      >
        {/* Image de fond : le dégradé reste dessous et sert de repli. Un voile
            réglable — sombre pour assombrir une photo claire, clair pour
            éclaircir une photo sombre — garde le texte lisible.

            Ces trois calques sont TOUJOURS rendus, même sans image. Les
            réglages arrivent d'une requête qui se terminait parfois pendant
            l'hydratation : ajouter des éléments à ce moment-là faisait
            diverger le HTML du serveur, React abandonnait et refabriquait la
            page entière. En ne faisant plus varier que des styles, la
            structure reste identique du début à la fin. */}
        <div
          className="absolute inset-0 bg-cover"
          style={{
            backgroundImage: hp.heroImage ? `url(${JSON.stringify(hp.heroImage)})` : undefined,
            // Cadrage réglable : sur mobile la colonne est étroite et le
            // sujet de la photo sortait du champ sans moyen de le ramener.
            backgroundPosition: `${hp.heroPosX ?? 50}% ${hp.heroPosY ?? 50}%`,
          }}
          aria-hidden
        />
        {/* Voile plus dense en bas sur mobile, où le texte couvre toute la
            largeur ; en dégradé latéral sur grand écran, pour laisser
            l'image respirer à droite. */}
        <div
          className="absolute inset-0 md:hidden"
          style={{ background: hp.heroImage ? skin.voile(true) : undefined }}
          aria-hidden
        />
        <div
          className="absolute inset-0 hidden md:block"
          style={{ background: hp.heroImage ? skin.voile(false) : undefined }}
          aria-hidden
        />
        <div className="relative mx-auto max-w-7xl px-4 py-16 md:py-28">
          <div className="grid items-center gap-12 md:grid-cols-2">

            <motion.div
              initial={{ opacity: 0, y: 28 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="min-w-0"
            >
              {/* Les blocs sont masqués en CSS, jamais retirés du DOM : leur
                  visibilité vient des réglages, et un réglage qui arrive
                  pendant l'hydratation ne doit pas changer la structure. */}
              <Badge
                className={cn(
                  "mb-5 rounded-full px-4 py-1.5 text-sm font-semibold",
                  clair ? "border-white/20 bg-white/15" : "border-gray-900/10 bg-white/70",
                  !skin.blocs.badge && "hidden"
                )}
                style={{ color: encreAccent }}
              >
                {t.hero.badge}
              </Badge>

              <h1
                  className={cn(
                    "font-extrabold leading-tight tracking-tight",
                    !skin.blocs.title && "hidden"
                  )}
                  style={{
                    fontFamily: skin.police,
                    // Taille fluide : elle suit la largeur de l'écran, puis
                    // l'échelle choisie la multiplie — le titre reste donc
                    // proportionné du téléphone au grand écran.
                    fontSize: `calc(clamp(1.875rem, 1.1rem + 3.4vw, 3.75rem) * ${skin.echelle})`,
                  }}
                >
                  {t.hero.line1}<br />{t.hero.line2}<br />
                  <span style={{ color: encreAccent }}>{t.hero.line3}</span>
              </h1>

              <p className={cn(
                "mt-5 max-w-lg text-lg leading-relaxed",
                clair ? "text-blue-200/80" : "text-gray-700",
                !skin.blocs.description && "hidden"
              )}>
                {t.hero.desc}
              </p>

              <div className={cn(
                  "mt-8 flex overflow-hidden rounded-full border backdrop-blur-sm transition",
                  clair
                    ? "border-white/20 bg-white/10 focus-within:border-white/60"
                    : "border-gray-900/15 bg-white/70 focus-within:border-gray-900/40",
                  !skin.blocs.search && "hidden"
                )}>
                  <span className={cn("flex shrink-0 items-center pl-4", clair ? "text-blue-300" : "text-gray-500")}>
                    <Search className="h-4 w-4" />
                  </span>
                  <input
                    type="search"
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    placeholder={t.hero.searchPlaceholder}
                    className={cn(
                      "min-w-0 flex-1 bg-transparent px-3 py-3.5 text-sm focus:outline-none",
                      clair ? "text-white placeholder:text-blue-300/60" : "text-gray-900 placeholder:text-gray-500"
                    )}
                  />
                  <a href="#courses" className="m-1.5 shrink-0 whitespace-nowrap px-4 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-90 sm:px-5" style={{ backgroundColor: accent, borderRadius: hp.buttonShape === "pill" ? "9999px" : hp.buttonShape === "square" ? "4px" : "8px" }}>
                    {t.hero.searchBtn}
                  </a>
              </div>

              <div className={cn("mt-6 flex flex-wrap gap-3", !skin.blocs.buttons && "hidden")}>
                  {session ? (
                    <Button asChild size="lg" className={primaryBtn("px-7")} style={{ backgroundColor: accent, color: encreSurAccent }}>
                      <Link href={session.dashboardHref}>
                        <LayoutDashboard className="h-4 w-4" /> {t.hero.ctaDashboard}
                      </Link>
                    </Button>
                  ) : (
                    <>
                      <Button asChild size="lg" className={primaryBtn("px-7")} style={{ backgroundColor: accent, color: encreSurAccent }}>
                        <Link href="/register">{t.hero.ctaMain} <ArrowRight className="h-4 w-4" /></Link>
                      </Button>
                      <Button asChild size="lg" variant="outline" className={cn(
                        br, "px-7 backdrop-blur",
                        clair
                          ? "border-white/30 bg-white/10 text-white hover:bg-white/20"
                          : "border-gray-900/25 bg-white/70 text-gray-900 hover:bg-white"
                      )}>
                        <Link href="/login">{t.hero.ctaLogin}</Link>
                      </Button>
                    </>
                  )}
              </div>
            </motion.div>

            {/* Les cartes animées se superposent à l'image de fond quand il y
                en a une — c'était la demande d'origine. L'interrupteur de
                l'éditeur tranche : image seule, cartes seules, ou les deux. */}
            <div className={cn(skin.blocs.illustration ? "hidden md:block" : "hidden")}>
              <HeroIllustration />
            </div>
          </div>
        </div>
      </section>

      {/* ── Zone : après le héro ─────────────────────────────────────────── */}
      <BlockZone blocks={blocksTop} />

      {/* ══ FONCTIONNALITÉS CLÉS ═════════════════════════════════════════════ */}
      {sec.features && (
        <section className="border-b bg-white">
          <div className="mx-auto max-w-7xl px-4 py-10">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {([
                { gradFrom: "from-blue-500",    gradTo: "to-violet-500", bg: "bg-blue-50"    },
                { gradFrom: "from-violet-500",  gradTo: "to-pink-500",   bg: "bg-violet-50"  },
                { gradFrom: "from-orange-500",  gradTo: "to-amber-400",  bg: "bg-orange-50"  },
                { gradFrom: "from-emerald-500", gradTo: "to-teal-400",   bg: "bg-emerald-50" },
              ] as const).map(({ gradFrom, gradTo, bg }, idx) => {
                const Icon = FEAT_ICONS[idx];
                const feat = t.features[idx];
                return (
                  <FadeIn key={feat.title}>
                    <div className={cn("flex flex-col gap-3 rounded-2xl p-5 transition-all duration-200 hover:-translate-y-1 hover:shadow-md", bg)}>
                      <div className={cn("flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-md", gradFrom, gradTo)}>
                        <Icon className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="font-bold text-[#0f1f3d]">{feat.title}</p>
                        <p className="mt-1 text-xs leading-relaxed text-gray-500">{feat.desc}</p>
                      </div>
                    </div>
                  </FadeIn>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ══ FORMATIONS POPULAIRES ════════════════════════════════════════════ */}
      {sec.courses && (
        <section id="courses" className="bg-gray-50 py-20">
          <div className="mx-auto max-w-7xl px-4">
            <FadeIn className="mb-10 text-center">
              <h2 className="text-3xl font-extrabold tracking-tight text-[#0f1f3d] md:text-4xl">
                {t.courses.title} <span style={{ color: encreAccent }}>{t.courses.titleAccent}</span>
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-gray-500">{t.courses.subtitle}</p>
              {isDemo && <Badge variant="secondary" className="mt-3">{t.courses.demo}</Badge>}
            </FadeIn>

            {filtered.length === 0 ? (
              <p className="text-center text-gray-400">{t.courses.empty}</p>
            ) : (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {filtered.map((course, i) => {
                  const orgSlug  = (course as { orgSlug?: string }).orgSlug ?? "";
                  const category = (course as { category?: string }).category;
                  // Les couleurs suivent l'organisme, mais le catalogue reste
                  // celui d'AI Darasa : pas de logo tiers sur les cartes.
                  const orgColor = (course as { orgColor?: string }).orgColor || accent;
                  // La fiche complète — résumé, objectifs, programme — n'existe
                  // que pour une vraie formation. Les exemples de démonstration
                  // n'ont rien à afficher derrière le clic.
                  const ficheHref = isDemo ? null : `/share/${course.id}`;
                  return (
                    <FadeIn key={course.id} delay={i * 0.05}>
                      <div className="group flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm transition-all hover:-translate-y-1 hover:shadow-xl hover:shadow-gray-300/60">
                        <div className={cn(
                          "relative h-52 overflow-hidden",
                          (course as { cover_image?: string }).cover_image
                            ? "bg-gray-100"
                            : cn("bg-gradient-to-br", course.cover_gradient ?? "from-blue-600 to-cyan-400")
                        )}>
                          {(course as { cover_image?: string }).cover_image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={(course as { cover_image?: string }).cover_image} alt={course.title}
                              className="absolute inset-0 h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-105" />
                          ) : (
                            <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
                          )}
                          {category && (
                            <span
                              className="absolute left-3 top-3 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white"
                              style={{ backgroundColor: (course as { badge_color?: string }).badge_color || orgColor, color: encreSur((course as { badge_color?: string }).badge_color || orgColor) }}
                            >
                              {category}
                            </span>
                          )}
                          {/* Pas de logo d'organisme ici : le catalogue est
                              celui d'AI Darasa. La marque de l'Admin PRO
                              apparaît sur ce qu'il diffuse lui-même — fiche
                              partagée, PDF, HTML et SCORM. */}
                          {/* Toute la vignette mène à la fiche. Un lien posé
                              par-dessus plutôt qu'autour : imbriquer un bouton
                              dans un lien produirait du HTML invalide. */}
                          {ficheHref && (
                            <Link
                              href={ficheHref}
                              aria-label={course.title}
                              className="absolute inset-0"
                            />
                          )}
                        </div>
                        <div className="flex flex-1 flex-col gap-3 p-5">
                          <h3 className="line-clamp-2 font-bold leading-snug text-[#0f1f3d] transition-colors" style={{ ["--accent" as string]: accent }}>
                            {ficheHref ? (
                              <Link href={ficheHref} className="hover:underline">{course.title}</Link>
                            ) : (
                              course.title
                            )}
                          </h3>
                          {course.description && (
                            <p className="line-clamp-2 text-xs leading-relaxed text-gray-500">{course.description}</p>
                          )}
                          <div className="flex items-center gap-4 text-xs text-gray-400">
                            <span className="inline-flex items-center gap-1">
                              <Layers className="h-3.5 w-3.5" /> {course.modules} {t.courses.module}{course.modules !== 1 ? "s" : ""}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <BookOpen className="h-3.5 w-3.5" /> {course.lessons} {t.courses.lesson}{course.lessons !== 1 ? "s" : ""}
                            </span>
                          </div>
                          <div className="mt-auto flex items-center justify-between">
                            {(() => {
                              const price    = (course as { price?: number }).price;
                              const currency = (course as { currency?: string }).currency ?? "€";
                              return (
                                <span className="text-base font-extrabold" style={{ color: lisibleSur(orgColor, FOND_CARTE) }}>
                                  {price && price > 0 ? `${price} ${currency}` : t.courses.free}
                                </span>
                              );
                            })()}
                            <Button
                              asChild
                              size="sm"
                              className={cn(br, "text-white hover:opacity-90")}
                              style={{ backgroundColor: orgColor, color: encreSur(orgColor) }}
                            >
                              {/* Le visiteur lit d'abord la fiche — résumé,
                                  objectifs, programme — puis s'inscrit depuis
                                  celle-ci. La formation voyage avec le lien :
                                  la demande d'accès part dès l'inscription. */}
                              <Link
                                href={
                                  ficheHref ??
                                  (orgSlug
                                    ? `/register?org=${orgSlug}&course=${course.id}`
                                    : `/register?course=${course.id}`)
                                }
                              >
                                {ficheHref ? t.courses.details : t.courses.enroll}{" "}
                                <ChevronRight className="h-3.5 w-3.5" />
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
      )}

      {/* ── Zone : après les formations ──────────────────────────────────── */}
      <BlockZone blocks={blocksAfterCourses} />

      {/* ══ VITRINE AI BUILDER ═══════════════════════════════════════════════ */}
      {sec.builder && (
        <section className="overflow-hidden bg-[#f0f4ff] py-20">
          <div className="mx-auto max-w-7xl px-4">
            <div className="grid items-center gap-12 lg:grid-cols-2">

              <motion.div
                initial={{ opacity: 0, x: -30 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                className="relative"
              >
                <div className="relative overflow-hidden rounded-2xl shadow-2xl shadow-blue-900/20">
                  <div className="flex items-center gap-2 bg-[#1a2f50] px-4 py-3">
                    <div className="flex gap-1.5">
                      <div className="h-2.5 w-2.5 rounded-full bg-red-400/80" />
                      <div className="h-2.5 w-2.5 rounded-full bg-yellow-400/80" />
                      <div className="h-2.5 w-2.5 rounded-full bg-green-400/80" />
                    </div>
                    <div className="mx-auto flex h-6 items-center rounded-full bg-white/10 px-6 text-[9px] text-white/40">ai-darasa.com/builder</div>
                  </div>
                  <div className="flex bg-[#f9fafb]" style={{ height: 280 }}>
                    <div className="w-40 shrink-0 space-y-1 border-r border-gray-200 bg-white p-3">
                      <p className="mb-2 text-[8px] font-bold uppercase tracking-wider text-gray-400">Structure</p>
                      {["Module 1 · Intro", "Leçon 1.1", "Leçon 1.2", "Quiz · Module 1", "Module 2 · Pratique"].map((item, i) => (
                        <div key={item} className={cn("rounded-lg px-2.5 py-1.5 text-[9px] font-medium",
                          i === 0 ? "bg-[#0f1f3d] text-white" :
                          i === 1 ? "ml-3 bg-blue-50 text-blue-700 ring-1 ring-blue-200" :
                          "ml-3 text-gray-400"
                        )}>{item}</div>
                      ))}
                    </div>
                    <div className="flex-1 p-4">
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <div className="h-3 w-1/2 rounded-full bg-gray-200" />
                        <div className="flex h-6 items-center rounded-full px-3 text-[8px] font-bold text-white" style={{ backgroundColor: accent, color: encreSurAccent }}>Publier</div>
                      </div>
                      <div className="mb-3 flex h-24 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 shadow-md">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/25 backdrop-blur">
                          <Play className="h-4 w-4 fill-white text-white" />
                        </div>
                      </div>
                      <div className="mb-4 space-y-1.5">
                        <div className="h-2 w-full rounded-full bg-gray-100" />
                        <div className="h-2 w-4/5 rounded-full bg-gray-100" />
                        <div className="h-2 w-3/5 rounded-full bg-gray-100" />
                      </div>
                      <div className="flex items-center gap-2 rounded-xl border border-orange-200 bg-orange-50 px-3 py-2">
                        <Sparkles className="h-3.5 w-3.5" style={{ color: encreAccent }} />
                        <span className="flex-1 text-[9px] text-gray-400">Générer le contenu avec l&apos;IA…</span>
                        <div className="flex h-5 w-5 items-center justify-center rounded-full" style={{ backgroundColor: accent, color: encreSurAccent }}>
                          <ArrowRight className="h-3 w-3 text-white" />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                <motion.div initial={{ opacity: 0, scale: 0.8 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} transition={{ delay: 0.4 }}
                  className="absolute -right-3 -top-4 flex items-center gap-2 rounded-full px-4 py-2 shadow-lg" style={{ backgroundColor: accent, color: encreSurAccent }}>
                  <Wand2 className="h-3.5 w-3.5 text-white" />
                  <span className="text-xs font-bold text-white">Cours généré en 30 s</span>
                </motion.div>
                <motion.div initial={{ opacity: 0, scale: 0.8 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} transition={{ delay: 0.6 }}
                  className="absolute -bottom-4 -left-3 flex items-center gap-2 rounded-2xl bg-white px-4 py-2.5 shadow-lg shadow-black/10">
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-100">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-gray-900">Voix off générée</p>
                    <p className="text-[9px] text-gray-400">14 voix FR/EN incluses</p>
                  </div>
                </motion.div>
              </motion.div>

              <motion.div initial={{ opacity: 0, x: 30 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }} className="space-y-6">
                <Badge className="rounded-full border-white/20 px-4 py-1.5 text-sm font-semibold" style={{ color: accent, backgroundColor: `${accent}18` }}>{t.builder.badge}</Badge>
                <h2 className="text-3xl font-extrabold tracking-tight text-[#0f1f3d] md:text-4xl">
                  {t.builder.title} <span style={{ color: encreAccent }}>{t.builder.titleAccent}</span>
                </h2>
                <p className="leading-relaxed text-gray-500">{t.builder.desc}</p>
                <ul className="space-y-3">
                  {([
                    { Icon: Wand2,     color: "bg-blue-100 text-blue-700"       },
                    { Icon: Mic2,      color: "bg-violet-100 text-violet-700"   },
                    { Icon: BarChart3, color: "bg-orange-100 text-orange-700"   },
                    { Icon: Award,     color: "bg-emerald-100 text-emerald-700" },
                  ] as const).map(({ Icon, color }, idx) => (
                    <li key={idx} className="flex items-center gap-3 text-sm text-gray-700">
                      <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-xl", color)}>
                        <Icon className="h-4 w-4" />
                      </span>
                      {t.builder.features[idx]}
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap gap-3 pt-2">
                  <Button asChild size="lg" className={cn(br, "px-7 bg-[#0f1f3d] text-white hover:bg-[#1a3060]")}>
                    <Link href="/register">{t.builder.ctaMain} <ArrowRight className="h-4 w-4" /></Link>
                  </Button>
                  <Button asChild size="lg" variant="outline" className={cn(br, "border-[#0f1f3d]/30 text-[#0f1f3d] hover:bg-[#0f1f3d]/5")}>
                    <Link href="/admin-pro/builder">{t.builder.ctaBuilder}</Link>
                  </Button>
                </div>
              </motion.div>
            </div>
          </div>
        </section>
      )}

      {/* ── Zone : après le builder / fonctionnalités ────────────────────── */}
      <BlockZone blocks={blocksAfterBuilder} />

      {/* ══ COMMENT ÇA MARCHE ════════════════════════════════════════════════ */}
      {sec.how && (
        <section id="how" className="bg-white py-20">
          <div className="mx-auto max-w-7xl px-4">
            <FadeIn className="mb-12 text-center">
              <h2 className="text-3xl font-extrabold tracking-tight text-[#0f1f3d] md:text-4xl">
                {t.how.title} <span style={{ color: encreAccent }}>{t.how.titleAccent}</span>
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-gray-500">{t.how.subtitle}</p>
            </FadeIn>
            <StaggerContainer className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {t.how.steps.map((step, i) => {
                const Icon = [Users, Search, Play, Award][i] as React.ElementType;
                const num  = ["01","02","03","04"][i];
                return (
                  <StaggerItem key={step.title}>
                    <div className="relative flex flex-col items-center rounded-2xl border border-gray-100 bg-gray-50 p-6 text-center shadow-sm transition-all hover:-translate-y-1 hover:shadow-md">
                      <span className="mb-3 text-4xl font-black text-[#0f1f3d]/10">{num}</span>
                      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#0f1f3d] text-white shadow-md">
                        <Icon className="h-5 w-5" />
                      </div>
                      <h3 className="mb-2 font-bold text-[#0f1f3d]">{step.title}</h3>
                      <p className="text-sm leading-relaxed text-gray-500">{step.desc}</p>
                    </div>
                  </StaggerItem>
                );
              })}
            </StaggerContainer>
          </div>
        </section>
      )}

      {/* ══ TÉMOIGNAGES ══════════════════════════════════════════════════════ */}
      {sec.testimonials && (
        <section id="testimonials" className="overflow-hidden py-20 text-white" style={{ background: heroBg }}>
          <div className="mx-auto max-w-7xl px-4">
            <FadeIn className="mb-14 text-center">
              <Badge className="mb-4 rounded-full border-white/20 bg-white/15 px-4 py-1.5 text-sm font-semibold" style={{ color: encreAccent }}>
                {t.testimonials.badge}
              </Badge>
              <h2 className="text-3xl font-extrabold tracking-tight md:text-4xl">
                {t.testimonials.title} <span style={{ color: encreAccent }}>{t.testimonials.titleAccent}</span>
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-blue-200/70">{t.testimonials.subtitle}</p>
            </FadeIn>

            <div className="grid gap-6 md:grid-cols-3">
              {t.testimonials.items.map((item, i) => (
                <motion.div key={item.name}
                  initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }} transition={{ delay: i * 0.12, duration: 0.5 }}
                  className="flex h-full flex-col rounded-2xl border border-white/10 bg-white/5 p-6 backdrop-blur-sm transition-all duration-300 hover:-translate-y-1 hover:bg-white/10 hover:shadow-xl hover:shadow-black/30"
                >
                  <div className="mb-5 flex items-center gap-3">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-lg font-extrabold text-white shadow-lg"
                      style={{ background: item.gradient }}>
                      {item.initials}
                    </div>
                    <div>
                      <p className="font-bold">{item.name}</p>
                      <p className="text-xs text-blue-300/70">{item.role}</p>
                      <div className="mt-1 flex gap-0.5">
                        {[1,2,3,4,5].map(s => <div key={s} className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: accent, color: encreSurAccent }} />)}
                      </div>
                    </div>
                  </div>
                  <p className="flex-1 text-sm leading-relaxed text-blue-100/85 before:content-['“'] after:content-['”']">
                    {item.text}
                  </p>
                  <div className="mt-5 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold" style={{ borderColor: `${accent}50`, backgroundColor: `${accent}18`, color: accent }}>
                    <CheckCircle2 className="h-3.5 w-3.5" /> {item.achievement}
                  </div>
                </motion.div>
              ))}
            </div>

            <div className="mt-14 flex flex-wrap items-center justify-center gap-4">
              <p className="mb-2 w-full text-center text-xs text-blue-300/50">{t.testimonials.community}</p>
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
                <motion.div key={initials}
                  initial={{ opacity: 0, scale: 0.7 }} whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true }} transition={{ delay: i * 0.06, type: "spring", stiffness: 200 }}
                  className={`flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br ${color} text-sm font-bold text-white shadow-lg ring-2 ring-white/10`}
                >{initials}</motion.div>
              ))}
              <div className="flex h-12 items-center rounded-full border border-white/20 bg-white/10 px-4 text-sm font-semibold text-white">
                {t.testimonials.communityCount}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ══ PROFILS ══════════════════════════════════════════════════════════ */}
      {sec.profiles && (
        <section className="bg-gray-50 py-20">
          <div className="mx-auto max-w-7xl px-4">
            <FadeIn className="mb-10 text-center">
              <h2 className="text-3xl font-extrabold tracking-tight text-[#0f1f3d] md:text-4xl">
                {t.profiles.title} <span style={{ color: encreAccent }}>{t.profiles.titleAccent}</span>
              </h2>
            </FadeIn>
            <div className="grid gap-6 md:grid-cols-2">
              <FadeIn>
                <div className="flex h-full flex-col rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
                  <div className="mb-5 flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-violet-500 text-white shadow">
                      <GraduationCap className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="font-bold text-[#0f1f3d]">{t.profiles.trainer.title}</p>
                      <p className="text-xs text-gray-400">{t.profiles.trainer.subtitle}</p>
                    </div>
                  </div>
                  <ul className="flex-1 space-y-3 text-sm text-gray-600">
                    {t.profiles.trainer.features.map(item => (
                      <li key={item} className="flex items-start gap-2.5">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />{item}
                      </li>
                    ))}
                  </ul>
                  <Button asChild className={cn(primaryBtn("mt-7 w-full"), "bg-[#0f1f3d]")} style={{}}>
                    <Link href="/register">{t.profiles.trainer.cta} <ArrowRight className="h-4 w-4" /></Link>
                  </Button>
                </div>
              </FadeIn>
              <FadeIn delay={0.1}>
                <div className="flex h-full flex-col rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
                  <div className="mb-5 flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl text-white shadow" style={{ background: `linear-gradient(135deg, ${accent}, #f59e0b)` }}>
                      <BookOpen className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="font-bold text-[#0f1f3d]">{t.profiles.student.title}</p>
                      <p className="text-xs text-gray-400">{t.profiles.student.subtitle}</p>
                    </div>
                  </div>
                  <ul className="flex-1 space-y-3 text-sm text-gray-600">
                    {t.profiles.student.features.map(item => (
                      <li key={item} className="flex items-start gap-2.5">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" style={{ color: encreAccent }} />{item}
                      </li>
                    ))}
                  </ul>
                  <Button asChild variant="outline" className={cn(br, "mt-7 w-full border-[#0f1f3d] text-[#0f1f3d] hover:bg-[#0f1f3d] hover:text-white")}>
                    <Link href="/register"><Users className="h-4 w-4" /> {t.profiles.student.cta}</Link>
                  </Button>
                </div>
              </FadeIn>
            </div>
          </div>
        </section>
      )}

      {/* ══ APPEL À L'ACTION ═════════════════════════════════════════════════ */}
      {sec.cta && (
        <section className="bg-white py-20">
          <div className="mx-auto max-w-4xl px-4 text-center">
            <FadeIn>
              <div className="rounded-3xl px-8 py-14 shadow-2xl text-white" style={{ background: heroBg }}>
                <Badge className="mb-5 rounded-full border-white/20 bg-white/15 px-4 py-1.5 text-sm font-semibold" style={{ color: encreAccent }}>
                  {t.cta.badge}
                </Badge>
                <h2 className="text-3xl font-extrabold tracking-tight md:text-4xl">
                  {t.cta.title}<br />{t.cta.titleLine2}
                </h2>
                <p className="mx-auto mt-4 max-w-md text-blue-200/80">{t.cta.desc}</p>
                <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
                  <Button asChild size="lg" className={primaryBtn("px-8")} style={{ backgroundColor: accent, color: encreSurAccent }}>
                    <Link href="/register">{t.cta.main} <ArrowRight className="h-4 w-4" /></Link>
                  </Button>
                  <Button asChild size="lg" variant="outline" className={cn(br, "border-white/30 bg-white/10 px-8 text-white backdrop-blur hover:bg-white/20")}>
                    <Link href="/login">{t.cta.login}</Link>
                  </Button>
                </div>
              </div>
            </FadeIn>
          </div>
        </section>
      )}

      {/* ══ BLOCS PERSONNALISÉS (éditables depuis admin > Pages) ════════════ */}
      {homeBlocks.length > 0 && (
        <section className="bg-white py-16">
          <div className="mx-auto max-w-4xl px-4">
            <BlockRenderer blocks={homeBlocks} />
          </div>
        </section>
      )}

      {/* ══ PIED DE PAGE ═════════════════════════════════════════════════════ */}
      <footer className="border-t bg-[#0a1628] py-10 text-center text-sm text-blue-300/60">
        <div className="mx-auto flex max-w-7xl flex-col items-center gap-4 px-4 md:flex-row md:justify-between">
          <div className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="AI Darasa" className="h-9 w-auto object-contain" />
            <span className="font-bold text-white">AI Darasa</span>
            <span className="text-blue-300/40">·</span>
            <span>{t.footer.tagline}</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-5 text-xs">
            <a href="#courses"     className="hover:text-white transition-colors">{t.footer.courses}</a>
            <Link href="/contact"  className="hover:text-white transition-colors">{t.footer.contact}</Link>
            <Link href="/login"    className="hover:text-white transition-colors">{t.footer.login}</Link>
            <Link href="/register" className="hover:text-white transition-colors">{t.footer.register}</Link>
          </div>
          <span className="text-xs">© {new Date().getFullYear()} AI Darasa. {t.footer.rights}</span>
        </div>
      </footer>

    </div>
  );
}
