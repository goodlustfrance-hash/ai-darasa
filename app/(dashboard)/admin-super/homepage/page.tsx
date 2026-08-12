"use client";

import * as React from "react";
import { motion } from "framer-motion";
import {
  Check, GripVertical, Layout, Palette, Plus, RefreshCw, Save, Eye, EyeOff,
  Layers, BookOpen, Wand2, HelpCircle, MessageSquare, Trash2, Users, Megaphone,
  Sparkles, Upload, Image as ImageIcon, Type, LayoutGrid, Search, MousePointerClick,
  Tag, AlignLeft, Heading,
} from "lucide-react";
import { PageTransition } from "@/components/animations";
import { Badge }     from "@/components/ui/badge";
import { Button }    from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Switch }    from "@/components/ui/switch";
import {
  DEFAULT_SETTINGS, ACCENT_PRESETS, HERO_GRADIENTS, HERO_FONTS, heroSkin,
  fetchHomepageSettings, publishHomepageSettings, resetHomepageSettings,
  type HomepageSettings, type ButtonShape, type HeroGradient,
  type HeroBlocks, type HeroFontKey, type HeroTone,
} from "@/lib/homepage-settings";
import { uploadFile } from "@/lib/media-upload";
import {
  DEFAULT_FEATURED, GRADIENT_OPTIONS,
  loadFeaturedCourses, saveFeaturedCourses, resetFeaturedCourses,
  type FeaturedCourse,
} from "@/lib/featured-courses";
import { Input } from "@/components/ui/input";
import { fondSansCouleur } from "@/lib/types";
import { cn } from "@/lib/utils";
// ── Icônes des sections ───────────────────────────────────────────────────────
const SECTION_ICONS: Record<keyof HomepageSettings["sections"], React.ElementType> = {
  features:     Sparkles,
  courses:      BookOpen,
  builder:      Wand2,
  how:          HelpCircle,
  testimonials: MessageSquare,
  profiles:     Users,
  cta:          Megaphone,
};
const SECTION_LABELS: Record<keyof HomepageSettings["sections"], string> = {
  features:     "Fonctionnalités clés",
  courses:      "Formations populaires",
  builder:      "AI Builder showcase",
  how:          "Comment ça marche",
  testimonials: "Témoignages",
  profiles:     "Profils (Formateur / Étudiant)",
  cta:          "Appel à l'action final",
};

// ── Blocs du héros ────────────────────────────────────────────────────────────
const HERO_BLOCK_ICONS: Record<keyof HeroBlocks, React.ElementType> = {
  badge:        Tag,
  title:        Heading,
  description:  AlignLeft,
  search:       Search,
  buttons:      MousePointerClick,
  illustration: Sparkles,
};
const HERO_BLOCK_LABELS: Record<keyof HeroBlocks, string> = {
  badge:        "Pastille au-dessus du titre",
  title:        "Titre principal",
  description:  "Phrase de présentation",
  search:       "Barre de recherche",
  buttons:      "Boutons d'appel à l'action",
  illustration: "Cartes animées (à droite)",
};

// ── Mini aperçu bouton ────────────────────────────────────────────────────────
function BtnPreview({ shape, accent, label }: { shape: ButtonShape; accent: string; label: string }) {
  const r = shape === "pill" ? "9999px" : shape === "square" ? "4px" : "8px";
  return (
    <div
      className="flex items-center justify-center px-5 py-2.5 text-sm font-semibold text-white shadow transition-transform hover:scale-105"
      style={{ backgroundColor: accent, borderRadius: r }}
    >
      {label}
    </div>
  );
}

