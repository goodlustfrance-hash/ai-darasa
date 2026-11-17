"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  Eye,
  FileText,
  FileUp,
  Layers,
  Mic,
  Package,
  Pencil,
  Plus,
  Redo2,
  Save,
  Trash2,
  Undo2,
} from "lucide-react";
import { PageTransition } from "@/components/animations";
import { useBranding } from "@/components/branding-provider";
import { BlockEditor, UploadButton } from "@/components/builder/block-editor";
import {
  LangueDuCours,
  RegenererIA,
  type ContexteIA,
  type ResultatIA,
} from "@/components/builder/regenerer-ia";
import { langueDuCours } from "@/lib/langue-formation";
import { versDiapositives } from "@/lib/diaporama";
import { contientBalisage, versHtml, versTextePlat } from "@/lib/texte-riche";
import { CourseAppearance } from "@/components/builder/course-appearance";
import { downloadCourseHtml } from "@/lib/course-export";
import { downloadCourseScorm } from "@/lib/scorm-export";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
// Renommé : `updateCourse` désigne déjà le helper d'état local de cette page
import { fetchCourse, updateCourse as persistCourseToServer } from "@/lib/course-service";
import { adminBaseFor, useRole } from "@/lib/role";
import { uploadFile } from "@/lib/media-upload";
import type { Course, Lesson, LessonAttachment, LessonBlock } from "@/lib/types";
import { cn } from "@/lib/utils";
import { construireVtt } from "@/lib/vtt";

const MAX_HISTORY = 50;

