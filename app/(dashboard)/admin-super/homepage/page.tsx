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
  DEFAULT_SETTINGS, ACCENT_PRESETS, AVIS_EXEMPLES,
  fetchHomepageSettings, publishHomepageSettings, resetHomepageSettings,
  type Avis, type HomepageSettings,
} from "@/lib/homepage-settings";
import { ESTOMPES, FILTRES, ImageCharte } from "@/components/landing/image-charte";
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
/** Titres des trois panneaux de la vitrine, dans l'ordre de la page. */
const VITRINE_PANNEAUX = [
  "1 — Vos documents deviennent un programme",
  "2 — Chaque leçon prend la parole",
  "3 — Vos apprenants repartent avec une preuve",
];

const SECTION_LABELS: Record<keyof HomepageSettings["sections"], string> = {
  features:     "Fonctionnalités clés",
  courses:      "Formations populaires",
  builder:      "AI Builder showcase",
  how:          "Vitrine « Trois étapes »",
  testimonials: "Témoignages",
  profiles:     "Profils (Formateur / Étudiant)",
  cta:          "Appel à l'action final",
};

// ── Blocs du héros ────────────────────────────────────────────────────────────
// ── Page principale ───────────────────────────────────────────────────────────
export default function HomepageCustomizePage() {
  const [settings, setSettings]       = React.useState<HomepageSettings>(DEFAULT_SETTINGS);
  const [saved, setSaved]             = React.useState(false);
  const [customColor, setCustomColor] = React.useState("");
  const [featured, setFeatured]       = React.useState<FeaturedCourse[]>(DEFAULT_FEATURED);
  const [featSaved, setFeatSaved]     = React.useState(false);

  const [saveError, setSaveError] = React.useState<string | null>(null);

  // Import des images de la vitrine — l'indice du panneau en cours d'envoi.
  const [vitrineBusy, setVitrineBusy] = React.useState<number | null>(null);
  const [vitrineErreur, setVitrineErreur] = React.useState<string | null>(null);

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

  /**
   * Image d'un panneau de la vitrine.
   *
   * Le tableau est complété jusqu'à l'indice visé plutôt qu'indexé
   * directement : écrire à l'indice 2 d'un tableau vide y laisse deux trous,
   * que JSON.stringify transforme en `null` — et un `null` n'est ni une
   * image ni une absence d'image côté page publique.
   */
  function setVitrineImage(i: number, url: string) {
    setSettings(prev => {
      const images = [...(prev.vitrineImages ?? [])];
      while (images.length <= i) images.push("");
      images[i] = url.trim();
      return { ...prev, vitrineImages: images };
    });
  }

  // ── Avis clients ──────────────────────────────────────────────────────
  function modifierAvis(i: number, patch: Partial<Avis>) {
    setSettings(prev => ({
      ...prev,
      avis: (prev.avis ?? []).map((a, j) => (j === i ? { ...a, ...patch } : a)),
    }));
  }
  function ajouterAvis() {
    setSettings(prev => ({
      ...prev,
      avis: [...(prev.avis ?? []), { nom: "", role: "", texte: "", note: 5 }],
    }));
  }
  function supprimerAvis(i: number) {
    setSettings(prev => ({ ...prev, avis: (prev.avis ?? []).filter((_, j) => j !== i) }));
  }
  function insererExemples() {
    // Copie profonde : sans elle, modifier un avis modifierait la constante
    // partagée, et l'exemple suivant naîtrait déjà corrigé.
    setSettings(prev => ({ ...prev, avis: AVIS_EXEMPLES.map(a => ({ ...a })) }));
  }

  /** Même précaution que pour les URL : on comble les trous avant d'écrire. */
  function setVitrineEntiere(i: number, valeur: boolean) {
    setSettings(prev => {
      const liste = [...(prev.vitrineEntiere ?? [])];
      while (liste.length <= i) liste.push(false);
      liste[i] = valeur;
      return { ...prev, vitrineEntiere: liste };
    });
  }

  async function importerVitrine(i: number, fichier?: File) {
    if (!fichier) return;
    setVitrineErreur(null);
    setVitrineBusy(i);
    try {
      const { url } = await uploadFile(fichier);
      setVitrineImage(i, url);
    } catch (e) {
      setVitrineErreur(e instanceof Error ? e.message : "Import impossible.");
    } finally {
      setVitrineBusy(null);
    }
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
          <div className="flex flex-wrap gap-2">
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


        {/* Les réglages du héros — dégradé, image de fond, police, échelle
            du titre, blocs affichés, forme des boutons — ont été retirés
            d'ici : la page d'accueil ne les lit plus. Son héros est un
            dégradé animé et une scène 3D, qui n'ont pas d'équivalent
            paramétrable. Laisser les curseurs en place aurait été pire que
            de les enlever : on les aurait déplacés sans effet, en croyant
            agir. La couleur d'accent et la visibilité des sections, elles,
            gouvernent toujours la page. */}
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

        {/* ── Section 4 bis : images de la vitrine ── */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <ImageIcon className="h-5 w-5 text-[#0f1f3d]" />
              <CardTitle>Images de la vitrine</CardTitle>
            </div>
            <CardDescription>
              Les trois panneaux « Trois étapes » sont dessinés : ils pèsent zéro octet et ne
              vieillissent pas. Déposez une image pour en remplacer un — utile le jour où vous
              aurez de vraies photos de formation à montrer.
              <span className="mt-2 block text-[11px] text-gray-400">
                Vous pouvez aussi livrer les photos avec le code : posez-les dans{" "}
                <code className="rounded bg-gray-100 px-1 py-0.5 font-mono">public/vitrine/</code>{" "}
                sous les noms{" "}
                <code className="rounded bg-gray-100 px-1 font-mono">document</code>,{" "}
                <code className="rounded bg-gray-100 px-1 font-mono">voix</code> et{" "}
                <code className="rounded bg-gray-100 px-1 font-mono">certificat</code>{" "}
                (.jpg, .webp, .png ou .jpeg). Elles sont reprises toutes seules, sans réglage.
                Une URL saisie ici reste prioritaire.
              </span>
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {VITRINE_PANNEAUX.map((titre, i) => {
              const url = settings.vitrineImages?.[i] ?? "";
              return (
                // Quatre éléments sur une ligne tenaient sur un écran large et
                // laissaient 60 px au titre sur un téléphone — de quoi écrire
                // une lettre par ligne. Ils passent à la ligne, et le bloc du
                // milieu ne descend plus sous une largeur lisible.
                <div key={titre} className="flex flex-wrap items-center gap-3 rounded-xl border border-gray-100 p-3">
                  <div className="h-16 w-24 shrink-0 overflow-hidden rounded-lg border bg-gray-50">
                    {url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={url} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center text-[10px] text-gray-400">
                        Dessiné
                      </span>
                    )}
                  </div>
                  <div className="min-w-[12rem] flex-1">
                    <p className="text-sm font-semibold text-[#0f1f3d]">{titre}</p>
                    <input
                      type="url"
                      value={url}
                      onChange={(e) => setVitrineImage(i, e.target.value)}
                      placeholder="https://… ou déposez un fichier"
                      className="mt-1 w-full rounded-lg border border-gray-200 px-2 py-1.5 text-xs focus:outline-none"
                    />
                  </div>
                  {/* Cadrage. Une photo se recadre sans dommage ; une
                      infographie perd la moitié de son propos. */}
                  <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-[11px] text-gray-600">
                    <input
                      type="checkbox"
                      checked={settings.vitrineEntiere?.[i] ?? false}
                      onChange={(e) => setVitrineEntiere(i, e.target.checked)}
                      className="h-3.5 w-3.5"
                    />
                    Entière
                  </label>
                  <div className="flex shrink-0 flex-col gap-1.5">
                    <label className="cursor-pointer rounded-lg border border-gray-200 px-2.5 py-1.5 text-[11px] font-medium text-gray-600 hover:bg-gray-50">
                      {vitrineBusy === i ? "Envoi…" : "Importer"}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => importerVitrine(i, e.target.files?.[0])}
                      />
                    </label>
                    {url && (
                      <button
                        type="button"
                        onClick={() => setVitrineImage(i, "")}
                        className="rounded-lg px-2.5 py-1 text-[11px] text-gray-400 hover:text-gray-700"
                      >
                        Retirer
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            {vitrineErreur && <p className="text-xs text-destructive">{vitrineErreur}</p>}

            {/* Filtre d'intégration.
                Une photo de banque d'images posée telle quelle sur le fond
                noir violet-cyan jure : elle arrive avec sa propre lumière.
                Le filtre la ramène dans la charte sans passer par un
                logiciel de retouche. */}
            <div className="space-y-2 rounded-xl border border-gray-100 p-3">
              <label className="text-xs font-medium text-gray-600">
                Intégration à la charte
              </label>
              <div className="flex flex-wrap gap-1.5">
                {FILTRES.map(f => (
                  <button key={f.valeur} type="button" title={f.aide}
                    onClick={() => update("vitrineFiltre", f.valeur)}
                    className={cn("h-7 px-2.5 rounded text-xs transition-colors",
                      (settings.vitrineFiltre ?? "nuit") === f.valeur
                        ? "bg-[#0f1f3d] text-white"
                        : "border border-gray-200 text-gray-600 hover:bg-gray-50"
                    )}>
                    {f.label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-gray-400">
                {FILTRES.find(f => f.valeur === (settings.vitrineFiltre ?? "nuit"))?.aide}
              </p>

              {/* Estompe — le filtre corrige les couleurs, l'estompe
                  s'attaque au contour. C'est elle qui empêche la photo de
                  rester un rectangle collé sur la page. */}
              <label className="block pt-2 text-xs font-medium text-gray-600">
                Dégradé d&apos;effacement
              </label>
              <div className="flex flex-wrap gap-1.5">
                {ESTOMPES.map(e => (
                  <button key={e.valeur} type="button" title={e.aide}
                    onClick={() => update("vitrineEstompe", e.valeur)}
                    className={cn("h-7 px-2.5 rounded text-xs transition-colors",
                      (settings.vitrineEstompe ?? "halo") === e.valeur
                        ? "bg-[#0f1f3d] text-white"
                        : "border border-gray-200 text-gray-600 hover:bg-gray-50"
                    )}>
                    {e.label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-gray-400">
                {ESTOMPES.find(e => e.valeur === (settings.vitrineEstompe ?? "halo"))?.aide}
              </p>

              {/* Aperçu réel sur la première image renseignée : décrire un
                  traitement ne sert à rien, il faut le voir. Sur fond noir,
                  comme sur la page publique — sur fond blanc, une estompe
                  ne se lit pas du tout. */}
              {settings.vitrineImages?.[0] ? (
                <div className="rounded-lg bg-black p-3">
                  <ImageCharte
                    src={settings.vitrineImages[0]}
                    filtre={settings.vitrineFiltre ?? "nuit"}
                    estompe={settings.vitrineEstompe ?? "halo"}
                    accent={settings.accentColor}
                    className="h-32 w-full"
                  />
                </div>
              ) : (
                <p className="text-[11px] text-gray-400">
                  Importez une image ci-dessus pour voir l&apos;aperçu du rendu.
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* ── Section 4 ter : avis défilants ── */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-5 w-5 text-[#0f1f3d]" />
                <CardTitle>Avis clients</CardTitle>
              </div>
              <div className="flex gap-2">
                {settings.avis?.length ? null : (
                  <Button variant="ghost" size="sm" onClick={insererExemples}
                    className="h-7 text-xs text-gray-500">
                    Insérer trois exemples
                  </Button>
                )}
                <Button variant="ghost" size="sm" onClick={ajouterAvis}
                  className="h-7 gap-1 text-xs text-gray-500">
                  <Plus className="h-3 w-3" /> Ajouter
                </Button>
              </div>
            </div>
            <CardDescription>
              Ils défilent en continu sur la page d&apos;accueil, juste avant les tarifs.
              Le bandeau reste masqué tant qu&apos;aucun avis n&apos;est renseigné — mieux vaut
              rien que des témoignages inventés, qui se voient et qui vous exposent.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {(settings.avis ?? []).length === 0 && (
              <p className="rounded-lg border border-dashed border-gray-200 px-4 py-6 text-center text-xs text-gray-400">
                Aucun avis. Le bandeau n&apos;apparaît pas sur la page d&apos;accueil.
              </p>
            )}

            {(settings.avis ?? []).map((a, i) => (
              <div key={i} className="space-y-2 rounded-xl border border-gray-100 p-3">
                {/* Quatre champs sur une seule ligne : sur un téléphone,
                    chacun tombait à 62 px de large — assez pour deux
                    lettres. Ils passent maintenant à la ligne, avec une
                    largeur plancher en dessous de laquelle ils ne se
                    laissent plus comprimer. */}
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    value={a.nom}
                    onChange={e => modifierAvis(i, { nom: e.target.value })}
                    placeholder="Prénom Nom"
                    className="h-8 min-w-[10rem] flex-1 text-sm"
                  />
                  <Input
                    value={a.role ?? ""}
                    onChange={e => modifierAvis(i, { role: e.target.value })}
                    placeholder="Fonction · Organisme"
                    className="h-8 min-w-[12rem] flex-[2] text-sm"
                  />
                  <select
                    value={a.note ?? 5}
                    onChange={e => modifierAvis(i, { note: Number(e.target.value) })}
                    aria-label="Note"
                    className="h-8 shrink-0 rounded-lg border border-gray-200 bg-white px-2 text-sm"
                  >
                    {[5, 4, 3, 2, 1].map(n => (
                      <option key={n} value={n}>{n} ★</option>
                    ))}
                  </select>
                  <button type="button" onClick={() => supprimerAvis(i)}
                    aria-label="Supprimer cet avis"
                    className="shrink-0 rounded-lg px-2 text-gray-300 hover:text-red-500">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <textarea
                  value={a.texte}
                  onChange={e => modifierAvis(i, { texte: e.target.value })}
                  rows={2}
                  placeholder="Le témoignage, deux à trois phrases."
                  className="w-full rounded-lg border border-gray-200 px-2.5 py-1.5 text-sm focus:outline-none"
                />
              </div>
            ))}
          </CardContent>
        </Card>

        {/* ── Section 5 : Formations populaires en vedette ── */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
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

        {/* `flex-wrap` : sur un téléphone, ces deux boutons côte à côte
            dépassaient le bord droit de l'écran — le libellé du premier est
            long, et rien ne l'autorisait à passer à la ligne. */}
        <div className="flex flex-wrap justify-end gap-3 pb-4">
          <Button variant="outline" onClick={handleReset} className="gap-1.5">
            <RefreshCw className="h-4 w-4" />
            <span className="hidden sm:inline">Réinitialiser les valeurs par défaut</span>
            <span className="sm:hidden">Réinitialiser</span>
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