// ── Page principale ───────────────────────────────────────────────────────────
export default function HomepageCustomizePage() {
  const [settings, setSettings]       = React.useState<HomepageSettings>(DEFAULT_SETTINGS);
  const [saved, setSaved]             = React.useState(false);
  const [customColor, setCustomColor] = React.useState("");
  const [featured, setFeatured]       = React.useState<FeaturedCourse[]>(DEFAULT_FEATURED);
  const [featSaved, setFeatSaved]     = React.useState(false);

  const [heroBusy, setHeroBusy] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const heroRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    // Les réglages publiés font foi : c'est eux que voient les visiteurs.
    fetchHomepageSettings().then((s) => {
      setSettings(s);
      setCustomColor(s.accentColor);
    });
    setFeatured(loadFeaturedCourses());
  }, []);

  function update<K extends keyof HomepageSettings>(key: K, val: HomepageSettings[K]) {
    setSettings(prev => ({ ...prev, [key]: val }));
  }
  function updateSection(key: keyof HomepageSettings["sections"], val: boolean) {
    setSettings(prev => ({ ...prev, sections: { ...prev.sections, [key]: val } }));
  }
  function updateHeroBlock(key: keyof HeroBlocks, val: boolean) {
    setSettings(prev => ({
      ...prev,
      heroBlocks: { ...DEFAULT_SETTINGS.heroBlocks!, ...prev.heroBlocks, [key]: val },
    }));
  }

  async function handleSave() {
    setSaveError(null);
    try {
      // Publication en base : sans cela l'habillage ne changeait que pour
      // le navigateur qui l'avait enregistré.
      await publishHomepageSettings(settings);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Publication impossible.");
    }
  }
  function handleReset() {
    resetHomepageSettings();
    setSettings(DEFAULT_SETTINGS);
    setCustomColor(DEFAULT_SETTINGS.accentColor);
  }

  function updateFeat(id: string, patch: Partial<FeaturedCourse>) {
    setFeatured(prev => prev.map(f => f.id === id ? { ...f, ...patch } : f));
  }
  function deleteFeat(id: string) {
    setFeatured(prev => prev.filter(f => f.id !== id));
  }
  function addFeat() {
    const id = `f-${Date.now()}`;
    setFeatured(prev => [...prev, { id, title: "Nouvelle formation", description: "", category: "Autre", modules: 1, lessons: 1, cover_gradient: "from-blue-500 to-cyan-400", cover_image: "", price: 0, currency: "€" }]);
  }
  function handleSaveFeatured() {
    saveFeaturedCourses(featured);
    setFeatSaved(true);
    setTimeout(() => setFeatSaved(false), 2000);
  }
  function handleResetFeatured() {
    resetFeaturedCourses();
    setFeatured(DEFAULT_FEATURED);
  }

  const accent = settings.accentColor;
  const skin   = heroSkin(settings);

  return (
    <PageTransition>
      <div className="mx-auto max-w-4xl space-y-8 px-4 py-8">

        {/* ── En-tête ── */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0f1f3d] text-white shadow">
                <Layout className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-2xl font-extrabold text-[#0f1f3d]">Page d&apos;accueil</h1>
                <p className="text-sm text-gray-500">Personnalisation visuelle en temps réel</p>
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={handleReset} className="gap-1.5">
              <RefreshCw className="h-3.5 w-3.5" /> Réinitialiser
            </Button>
            <Button size="sm" onClick={handleSave} className="gap-1.5 bg-[#0f1f3d] text-white hover:bg-[#1a3060]">
              {saved ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
              {saved ? "Enregistré !" : "Enregistrer"}
            </Button>
          </div>
        </div>

        {/* ── Section 1 : Couleur accent ── */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Palette className="h-5 w-5 text-[#0f1f3d]" />
              <CardTitle>Couleur accent</CardTitle>
            </div>
            <CardDescription>Utilisée sur les boutons, liens et éléments interactifs.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Aperçu */}
            <div className="flex flex-wrap gap-3">
              <div
                className="flex h-10 items-center rounded-full px-5 text-sm font-semibold text-white shadow-sm"
                style={{ backgroundColor: accent }}
              >
                S&apos;inscrire gratuitement
              </div>
              <div
                className="flex h-10 items-center rounded-md px-5 text-sm font-semibold text-white shadow-sm"
                style={{ backgroundColor: accent }}
              >
                Créer un cours
              </div>
              <div
                className="flex h-10 items-center gap-1.5 text-sm font-semibold"
                style={{ color: accent }}
              >
                ✦ Powered by AI
              </div>
            </div>

            {/* Pastilles preset */}
            <div className="flex flex-wrap gap-2.5">
              {ACCENT_PRESETS.map(color => (
                <button
                  key={color}
                  type="button"
                  title={color}
                  onClick={() => { update("accentColor", color); setCustomColor(color); }}
                  className={cn(
                    "h-8 w-8 rounded-full border-2 shadow-sm transition-transform hover:scale-110",
                    settings.accentColor === color ? "border-[#0f1f3d] scale-110" : "border-transparent"
                  )}
                  style={{ backgroundColor: color }}
                />
              ))}
              {/* Couleur personnalisée */}
              <label className="relative flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-dashed border-gray-300 hover:border-gray-400">
                <span className="text-[10px] font-bold text-gray-400">+</span>
                <input
                  type="color"
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  value={customColor}
                  onChange={e => { setCustomColor(e.target.value); update("accentColor", e.target.value); }}
                />
              </label>
            </div>

            {/* Valeur hex */}
            <div className="flex items-center gap-2">
              <div className="h-5 w-5 rounded-full border shadow-sm" style={{ backgroundColor: accent }} />
              <code className="text-sm font-mono text-gray-600">{accent}</code>
            </div>
          </CardContent>
        </Card>

        {/* ── Section 2 : Dégradé héros ── */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Layers className="h-5 w-5 text-[#0f1f3d]" />
              <CardTitle>Dégradé de la section héros</CardTitle>
            </div>
            <CardDescription>Fond de la bannière principale en haut de la page.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {(Object.entries(HERO_GRADIENTS) as [HeroGradient, { bg: string; label: string }][]).map(
                ([key, { bg, label }]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => update("heroGradient", key)}
                    className={cn(
                      "group relative overflow-hidden rounded-xl border-2 transition-all",
                      settings.heroGradient === key
                        ? "border-[#0f1f3d] shadow-md"
                        : "border-transparent hover:border-gray-300"
                    )}
                  >
                    <div className="h-16 w-full" style={{ background: bg }} />
                    <div className="bg-white px-2 py-1.5 text-center">
                      <p className="text-[11px] font-semibold text-gray-700">{label}</p>
                    </div>
                    {settings.heroGradient === key && (
                      <div className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-white shadow">
                        <Check className="h-3 w-3 text-[#0f1f3d]" />
                      </div>
                    )}
                  </button>
                )
              )}
            </div>
          </CardContent>
        </Card>

        {/* ── Image de fond du héros ── */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <ImageIcon className="h-5 w-5 text-[#0f1f3d]" />
              <CardTitle>Image de fond du héros</CardTitle>
            </div>
            <CardDescription>
              Une photo derrière le titre et les boutons. Le dégradé ci-dessus reste
              visible en dessous et sert de repli.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" disabled={heroBusy} onClick={() => heroRef.current?.click()}>
                <Upload className={cn("h-4 w-4", heroBusy && "animate-pulse")} />
                {heroBusy ? "Envoi…" : "Importer une image"}
              </Button>
              <input
                ref={heroRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  setHeroBusy(true);
                  try {
                    const importe = await uploadFile(file);
                    update("heroImage", importe.url);
                  } catch (err) {
                    alert(err instanceof Error ? err.message : "Import impossible.");
                  } finally {
                    setHeroBusy(false);
                  }
                }}
              />
              <span className="text-xs text-gray-400">ou</span>
              <Input
                value={settings.heroImage ?? ""}
                onChange={(e) => update("heroImage", e.target.value)}
                placeholder="Coller une URL d'image"
                className="h-9 max-w-sm flex-1"
              />
              {settings.heroImage && (
                <Button variant="ghost" size="sm" onClick={() => update("heroImage", "")}>
                  Retirer
                </Button>
              )}
            </div>

            {settings.heroImage && (
              <>
                {/* Assombrir ne suffisait pas : sur une photo déjà sombre,
                    c'est d'un voile CLAIR qu'on a besoin. */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-gray-600">Teinte du voile</p>
                    <div className="flex gap-2">
                      {([
                        { key: "dark"  as HeroTone, label: "Assombrir", bg: "linear-gradient(90deg,#0f1f3d,#050a18)" },
                        { key: "light" as HeroTone, label: "Éclaircir", bg: "linear-gradient(90deg,#f8fafc,#e2e8f0)" },
                      ]).map((o) => (
                        <button
                          key={o.key}
                          type="button"
                          onClick={() => update("heroTone", o.key)}
                          className={cn(
                            "flex-1 overflow-hidden rounded-lg border-2 transition-all",
                            (settings.heroTone ?? "dark") === o.key
                              ? "border-[#0f1f3d] shadow-sm"
                              : "border-gray-200 hover:border-gray-300"
                          )}
                        >
                          <div className="h-8 w-full" style={{ background: o.bg }} />
                          <p className="bg-white py-1 text-[11px] font-semibold text-gray-700">{o.label}</p>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-gray-600">
                      Intensité du voile — {settings.heroOverlay ?? 55} %
                    </p>
                    <input
                      type="range"
                      min={0}
                      max={90}
                      step={5}
                      value={settings.heroOverlay ?? 55}
                      onChange={(e) => update("heroOverlay", Number(e.target.value))}
                      className="w-full"
                    />
                    <p className="text-[11px] text-gray-400">
                      À 0 %, la photo est nue. Plus le voile est fort, plus le texte
                      ressort — pensez à accorder sa teinte à celle du texte.
                    </p>
                  </div>
                </div>

                {/* Cadrage : une photo cadrée pour le grand écran perd son
                    sujet dans la colonne étroite du mobile. */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-gray-600">
                      Position horizontale — {settings.heroPosX ?? 50} %
                    </p>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={settings.heroPosX ?? 50}
                      onChange={(e) => update("heroPosX", Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-gray-600">
                      Position verticale — {settings.heroPosY ?? 50} %
                    </p>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={settings.heroPosY ?? 50}
                      onChange={(e) => update("heroPosY", Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                </div>

                {/* Les aperçus utilisent le MÊME calcul que la page publique :
                    sinon ils finissent par mentir. */}
                <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
                  <div>
                    <p className="mb-1 text-[11px] font-medium text-gray-500">Ordinateur</p>
                    <div
                      className="relative flex h-40 items-center overflow-hidden rounded-xl bg-cover px-6"
                      style={{
                        backgroundImage: `url(${JSON.stringify(settings.heroImage)})`,
                        backgroundPosition: `${settings.heroPosX ?? 50}% ${settings.heroPosY ?? 50}%`,
                      }}
                    >
                      <div className="absolute inset-0" style={{ background: skin.voile(false) }} />
                      <p
                        className={cn(
                          "relative text-2xl font-extrabold drop-shadow",
                          skin.texteClair ? "text-white" : "text-gray-900"
                        )}
                        style={{ fontFamily: skin.police }}
                      >
                        Aperçu du titre
                      </p>
                    </div>
                  </div>

                  <div>
                    <p className="mb-1 text-[11px] font-medium text-gray-500">Mobile</p>
                    <div
                      className="relative flex h-40 items-end overflow-hidden rounded-xl bg-cover px-3 pb-3"
                      style={{
                        backgroundImage: `url(${JSON.stringify(settings.heroImage)})`,
                        backgroundPosition: `${settings.heroPosX ?? 50}% ${settings.heroPosY ?? 50}%`,
                      }}
                    >
                      <div className="absolute inset-0" style={{ background: skin.voile(true) }} />
                      <p
                        className={cn(
                          "relative text-sm font-extrabold drop-shadow",
                          skin.texteClair ? "text-white" : "text-gray-900"
                        )}
                        style={{ fontFamily: skin.police }}
                      >
                        Aperçu du titre
                      </p>
                    </div>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* ── Typographie du héros ── */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Type className="h-5 w-5 text-[#0f1f3d]" />
              <CardTitle>Texte du héros</CardTitle>
            </div>
            <CardDescription>
              Police et taille du titre, et couleur du texte — à accorder avec la
              teinte du voile choisie plus haut.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <p className="text-xs font-medium text-gray-600">Police du titre</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {(Object.entries(HERO_FONTS) as [HeroFontKey, { label: string; stack: string }][]).map(
                  ([key, { label, stack }]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => update("heroFont", key)}
                      className={cn(
                        "rounded-xl border-2 px-2 py-3 transition-all",
                        (settings.heroFont ?? "system") === key
                          ? "border-[#0f1f3d] bg-[#0f1f3d]/5 shadow-sm"
                          : "border-gray-200 hover:border-gray-300"
                      )}
                    >
                      <span className="block text-xl font-extrabold text-[#0f1f3d]" style={{ fontFamily: stack }}>
                        Aa
                      </span>
                      <span className="mt-1 block text-[11px] font-semibold text-gray-600">{label}</span>
                    </button>
                  )
                )}
              </div>
              <p className="text-[11px] text-gray-400">
                Polices déjà présentes sur les appareils : rien n&apos;est téléchargé,
                l&apos;affichage est immédiat.
              </p>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-gray-600">
                Taille du titre — {settings.heroTitleScale ?? 100} %
              </p>
              <input
                type="range"
                min={60}
                max={140}
                step={5}
                value={settings.heroTitleScale ?? 100}
                onChange={(e) => update("heroTitleScale", Number(e.target.value))}
                className="w-full max-w-sm"
              />
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-gray-600">Couleur du texte</p>
              <div className="flex max-w-sm gap-2">
                {([
                  { key: "light" as HeroTone, label: "Texte clair" },
                  { key: "dark"  as HeroTone, label: "Texte sombre" },
                ]).map((o) => (
                  <button
                    key={o.key}
                    type="button"
                    onClick={() => update("heroTextTone", o.key)}
                    className={cn(
                      "flex-1 rounded-lg border-2 py-2 text-[11px] font-semibold transition-all",
                      (settings.heroTextTone ?? "light") === o.key
                        ? "border-[#0f1f3d] bg-[#0f1f3d]/5"
                        : "border-gray-200 hover:border-gray-300"
                    )}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Aperçu sur le fond réel : dégradé, ou photo si elle est posée */}
            <div
              className="relative overflow-hidden rounded-xl bg-cover p-6"
              style={{
                background: settings.heroImage ? undefined : HERO_GRADIENTS[settings.heroGradient].bg,
                backgroundImage: settings.heroImage ? `url(${JSON.stringify(settings.heroImage)})` : undefined,
                backgroundPosition: `${settings.heroPosX ?? 50}% ${settings.heroPosY ?? 50}%`,
              }}
            >
              {settings.heroImage && (
                <div className="absolute inset-0" style={{ background: skin.voile(false) }} />
              )}
              <div className={cn("relative", skin.texteClair ? "text-white" : "text-gray-900")}>
                <p
                  className="font-extrabold leading-tight"
                  style={{
                    fontFamily: skin.police,
                    fontSize: `calc(1.75rem * ${skin.echelle})`,
                  }}
                >
                  Apprendre autrement,
                  <br />
                  <span style={{ color: accent }}>avec l&apos;IA</span>
                </p>
                <p className={cn("mt-2 text-sm", skin.texteClair ? "text-blue-200/80" : "text-gray-700")}>
                  La phrase de présentation ressemblera à ceci.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* ── Blocs du héros ── */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <LayoutGrid className="h-5 w-5 text-[#0f1f3d]" />
              <CardTitle>Blocs du héros</CardTitle>
            </div>
            <CardDescription>
              Retirez ou remettez chaque élément de la bannière, un par un.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="divide-y divide-gray-100">
              {(Object.keys(HERO_BLOCK_LABELS) as (keyof HeroBlocks)[]).map((key) => {
                const Icon = HERO_BLOCK_ICONS[key];
                const visible = skin.blocs[key];
                return (
                  <div key={key} className="flex items-center justify-between py-3.5">
                    <div className="flex items-center gap-3">
                      <span className={cn(
                        "flex h-8 w-8 items-center justify-center rounded-lg transition-colors",
                        visible ? "bg-[#0f1f3d] text-white" : "bg-gray-100 text-gray-400"
                      )}>
                        <Icon className="h-4 w-4" />
                      </span>
                      <div>
                        <p className={cn("text-sm font-semibold", !visible && "text-gray-400")}>
                          {HERO_BLOCK_LABELS[key]}
                        </p>
                        <p className="text-[11px] text-gray-400">
                          {key === "illustration"
                            ? settings.heroImage
                              ? "Se superposent à la photo de fond · masquées sur mobile"
                              : "Visibles à partir des écrans larges"
                            : visible
                              ? "Affiché"
                              : "Retiré"}
                        </p>
                      </div>
                    </div>
                    <Switch checked={visible} onCheckedChange={(v) => updateHeroBlock(key, v)} />
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* ── Section 3 : Forme des boutons ── */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-[#0f1f3d]" />
              <CardTitle>Forme des boutons</CardTitle>
            </div>
            <CardDescription>S&apos;applique à tous les boutons principaux de la page.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-3 gap-3">
              {(["pill", "rounded", "square"] as ButtonShape[]).map(shape => {
                const labels: Record<ButtonShape, string> = {
                  pill:    "Pilule",
                  rounded: "Arrondi",
                  square:  "Carré",
                };
                return (
                  <button
                    key={shape}
                    type="button"
                    onClick={() => update("buttonShape", shape)}
                    className={cn(
                      "flex flex-col items-center gap-3 rounded-xl border-2 p-4 transition-all",
                      settings.buttonShape === shape
                        ? "border-[#0f1f3d] bg-[#0f1f3d]/5 shadow-sm"
                        : "border-gray-200 hover:border-gray-300"
                    )}
                  >
                    <BtnPreview shape={shape} accent={accent} label="Exemple" />
                    <span className="text-xs font-semibold text-gray-600">{labels[shape]}</span>
                    {settings.buttonShape === shape && (
                      <Badge className="text-[10px] bg-[#0f1f3d] text-white">Actif</Badge>
                    )}
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* ── Section 4 : Visibilité des sections ── */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Eye className="h-5 w-5 text-[#0f1f3d]" />
              <CardTitle>Visibilité des sections</CardTitle>
            </div>
            <CardDescription>Masquez ou affichez chaque bloc de la page d&apos;accueil.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="divide-y divide-gray-100">
              {(Object.keys(SECTION_LABELS) as (keyof HomepageSettings["sections"])[]).map(key => {
                const Icon    = SECTION_ICONS[key];
                const label   = SECTION_LABELS[key];
                const visible = settings.sections[key];
                return (
                  <motion.div
                    key={key}
                    layout
                    className="flex items-center justify-between py-3.5"
                  >
                    <div className="flex items-center gap-3">
                      <span className={cn(
                        "flex h-8 w-8 items-center justify-center rounded-lg transition-colors",
                        visible ? "bg-[#0f1f3d] text-white" : "bg-gray-100 text-gray-400"
                      )}>
                        <Icon className="h-4 w-4" />
                      </span>
                      <div>
                        <p className={cn("text-sm font-semibold", !visible && "text-gray-400")}>
                          {label}
                        </p>
                        <p className="text-[11px] text-gray-400">
                          {visible ? "Visible sur la page" : "Masquée"}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {!visible && <EyeOff className="h-4 w-4 text-gray-300" />}
                      <Switch
                        checked={visible}
                        onCheckedChange={val => updateSection(key, val)}
                      />
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* ── Section 5 : Formations populaires en vedette ── */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-[#0f1f3d]" />
                <CardTitle>Formations populaires</CardTitle>
              </div>
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" onClick={handleResetFeatured} className="h-7 text-xs text-gray-400">
                  <RefreshCw className="mr-1 h-3 w-3" /> Défaut
                </Button>
                <Button size="sm" onClick={handleSaveFeatured} className="h-7 gap-1 bg-[#0f1f3d] text-white hover:bg-[#1a3060]">
                  {featSaved ? <Check className="h-3 w-3" /> : <Save className="h-3 w-3" />}
                  {featSaved ? "Enregistré !" : "Enregistrer"}
                </Button>
              </div>
            </div>
            <CardDescription>Ces formations apparaissent sur la page d&apos;accueil quand aucune vraie formation n&apos;est publiée.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {featured.map((f, i) => (
              <div key={f.id} className="rounded-xl border border-gray-200 bg-gray-50 p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <GripVertical className="h-4 w-4 text-gray-300 shrink-0" />
                  <span className="text-xs font-bold text-gray-400">#{i + 1}</span>
                  <div className="flex-1" />
                  <button type="button" onClick={() => deleteFeat(f.id)}
                    className="flex h-6 w-6 items-center justify-center rounded text-gray-400 hover:bg-red-50 hover:text-red-500">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="space-y-2">
                  <Input value={f.title} onChange={e => updateFeat(f.id, { title: e.target.value })}
                    placeholder="Titre de la formation" className="font-semibold" />
                  <Input value={f.description} onChange={e => updateFeat(f.id, { description: e.target.value })}
                    placeholder="Description courte" className="text-sm" />
                  <div className="grid grid-cols-2 gap-2">
                    <Input value={f.category} onChange={e => updateFeat(f.id, { category: e.target.value })}
                      placeholder="Catégorie" className="text-xs" />
                    <div className="grid grid-cols-2 gap-2">
                      <Input type="number" min={0} value={f.modules}
                        onChange={e => updateFeat(f.id, { modules: Number(e.target.value) })}
                        placeholder="Modules" className="text-xs" />
                      <Input type="number" min={0} value={f.lessons}
                        onChange={e => updateFeat(f.id, { lessons: Number(e.target.value) })}
                        placeholder="Leçons" className="text-xs" />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <p className="text-[11px] text-gray-500">Dégradé de couverture</p>
                    <div className="flex flex-wrap gap-1.5">
                      {GRADIENT_OPTIONS.map(g => (
                        <button key={g.value} type="button" title={g.label}
                          onClick={() => updateFeat(f.id, { cover_gradient: g.value })}
                          className={cn(
                            "h-7 w-14 rounded border-2 transition-transform hover:scale-105 bg-gradient-to-br",
                            g.value,
                            // Blanc et transparent n'ont pas de couleur : sans
                            // trait, leur pastille serait introuvable.
                            fondSansCouleur(g.value) === "blanc" && "outline outline-1 outline-gray-300",
                            fondSansCouleur(g.value) === "transparent" && "outline outline-1 outline-dashed outline-gray-400",
                            f.cover_gradient === g.value ? "border-[#0f1f3d] scale-105" : "border-transparent"
                          )} />
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <p className="text-[11px] text-gray-500">Image de couverture (URL ou fichier)</p>
                    <div className="flex gap-2">
                      <Input value={f.cover_image?.startsWith("data:") ? "" : (f.cover_image ?? "")}
                        onChange={e => updateFeat(f.id, { cover_image: e.target.value })}
                        placeholder="https://… (laissez vide pour le dégradé)" className="text-xs flex-1" />
                      <label className="flex cursor-pointer items-center gap-1 rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs text-gray-600 hover:bg-gray-50 transition-colors shrink-0">
                        <Upload className="h-3 w-3" />
                        Fichier
                        <input type="file" accept="image/*" className="sr-only"
                          onChange={e => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const reader = new FileReader();
                            reader.onload = ev => updateFeat(f.id, { cover_image: ev.target?.result as string });
                            reader.readAsDataURL(file);
                          }} />
                      </label>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <p className="text-[11px] text-gray-500">Prix (0 = Gratuit)</p>
                      <Input type="number" min={0} value={f.price ?? 0}
                        onChange={e => updateFeat(f.id, { price: Number(e.target.value) })}
                        placeholder="0" className="text-xs" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-[11px] text-gray-500">Devise</p>
                      <select
                        value={f.currency ?? "€"}
                        onChange={e => updateFeat(f.id, { currency: e.target.value })}
                        className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                      >
                        {["€", "$", "£", "FCFA", "MAD", "XOF", "XAF", "TND", "DZD"].map(c => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  {/* mini aperçu */}
                  <div className={cn("relative h-14 rounded-lg bg-gradient-to-br flex items-end p-2 overflow-hidden", f.cover_gradient)}>
                    {f.cover_image && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={f.cover_image} alt="" className="absolute inset-0 h-full w-full object-cover" />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
                    <span className="relative text-xs font-bold text-white drop-shadow line-clamp-1">{f.title || "Titre"}</span>
                    {(f.price ?? 0) > 0 && (
                      <span className="relative ml-auto text-xs font-extrabold text-white drop-shadow shrink-0">{f.price} {f.currency ?? "€"}</span>
                    )}
                  </div>
                </div>
              </div>
            ))}
            <Button variant="outline" size="sm" className="w-full gap-1.5" onClick={addFeat}>
              <Plus className="h-3.5 w-3.5" /> Ajouter une formation
            </Button>
          </CardContent>
        </Card>

        {/* ── Boutons bas de page ── */}
        {saveError && (
          <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-600">
            {saveError}
          </p>
        )}

        <div className="flex justify-end gap-3 pb-4">
          <Button variant="outline" onClick={handleReset} className="gap-1.5">
            <RefreshCw className="h-4 w-4" /> Réinitialiser les valeurs par défaut
          </Button>
          <Button onClick={handleSave} className="gap-1.5 bg-[#0f1f3d] px-6 text-white hover:bg-[#1a3060]">
            {saved ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}
            {saved ? "Enregistré !" : "Enregistrer les modifications"}
          </Button>
        </div>

      </div>
    </PageTransition>
  );
}