export default function CourseEditorPage() {
  const params = useParams<{ courseId: string }>();
  const role = useRole();
  // Les exports portent la marque de l'organisme, pas celle du site
  const { branding } = useBranding();
  const adminBase = adminBaseFor(role);
  const [course, setCourse] = React.useState<Course | null>(null);
  const [selectedLessonId, setSelectedLessonId] = React.useState<string | null>(null);
  const [openModules, setOpenModules] = React.useState<Set<string>>(new Set());
  const [editingModuleId, setEditingModuleId] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState(false);
  const [ttsLoading, setTtsLoading] = React.useState(false);
  const [historyVersion, setHistoryVersion] = React.useState(0);

  // Historique annuler / rétablir
  const pastRef = React.useRef<Course[]>([]);
  const futureRef = React.useRef<Course[]>([]);

  // Organisations réelles — le Super Admin peut réattribuer le cours
  const [orgs, setOrgs] = React.useState<{ id: string; name: string }[]>([]);

  React.useEffect(() => {
    if (role !== "SUPER_ADMIN") return;
    fetch("/api/admin/super/orgs", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { orgs?: { id: string; name: string }[] } | null) => setOrgs(d?.orgs ?? []))
      .catch(() => {});
  }, [role]);

  const [mobileView, setMobileView] = React.useState<"structure" | "editor">("editor");
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [loadingCourse, setLoadingCourse] = React.useState(true);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const c = await fetchCourse(params.courseId);
        if (cancelled) return;
        if (!c) {
          setLoadError("Cours introuvable.");
          return;
        }
        setCourse(c);
        setOpenModules(new Set(c.modules.map((m) => m.id)));
        const first = c.modules[0]?.lessons[0];
        if (first) setSelectedLessonId(first.id);
      } catch (e) {
        if (!cancelled) {
          setLoadError(e instanceof Error ? e.message : "Chargement impossible.");
        }
      } finally {
        if (!cancelled) setLoadingCourse(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [params.courseId]);

  const selectedLesson = React.useMemo(() => {
    if (!course || !selectedLessonId) return null;
    for (const mod of course.modules) {
      const lesson = mod.lessons.find((l) => l.id === selectedLessonId);
      if (lesson) return lesson;
    }
    return null;
  }, [course, selectedLessonId]);

  /**
   * De quoi parle la leçon ouverte.
   *
   * L'IA a besoin du cours, du module et de la leçon pour rester dans le
   * sujet, et du texte déjà écrit comme matière : régénérer un accordéon
   * sans savoir ce que la leçon raconte produirait des volets hors sujet.
   */
  const contexteIA = React.useMemo<ContexteIA | undefined>(() => {
    if (!course || !selectedLesson) return undefined;
    const mod = course.modules.find((m) => m.lessons.some((l) => l.id === selectedLesson.id));
    // La matière vient des blocs de texte : c'est là que vit le cours, plus
    // sûrement que dans `text_content`, qui peut dater d'avant les retouches.
    const matiere = selectedLesson.blocks
      .map((b) => (b.type === "text" || b.type === "heading" ? b.content : ""))
      .filter(Boolean)
      .join("\n\n")
      .slice(0, 6_000);
    return {
      cours: course.title,
      module: mod?.title ?? "",
      lecon: selectedLesson.title,
      matiere: matiere || selectedLesson.text_content,
    };
  }, [course, selectedLesson]);

  /**
   * Refaire le TEXTE de la leçon d'un coup.
   *
   * On ne touche qu'aux blocs de texte, et on les remplace par un seul.
   * Les images, vidéos, quiz et documents déjà en place sont conservés : ce
   * sont eux que le formateur a choisis, et les balayer pour un texte à
   * reprendre lui coûterait tout son travail de mise en scène.
   */
  function appliquerIALecon(r: ResultatIA) {
    if (!selectedLesson || !r.texte) return;
    const enrichi = contientBalisage(r.texte);
    const nouveau = {
      id: `blk-${Date.now()}`,
      type: "text" as const,
      content: enrichi ? versTextePlat(r.texte) : r.texte,
      ...(enrichi ? { html: versHtml(r.texte) } : {}),
    };

    // Typé explicitement : `filter` restreint l'union aux blocs NON textuels,
    // et le tableau refuserait alors le bloc de texte qu'on vient de créer.
    const autres: LessonBlock[] = selectedLesson.blocks.filter((b) => b.type !== "text");
    const position = selectedLesson.blocks.findIndex((b) => b.type === "text");
    const blocs: LessonBlock[] = [...autres];
    // Le texte reprend la place qu'il occupait, pas la fin de la leçon.
    blocs.splice(position < 0 ? blocs.length : Math.min(position, blocs.length), 0, nouveau);

    updateLesson(selectedLesson.id, { blocks: blocs, text_content: nouveau.content });
  }

  /**
   * Créer — ou refaire — le diaporama commenté de la leçon.
   *
   * Les cours écrits avant cette fonction, et les leçons rédigées à la main,
   * n'en ont pas : ce bouton le leur donne à partir du texte déjà en place.
   * S'il en existe un, ses diapositives sont remplacées mais leurs images
   * gardées, pour ne pas faire payer au formateur une simple réécriture.
   */
  function appliquerDiaporamaLecon(r: ResultatIA) {
    if (!selectedLesson || !r.diaporama?.length) return;
    const blocs: LessonBlock[] = [...selectedLesson.blocks];
    const existant = blocs.findIndex((b) => b.type === "diaporama");
    const slides = versDiapositives(r.diaporama);

    if (existant >= 0) {
      const ancien = blocs[existant];
      const anciennes = ancien.type === "diaporama" ? ancien.slides : [];
      blocs[existant] = {
        ...ancien,
        type: "diaporama",
        slides: slides.map((d, i) => ({
          ...d,
          ...(anciennes[i]?.image ? { image: anciennes[i].image } : {}),
        })),
      } as LessonBlock;
    } else {
      // Juste sous le titre de la leçon : le diaporama l'introduit.
      const position = blocs[0]?.type === "heading" ? 1 : 0;
      blocs.splice(position, 0, {
        id: `blk-${Date.now()}`,
        type: "diaporama",
        title: "L'essentiel en images",
        slides,
      });
    }
    updateLesson(selectedLesson.id, { blocks: blocs });
  }

  function updateCourse(updater: (c: Course) => Course) {
    setCourse((prev) => {
      if (!prev) return prev;
      // Dédoublonnage StrictMode : ne pousse pas deux fois le même état
      if (pastRef.current[pastRef.current.length - 1] !== prev) {
        pastRef.current = [...pastRef.current.slice(-(MAX_HISTORY - 1)), prev];
        futureRef.current = [];
      }
      return updater(structuredClone(prev));
    });
    setHistoryVersion((v) => v + 1);
  }

  function undo() {
    if (!course || pastRef.current.length === 0) return;
    const previous = pastRef.current[pastRef.current.length - 1];
    pastRef.current = pastRef.current.slice(0, -1);
    futureRef.current = [...futureRef.current, course];
    setCourse(previous);
    setHistoryVersion((v) => v + 1);
  }

  function redo() {
    if (!course || futureRef.current.length === 0) return;
    const next = futureRef.current[futureRef.current.length - 1];
    futureRef.current = futureRef.current.slice(0, -1);
    pastRef.current = [...pastRef.current, course];
    setCourse(next);
    setHistoryVersion((v) => v + 1);
  }

  const canUndo = pastRef.current.length > 0;
  const canRedo = futureRef.current.length > 0;

  // Raccourcis Ctrl+Z / Ctrl+Y (hors champs de saisie, qui ont leur propre undo)
  React.useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable
      )
        return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "z")
      ) {
        e.preventDefault();
        redo();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [course, historyVersion]);

  function updateLesson(lessonId: string, patch: Partial<Lesson>) {
    updateCourse((c) => {
      for (const mod of c.modules) {
        const idx = mod.lessons.findIndex((l) => l.id === lessonId);
        if (idx >= 0) mod.lessons[idx] = { ...mod.lessons[idx], ...patch };
      }
      return c;
    });
  }

  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  async function persist() {
    if (!course) return;
    setSaving(true);
    setSaveError(null);
    try {
      await persistCourseToServer(course);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Enregistrement impossible.");
    } finally {
      setSaving(false);
    }
  }

  async function generateVoiceOver() {
    if (!selectedLesson) return;
    setTtsLoading(true);
    try {
      const res = await fetch("/api/ai/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: selectedLesson.text_content, lang: "fr" }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Erreur TTS");
      }
      const blob = await res.blob();
      const audioUrl = URL.createObjectURL(blob);
      // Les sous-titres se déduisent du texte : on les calcule ici plutôt que
      // de les faire voyager. Sur une leçon entière l'en-tête de réponse
      // dépassait la mémoire tampon de nginx, qui refusait alors la réponse
      // AUDIO avec elle — voir lib/vtt.ts.
      const vttFr = construireVtt(selectedLesson.text_content);
      updateLesson(selectedLesson.id, {
        audio_url: audioUrl,
        subtitles_vtt_fr: vttFr || selectedLesson.subtitles_vtt_fr,
      });
    } catch (e) {
      alert(e instanceof Error ? e.message : "Erreur TTS");
    } finally {
      setTtsLoading(false);
    }
  }

  if (loadingCourse) {
    return (
      <PageTransition className="mx-auto max-w-3xl py-20 text-center">
        <p className="text-muted-foreground">Chargement du cours…</p>
      </PageTransition>
    );
  }

  if (!course) {
    const needsLogin = /authentifi|validé|accès/i.test(loadError ?? "");
    return (
      <PageTransition className="mx-auto max-w-lg py-20 text-center">
        <p className="text-lg font-medium">{loadError ?? "Cours introuvable."}</p>
        <p className="mt-2 text-sm text-muted-foreground">
          {needsLogin
            ? "Votre session a peut-être expiré."
            : "Ce cours a peut-être été supprimé, ou appartient à une autre organisation."}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button variant="outline" asChild>
            <Link href={adminBase}>
              <ArrowLeft className="h-4 w-4" /> Retour au tableau de bord
            </Link>
          </Button>
          {needsLogin && (
            <Button variant="gradient" asChild>
              <a href="/login">Se connecter</a>
            </Button>
          )}
        </div>
      </PageTransition>
    );
  }

  return (
    // Tous les boutons d'IA de l'éditeur écrivent dans la langue de la formation.
    <LangueDuCours.Provider value={langueDuCours(course)}>
    {/* `builder-tactile` relève la taille des commandes sous 768 px : l'éditeur
        en aligne plus d'une centaine, trop petites pour être visées au pouce. */}
    <PageTransition className="builder-tactile mx-auto max-w-7xl space-y-6">
      {/* Barre d'actions */}
      <div className="glass sticky top-4 z-30 space-y-2 rounded-xl border p-3">
        {/* Ligne 1 : navigation + titre + enregistrer */}
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" asChild aria-label="Retour">
            <Link href={adminBase}><ArrowLeft className="h-4 w-4" /></Link>
          </Button>
          <Input
            value={course.title}
            onChange={(e) => updateCourse((c) => ({ ...c, title: e.target.value }))}
            className="min-w-0 flex-1 border-0 bg-transparent text-base font-bold focus-visible:ring-1 sm:text-lg"
          />
          <Button variant="gradient" size="sm" onClick={persist} disabled={saving}>
            {saved ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}
            {/* Le libellé était masqué sous `sm`, si bien que sur mobile rien
                ne confirmait l'enregistrement : seule l'icône changeait, une
                demi-seconde. On force son affichage pendant les deux états
                transitoires, quelle que soit la largeur d'écran. */}
            <span className={cn("sm:inline", saving || saved ? "inline" : "hidden")}>
              {saving ? "Enregistrement…" : saved ? "Enregistré !" : "Enregistrer"}
            </span>
          </Button>
        </div>
        {/* Ligne 2 : deux groupes qui tiennent sur une ligne même sur mobile */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg border p-0.5">
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                disabled={!canUndo}
                onClick={undo}
                title="Annuler (Ctrl+Z)"
                aria-label="Annuler"
              >
                <Undo2 className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                disabled={!canRedo}
                onClick={redo}
                title="Rétablir (Ctrl+Y)"
                aria-label="Rétablir"
              >
                <Redo2 className="h-4 w-4" />
              </Button>
            </div>
            <label className="flex items-center gap-1.5 text-sm">
              <Switch
                checked={course.is_published}
                onCheckedChange={(v) => updateCourse((c) => ({ ...c, is_published: v }))}
              />
              {course.is_published ? (
                <Badge variant="success">Publié</Badge>
              ) : (
                <Badge variant="warning">Brouillon</Badge>
              )}
            </label>

            {/* Le Super Admin peut confier le cours à l'organisation de son
                choix — c'est elle qui le verra dans son tableau de bord. */}
            {role === "SUPER_ADMIN" && orgs.length > 0 && (
              <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                Organisation
                <select
                  value={course.org_id}
                  onChange={(e) => updateCourse((c) => ({ ...c, org_id: e.target.value }))}
                  className="h-8 max-w-[180px] rounded-md border border-input bg-background px-2 text-xs"
                >
                  {orgs.every((o) => o.id !== course.org_id) && (
                    <option value={course.org_id}>Organisation actuelle</option>
                  )}
                  {orgs.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => downloadCourseHtml(course, branding.name, {
                      logoUrl: branding.logoUrl ?? "",
                      primaryColor: branding.primaryColor,
                      secondaryColor: branding.secondaryColor,
                    })}
              title="Télécharger en HTML autonome"
            >
              <Download className="h-4 w-4" />
              <span className="hidden sm:inline ml-1">HTML</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => downloadCourseScorm(course, branding.name, {
                      logoUrl: branding.logoUrl ?? "",
                      primaryColor: branding.primaryColor,
                      secondaryColor: branding.secondaryColor,
                    })}
              title="Exporter SCORM 1.2"
            >
              <Package className="h-4 w-4" />
              <span className="hidden sm:inline ml-1">SCORM</span>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link href={`/preview/${course.id}?from=${adminBase}`}>
                <Eye className="h-4 w-4" />
                <span className="hidden sm:inline ml-1">Aperçu</span>
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {saveError && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
          {saveError}
        </div>
      )}

      {/* Mobile : onglets Structure ↔ Éditeur */}
      <div className="flex overflow-hidden rounded-xl border lg:hidden">
        <button
          type="button"
          onClick={() => setMobileView("structure")}
          className={cn(
            "flex flex-1 items-center justify-center gap-2 py-2.5 text-sm font-medium transition-colors",
            mobileView === "structure"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-secondary"
          )}
        >
          <Layers className="h-4 w-4" /> Structure
        </button>
        <div className="w-px bg-border" />
        <button
          type="button"
          onClick={() => setMobileView("editor")}
          className={cn(
            "flex flex-1 items-center justify-center gap-2 py-2.5 text-sm font-medium transition-colors",
            mobileView === "editor"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-secondary"
          )}
        >
          <Pencil className="h-4 w-4" /> Éditeur
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
        {/* Arborescence modules / leçons */}
        <aside className={cn("glass h-fit space-y-2 rounded-xl border p-4", mobileView !== "structure" && "hidden lg:block")}>
          <p className="px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Apparence du cours
          </p>
          <div className="space-y-2 rounded-lg border p-3">
            <div className={cn("relative h-24 overflow-hidden rounded-md bg-gradient-to-br", course.cover_gradient ?? "from-violet-500 to-cyan-400")}>
              {course.cover_image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={course.cover_image}
                  alt="Couverture"
                  className="absolute inset-0 h-full w-full object-cover"
                />
              )}
            </div>
            <div className="flex gap-2">
              <Input
                value={course.cover_image ?? ""}
                onChange={(e) =>
                  updateCourse((c) => ({ ...c, cover_image: e.target.value || undefined }))
                }
                placeholder="URL de l'image de couverture"
                className="h-8 text-xs"
              />
              <UploadButton
                accept="image/*"
                className="h-8 px-2"
                onFile={(dataUrl) => updateCourse((c) => ({ ...c, cover_image: dataUrl }))}
              />
            </div>
            <textarea
              value={course.description}
              onChange={(e) => updateCourse((c) => ({ ...c, description: e.target.value }))}
              placeholder="Description du cours"
              rows={3}
              className="w-full rounded-md border border-input bg-transparent px-2.5 py-1.5 text-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <CourseAppearance
            course={course}
            onThemeChange={(theme) => updateCourse((c) => ({ ...c, theme }))}
            onVoiceChange={(voice) => updateCourse((c) => ({ ...c, voice }))}
            onCategoryChange={(category) => updateCourse((c) => ({ ...c, category: category || undefined }))}
            onLevelChange={(level) => updateCourse((c) => ({ ...c, level }))}
            onLangChange={(lang) => updateCourse((c) => ({ ...c, lang }))}
            onCoverChange={(patch) =>
              updateCourse((c) => ({
                ...c,
                ...(patch.cover_gradient !== undefined && { cover_gradient: patch.cover_gradient }),
                ...(patch.badge_color !== undefined && { badge_color: patch.badge_color || undefined }),
              }))
            }
            onPriceChange={(price, currency) => updateCourse((c) => ({ ...c, price: price || undefined, currency }))}
          />

          <p className="px-1 pt-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Structure du cours
          </p>
          {course.modules.map((mod, mi) => (
            <div key={mod.id}>
              <div className="group/mod flex items-center gap-1">
                {editingModuleId === mod.id ? (
                  <Input
                    autoFocus
                    value={mod.title}
                    onChange={(e) =>
                      updateCourse((c) => {
                        const m = c.modules.find((x) => x.id === mod.id);
                        if (m) m.title = e.target.value;
                        return c;
                      })
                    }
                    onBlur={() => setEditingModuleId(null)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === "Escape") setEditingModuleId(null);
                    }}
                    className="h-8 flex-1 text-sm font-semibold"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      setOpenModules((prev) => {
                        const next = new Set(prev);
                        if (next.has(mod.id)) next.delete(mod.id);
                        else next.add(mod.id);
                        return next;
                      })
                    }
                    className="flex min-w-0 flex-1 items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-semibold hover:bg-secondary"
                  >
                    {openModules.has(mod.id) ? (
                      <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span className="truncate">{mi + 1}. {mod.title}</span>
                  </button>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 shrink-0 opacity-0 transition-opacity group-hover/mod:opacity-100"
                  aria-label="Renommer le module"
                  title="Renommer le module"
                  onClick={() => setEditingModuleId(mod.id)}
                >
                  <Pencil className="h-3 w-3" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 shrink-0 opacity-0 transition-opacity group-hover/mod:opacity-100"
                  aria-label="Supprimer le module"
                  title="Supprimer le module (annulable avec Ctrl+Z)"
                  onClick={() => {
                    if (!confirm(`Supprimer le module « ${mod.title} » et ses leçons ?\n(Annulable ensuite avec le bouton Annuler)`)) return;
                    updateCourse((c) => ({
                      ...c,
                      modules: c.modules.filter((m) => m.id !== mod.id),
                    }));
                  }}
                >
                  <Trash2 className="h-3 w-3 text-destructive" />
                </Button>
              </div>
              {openModules.has(mod.id) && (
                <div className="ml-4 space-y-0.5 border-l pl-2">
                  {mod.lessons.map((lesson, li) => (
                    <div key={lesson.id} className="group/les flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => { setSelectedLessonId(lesson.id); setMobileView("editor"); }}
                        className={cn(
                          "flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition-colors",
                          selectedLessonId === lesson.id
                            ? "bg-primary/10 font-medium text-primary"
                            : "text-muted-foreground hover:bg-secondary"
                        )}
                      >
                        <span className="text-xs">{mi + 1}.{li + 1}</span>
                        <span className="truncate">{lesson.title}</span>
                        {lesson.audio_url && <Mic className="ml-auto h-3 w-3 shrink-0 text-emerald-500" />}
                      </button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 shrink-0 opacity-0 transition-opacity group-hover/les:opacity-100"
                        aria-label="Supprimer la leçon"
                        title="Supprimer la leçon (annulable avec Ctrl+Z)"
                        onClick={() => {
                          if (!confirm(`Supprimer la leçon « ${lesson.title} » ?`)) return;
                          updateCourse((c) => {
                            const m = c.modules.find((x) => x.id === mod.id);
                            if (m) m.lessons = m.lessons.filter((l) => l.id !== lesson.id);
                            return c;
                          });
                          if (selectedLessonId === lesson.id) setSelectedLessonId(null);
                        }}
                      >
                        <Trash2 className="h-3 w-3 text-destructive" />
                      </Button>
                    </div>
                  ))}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-full justify-start text-xs text-muted-foreground"
                    onClick={() =>
                      updateCourse((c) => {
                        const m = c.modules.find((x) => x.id === mod.id)!;
                        const lessonId = `les-${Date.now()}`;
                        m.lessons.push({
                          id: lessonId,
                          module_id: mod.id,
                          title: "Nouvelle leçon",
                          text_content: "",
                          audio_url: null,
                          subtitles_vtt_fr: null,
                          subtitles_vtt_en: null,
                          blocks: [],
                          attachments: [],
                          order: m.lessons.length,
                        });
                        return c;
                      })
                    }
                  >
                    <Plus className="h-3 w-3" /> Leçon
                  </Button>
                </div>
              )}
            </div>
          ))}
          <Button
            variant="outline"
            size="sm"
            className="w-full"
            onClick={() =>
              updateCourse((c) => {
                const modId = `mod-${Date.now()}`;
                c.modules.push({
                  id: modId,
                  course_id: c.id,
                  title: `Module ${c.modules.length + 1}`,
                  order: c.modules.length,
                  lessons: [],
                });
                setOpenModules((prev) => new Set(prev).add(modId));
                setEditingModuleId(modId);
                return c;
              })
            }
          >
            <Plus className="h-3.5 w-3.5" /> Ajouter un module
          </Button>
        </aside>

        {/* Éditeur de leçon */}
        <section className={cn("space-y-4", mobileView !== "editor" && "hidden lg:block")}>
          {selectedLesson ? (
            <>
              <div className="glass flex flex-wrap items-center gap-3 rounded-xl border p-4">
                <Input
                  value={selectedLesson.title}
                  onChange={(e) => updateLesson(selectedLesson.id, { title: e.target.value })}
                  className="max-w-sm font-semibold"
                  placeholder="Titre de la leçon"
                />
                {contexteIA && (
                  <RegenererIA
                    cible="texte"
                    contexte={contexteIA}
                    actuel={contexteIA.matiere}
                    libelle="Régénérer la leçon"
                    onResultat={appliquerIALecon}
                    className="ml-auto h-9 rounded-md border px-3"
                  />
                )}
                {/* Sans texte, il n'y a rien à mettre en diapositives. */}
                {contexteIA?.matiere && (
                  <RegenererIA
                    cible="diaporama"
                    contexte={contexteIA}
                    libelle={
                      selectedLesson.blocks.some((b) => b.type === "diaporama")
                        ? "Refaire le diaporama"
                        : "Créer le diaporama commenté"
                    }
                    onResultat={appliquerDiaporamaLecon}
                    className="h-9 rounded-md border px-3"
                  />
                )}
                <Button
                  variant="outline"
                  size="sm"
                  disabled={ttsLoading || !selectedLesson.text_content}
                  onClick={generateVoiceOver}
                >
                  <Mic className={cn("h-4 w-4", ttsLoading && "animate-pulse text-primary")} />
                  {ttsLoading ? "Génération de la voix…" : "Générer la voix off (FR)"}
                </Button>
              </div>

              {selectedLesson.audio_url && (
                <div className="glass rounded-xl border p-4">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Voix off générée
                  </p>
                  <audio controls src={selectedLesson.audio_url} className="w-full" />
                </div>
              )}

              <AttachmentsEditor
                attachments={selectedLesson.attachments ?? []}
                onChange={(attachments) => updateLesson(selectedLesson.id, { attachments })}
              />

              <BlockEditor
                blocks={selectedLesson.blocks}
                contexte={contexteIA}
                voix={course?.voice}
                onChange={(blocks) => updateLesson(selectedLesson.id, { blocks })}
              />
            </>
          ) : (
            <div className="glass flex h-64 items-center justify-center rounded-xl border text-muted-foreground">
              Sélectionnez une leçon dans la structure du cours
            </div>
          )}
        </section>
      </div>
    </PageTransition>
    </LangueDuCours.Provider>
  );
}

// ============================================================
// Supports de cours téléchargeables (documents attachés)
// ============================================================

function AttachmentsEditor({
  attachments,
  onChange,
}: {
  attachments: LessonAttachment[];
  onChange: (attachments: LessonAttachment[]) => void;
}) {
  const [name, setName] = React.useState("");
  const [url, setUrl] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [ajoute, setAjoute] = React.useState<string | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (!ajoute) return;
    const t = setTimeout(() => setAjoute(null), 3000);
    return () => clearTimeout(t);
  }, [ajoute]);

  function addFromUrl() {
    if (!url.trim()) return;
    const nom = name.trim() || url.split("/").pop() || "Document";
    onChange([
      ...attachments,
      { id: `att-${Date.now()}`, name: nom, url: url.trim() },
    ]);
    setName("");
    setUrl("");
    setAjoute(nom);
  }

  /**
   * Le fichier part vers /api/media et seule son URL est conservée.
   * Encodé en base64 dans le cours, un PDF de 2 Mo faisait dépasser à
   * l'enregistrement la taille maximale d'une requête : le cours devenait
   * impossible à sauvegarder, sans message explicite.
   */
  async function addFromFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setBusy(true);
    try {
      const importe = await uploadFile(file);
      onChange([
        ...attachments,
        {
          id: `att-${Date.now()}`,
          name: importe.name,
          url: importe.url,
          size: importe.size,
        },
      ]);
      setAjoute(importe.name);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Ce fichier n'a pas pu être importé.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="glass rounded-xl border p-4">
      <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        <Download className="h-3.5 w-3.5 text-primary" />
        Supports de cours téléchargeables
      </p>

      {attachments.length > 0 && (
        <ul className="mb-3 space-y-1.5">
          {attachments.map((att) => (
            <li
              key={att.id}
              className="group flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"
            >
              <FileText className="h-4 w-4 shrink-0 text-primary" />
              <span className="min-w-0 flex-1 truncate">{att.name}</span>
              {att.size != null && (
                <span className="shrink-0 text-xs text-muted-foreground">
                  {(att.size / 1024).toFixed(0)} Ko
                </span>
              )}
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6 shrink-0 opacity-0 transition-opacity group-hover:opacity-100"
                aria-label="Retirer le document"
                onClick={() => onChange(attachments.filter((a) => a.id !== att.id))}
              >
                <Trash2 className="h-3 w-3 text-destructive" />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nom du document (optionnel)"
          className="h-8 max-w-[220px] text-xs"
        />
        <Input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="URL du document (PDF, DOCX, ZIP…)"
          className="h-8 flex-1 text-xs"
          onKeyDown={(e) => e.key === "Enter" && addFromUrl()}
        />
        <Button variant="outline" size="sm" onClick={addFromUrl} disabled={!url.trim()}>
          <Plus className="h-3.5 w-3.5" /> Ajouter
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
        >
          <FileUp className={cn("h-3.5 w-3.5", busy && "animate-pulse")} />
          {busy ? "Envoi…" : "Importer un fichier"}
        </Button>
        <input ref={fileRef} type="file" className="hidden" onChange={addFromFile} />
      </div>

      {ajoute && (
        <p className="mt-2 flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-medium text-emerald-700">
          <Check className="h-3.5 w-3.5 shrink-0" />
          « {ajoute} » ajouté — pensez à enregistrer le cours.
        </p>
      )}

      <p className="mt-2 text-[11px] text-muted-foreground">
        Les étudiants pourront télécharger ces documents depuis le lecteur de cours.
        Fichiers jusqu&apos;à 20 Mo ; au-delà, hébergez le document et collez son lien de partage.
      </p>
    </div>
  );
}
