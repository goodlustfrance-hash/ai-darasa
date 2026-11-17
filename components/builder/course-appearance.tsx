"use client";

import * as React from "react";
import {
  ChevronDown,
  ChevronRight,
  CircleDollarSign,
  Gauge,
  Image as ImageIcon,
  Languages,
  Loader2,
  Palette,
  PanelLeft,
  Tag,
  Volume2,
} from "lucide-react";
import { UploadButton } from "@/components/builder/block-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  GRADIENT_ANGLES,
  GRADIENT_PRESETS,
  SOLID_PRESETS,
  buildGradient,
} from "@/lib/block-style";
import { FONTS, FONT_CATEGORIES } from "@/lib/fonts";
import { DEFAULT_VOICE_SETTINGS } from "@/lib/speech";
import {
  DEFAULT_VOICE_ID,
  LANGUES_RTL,
  PHRASE_APERCU,
  VOICE_LANGS,
  voicesForLang,
  voixParDefaut,
} from "@/lib/voices";
import { COURSE_CATEGORIES, COVER_GRADIENTS, fondSansCouleur } from "@/lib/types";
import { NIVEAUX } from "@/lib/types";
import { LANGUES_FORMATION, langueDuCours } from "@/lib/langue-formation";
import type { LangueFormation } from "@/lib/langue-formation";
import type { Course, CourseTheme, CourseVoiceSettings, NiveauFormation } from "@/lib/types";
import { cn } from "@/lib/utils";

// ============================================================
// Habillage complet de la page de cours + réglages de la voix off.
// ============================================================

export function CourseAppearance({
  course,
  onThemeChange,
  onVoiceChange,
  onCategoryChange,
  onLevelChange,
  onLangChange,
  onPriceChange,
  onCoverChange,
}: {
  course: Course;
  onThemeChange: (theme: CourseTheme) => void;
  onVoiceChange: (voice: CourseVoiceSettings) => void;
  onCategoryChange?: (category: string) => void;
  onLevelChange?: (level: NiveauFormation | null) => void;
  onLangChange?: (lang: LangueFormation) => void;
  onPriceChange?: (price: number, currency: string) => void;
  onCoverChange?: (patch: { cover_gradient?: string; badge_color?: string }) => void;
}) {
  const theme = course.theme ?? { background_type: "none" };
  const voice = course.voice ?? DEFAULT_VOICE_SETTINGS;
  // Sans couleur choisie, la pastille suit la couleur primaire de la marque
  const badge = course.badge_color || "#8b5cf6";
  const setTheme = (patch: Partial<CourseTheme>) => onThemeChange({ ...theme, ...patch });
  const setVoice = (patch: Partial<CourseVoiceSettings>) => onVoiceChange({ ...voice, ...patch });

  return (
    <div className="space-y-3">
      {/* Niveau attendu.
          Un apprenant qui ouvre une formation trop avancée abandonne, et un
          expert qui tombe sur des rappels s'ennuie : dans les deux cas la
          formation est jugée mauvaise alors qu'elle s'adressait à quelqu'un
          d'autre. Le niveau se déclare donc AVANT l'inscription.
          Facultatif : mieux vaut aucune mention qu'une mention au hasard. */}
      <Section icon={Gauge} title="Niveau attendu" defaultOpen>
        <div className="flex flex-wrap gap-2">
          {NIVEAUX.map((n) => (
            <button
              key={n.code}
              type="button"
              title={n.description}
              onClick={() => onLevelChange?.(course.level === n.code ? null : n.code)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium transition-all",
                course.level === n.code
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background hover:border-primary/50 hover:bg-primary/5 text-muted-foreground"
              )}
            >
              {n.label}
            </button>
          ))}
        </div>
        <p className="pt-1 text-[11px] text-muted-foreground">
          {course.level
            ? NIVEAUX.find((n) => n.code === course.level)?.description
            : "Non précisé — la formation s'affichera sans mention de niveau."}
        </p>
      </Section>

      {/* Langue de la formation.
          Les illustrations commandées à l'IA écrivent leurs titres et leurs
          étiquettes dans cette langue, et un texte refait par l'IA y est
          rédigé. Une formation d'avant ce réglage suit la langue de sa voix. */}
      <Section icon={Languages} title="Langue de la formation" defaultOpen>
        <div className="flex flex-wrap gap-2">
          {LANGUES_FORMATION.map((l) => (
            <button
              key={l.code}
              type="button"
              aria-pressed={langueDuCours(course) === l.code}
              onClick={() => onLangChange?.(l.code)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium transition-all",
                langueDuCours(course) === l.code
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background hover:border-primary/50 hover:bg-primary/5 text-muted-foreground"
              )}
            >
              {l.label}
            </button>
          ))}
        </div>
        <p className="pt-1 text-[11px] text-muted-foreground">
          Les images et infographies produites par l&apos;IA écrivent leurs textes dans cette langue.
        </p>
      </Section>

      {/* Catégorie */}
      <Section icon={Tag} title="Catégorie du cours" defaultOpen>
        <div className="flex flex-wrap gap-2">
          {COURSE_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => onCategoryChange?.(course.category === cat ? "" : cat)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium transition-all",
                course.category === cat
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background hover:border-primary/50 hover:bg-primary/5 text-muted-foreground"
              )}
            >
              {cat}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 pt-1">
          <Input
            value={COURSE_CATEGORIES.includes(course.category as typeof COURSE_CATEGORIES[number]) ? "" : (course.category ?? "")}
            onChange={e => onCategoryChange?.(e.target.value)}
            placeholder="Ou saisir une catégorie personnalisée…"
            className="h-8 text-xs"
          />
          {course.category && !COURSE_CATEGORIES.includes(course.category as typeof COURSE_CATEGORIES[number]) && (
            <button
              type="button"
              onClick={() => onCategoryChange?.("")}
              className="shrink-0 text-xs text-muted-foreground hover:text-foreground"
              title="Effacer"
            >✕</button>
          )}
        </div>
        {course.category && (
          <p className="text-xs text-muted-foreground">
            Catégorie : <strong>{course.category}</strong>
          </p>
        )}
      </Section>

      {/* Prix */}
      <Section icon={CircleDollarSign} title="Prix de la formation" defaultOpen>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <p className="text-[11px] text-muted-foreground">Prix (0 = Gratuit)</p>
            <Input
              type="number"
              min={0}
              value={course.price ?? 0}
              onChange={e => onPriceChange?.(Number(e.target.value), course.currency ?? "€")}
              className="h-8 text-xs"
            />
          </div>
          <div className="space-y-1">
            <p className="text-[11px] text-muted-foreground">Devise</p>
            <select
              value={course.currency ?? "€"}
              onChange={e => onPriceChange?.(course.price ?? 0, e.target.value)}
              className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
            >
              {["€", "$", "£", "FCFA", "MAD", "XOF", "XAF", "TND", "DZD"].map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>
        {(course.price ?? 0) > 0 && (
          <p className="rounded bg-primary/10 px-2 py-1 text-[11px] font-semibold text-primary">
            Affiché : {course.price} {course.currency ?? "€"}
          </p>
        )}
        {!(course.price) && (
          <p className="text-[11px] text-muted-foreground">Affiché : Gratuit</p>
        )}
      </Section>

      {/* Vignette : dégradé de la carte et couleur de la pastille */}
      <Section icon={ImageIcon} title="Vignette de la formation" defaultOpen>
        <div
          className={cn(
            "relative flex aspect-video items-end overflow-hidden rounded-lg bg-gradient-to-br p-2",
            course.cover_gradient ?? COVER_GRADIENTS[0].value,
            // Sans bord, une vignette blanche ou transparente se confond avec
            // le panneau : on ne verrait plus où commence la formation.
            fondSansCouleur(course.cover_gradient) && "border"
          )}
        >
          {course.cover_image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={course.cover_image}
              alt=""
              className="absolute inset-0 h-full w-full object-contain"
            />
          )}
          <span
            className="relative rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
            style={{ backgroundColor: badge }}
          >
            {course.category || "Catégorie"}
          </span>
        </div>

        <p className="pt-1 text-[11px] text-muted-foreground">
          Dégradé — visible autour de l&apos;image, et à sa place si aucune couverture
        </p>
        <div className="flex flex-wrap gap-1.5">
          {COVER_GRADIENTS.map((g) => {
            const neutre = fondSansCouleur(g.value);
            return (
              <button
                key={g.value}
                type="button"
                title={g.label}
                onClick={() => onCoverChange?.({ cover_gradient: g.value })}
                className={cn(
                  "h-7 w-7 rounded-md bg-gradient-to-br ring-offset-1 transition-all",
                  g.value,
                  // Une pastille blanche sur fond blanc ne se voit pas :
                  // le contour est ici ce qui la rend cliquable à l'œil.
                  neutre === "blanc" && "border border-gray-300",
                  neutre === "transparent" && "border border-dashed border-gray-400",
                  (course.cover_gradient ?? COVER_GRADIENTS[0].value) === g.value
                    ? "ring-2 ring-primary"
                    : "hover:scale-110"
                )}
              />
            );
          })}
        </div>

        <p className="pt-1 text-[11px] text-muted-foreground">Couleur de la pastille</p>
        <div className="flex items-center gap-2">
          <input
            type="color"
            value={badge}
            onChange={(e) => onCoverChange?.({ badge_color: e.target.value })}
            className="h-8 w-12 cursor-pointer rounded-md border bg-transparent p-1"
          />
          <Input
            value={badge}
            onChange={(e) => onCoverChange?.({ badge_color: e.target.value })}
            className="h-8 font-mono text-xs"
          />
          {course.badge_color && (
            <button
              type="button"
              onClick={() => onCoverChange?.({ badge_color: "" })}
              className="shrink-0 text-xs text-muted-foreground hover:text-foreground"
              title="Revenir à la couleur de votre marque"
            >
              ✕
            </button>
          )}
        </div>
      </Section>

      <Section icon={Palette} title="Fond de la page">
        <BackgroundPicker theme={theme} setTheme={setTheme} />
      </Section>

      <Section icon={PanelLeft} title="Sommaire (colonne de gauche)">
        <SidebarPicker theme={theme} setTheme={setTheme} />
      </Section>

      <Section icon={Volume2} title="Voix off">
        <VoicePicker voice={voice} setVoice={setVoice} />
      </Section>
    </div>
  );
}

// ---------- Conteneur pliable ----------

function Section({
  icon: Icon,
  title,
  defaultOpen = false,
  children,
}: {
  icon: React.ElementType;
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(defaultOpen);
  return (
    <div className="rounded-lg border">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-1.5 px-3 py-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:bg-secondary/50"
      >
        {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        <Icon className="h-3.5 w-3.5 text-primary" />
        {title}
      </button>
      {open && <div className="space-y-3 border-t p-3">{children}</div>}
    </div>
  );
}

// ---------- Fond de page ----------

function BackgroundPicker({
  theme,
  setTheme,
}: {
  theme: CourseTheme;
  setTheme: (patch: Partial<CourseTheme>) => void;
}) {
  const [customFrom, setCustomFrom] = React.useState("#4c1d95");
  const [customTo, setCustomTo] = React.useState("#06b6d4");
  const [angle, setAngle] = React.useState(135);

  const bgTypes = [
    { key: "none" as const, label: "Aucun" },
    { key: "gradient" as const, label: "Dégradé" },
    { key: "color" as const, label: "Uni" },
    { key: "image" as const, label: "Image" },
  ];

  return (
    <>
      <div className="grid grid-cols-4 gap-1">
        {bgTypes.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTheme({ background_type: t.key })}
            className={cn(
              "rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors",
              (theme.background_type ?? "none") === t.key
                ? "border-primary bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-secondary"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {theme.background_type === "gradient" && (
        <div className="space-y-3">
          <div>
            <p className="mb-1.5 text-[11px] font-medium text-muted-foreground">
              {GRADIENT_PRESETS.length} dégradés prêts à l&apos;emploi
            </p>
            <div className="grid grid-cols-5 gap-1.5">
              {GRADIENT_PRESETS.map((g) => (
                <button
                  key={g.label}
                  type="button"
                  title={g.label}
                  onClick={() => setTheme({ background_value: g.value })}
                  style={{ background: g.value }}
                  className={cn(
                    "h-9 rounded-md border transition-transform hover:scale-105",
                    theme.background_value === g.value &&
                      "ring-2 ring-primary ring-offset-1 ring-offset-background"
                  )}
                />
              ))}
            </div>
          </div>

          <div className="space-y-2 rounded-md border p-2.5">
            <p className="text-[11px] font-medium text-muted-foreground">
              Créer mon dégradé
            </p>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="h-8 w-10 cursor-pointer rounded border bg-transparent p-0.5"
                title="Couleur de départ"
              />
              <span className="text-xs text-muted-foreground">→</span>
              <input
                type="color"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="h-8 w-10 cursor-pointer rounded border bg-transparent p-0.5"
                title="Couleur d'arrivée"
              />
              <div
                className="h-8 flex-1 rounded border"
                style={{ background: buildGradient(customFrom, customTo, angle) }}
              />
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[11px] text-muted-foreground">Sens</span>
              {GRADIENT_ANGLES.map((a) => (
                <button
                  key={a.value}
                  type="button"
                  onClick={() => setAngle(a.value)}
                  className={cn(
                    "h-6 w-6 rounded text-xs transition-colors",
                    angle === a.value ? "bg-primary text-primary-foreground" : "hover:bg-secondary"
                  )}
                >
                  {a.label}
                </button>
              ))}
            </div>
            <Button
              variant="outline"
              size="sm"
              className="h-7 w-full text-[11px]"
              onClick={() =>
                setTheme({ background_value: buildGradient(customFrom, customTo, angle) })
              }
            >
              Appliquer ce dégradé
            </Button>
          </div>
        </div>
      )}

      {theme.background_type === "color" && (
        <div className="space-y-2">
          <p className="text-[11px] font-medium text-muted-foreground">
            {SOLID_PRESETS.length} couleurs unies
          </p>
          <div className="grid grid-cols-5 gap-1.5">
            {SOLID_PRESETS.map((c) => (
              <button
                key={c.value}
                type="button"
                title={c.label}
                onClick={() => setTheme({ background_value: c.value })}
                style={{ background: c.value }}
                className={cn(
                  "h-9 rounded-md border transition-transform hover:scale-105",
                  theme.background_value === c.value &&
                    "ring-2 ring-primary ring-offset-1 ring-offset-background"
                )}
              />
            ))}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={theme.background_value ?? "#0d0d12"}
              onChange={(e) => setTheme({ background_value: e.target.value })}
              className="h-8 w-10 cursor-pointer rounded border bg-transparent p-0.5"
            />
            <Input
              value={theme.background_value ?? ""}
              onChange={(e) => setTheme({ background_value: e.target.value })}
              placeholder="#0d0d12"
              className="h-8 font-mono text-xs"
            />
          </div>
        </div>
      )}

      {theme.background_type === "image" && (
        <div className="space-y-2">
          <div className="flex gap-2">
            <Input
              value={theme.background_value ?? ""}
              onChange={(e) => setTheme({ background_value: e.target.value })}
              placeholder="URL de l'image de fond"
              className="h-8 text-xs"
            />
            <UploadButton
              accept="image/*"
              className="h-8 px-2"
              onFile={(dataUrl) => setTheme({ background_value: dataUrl })}
            />
          </div>
          {theme.background_value && (
            <div
              className="h-16 rounded-md border bg-cover bg-center"
              style={{ backgroundImage: `url(${theme.background_value})` }}
            />
          )}
          <div className="flex items-center gap-2">
            <span className="whitespace-nowrap text-[11px] text-muted-foreground">Lisibilité</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round((theme.overlay_opacity ?? 0.8) * 100)}
              onChange={(e) => setTheme({ overlay_opacity: Number(e.target.value) / 100 })}
              className="h-1 flex-1 accent-[hsl(var(--brand-primary))]"
            />
            <span className="w-8 text-right text-[11px] tabular-nums text-muted-foreground">
              {Math.round((theme.overlay_opacity ?? 0.8) * 100)}%
            </span>
          </div>
        </div>
      )}

      {/* Police et couleur de texte du cours */}
      <div className="space-y-2 border-t pt-3">
        <div className="flex items-center gap-2">
          <span className="w-14 shrink-0 text-[11px] text-muted-foreground">Police</span>
          <select
            value={theme.font_family ?? ""}
            onChange={(e) => setTheme({ font_family: e.target.value || undefined })}
            className="h-8 flex-1 rounded border border-input bg-background px-1.5 text-xs"
            style={{ fontFamily: theme.font_family }}
          >
            <option value="">Par défaut</option>
            {FONT_CATEGORIES.map((cat) => (
              <optgroup key={cat} label={cat}>
                {FONTS.filter((f) => f.category === cat && f.value).map((f) => (
                  <option key={f.label} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-14 shrink-0 text-[11px] text-muted-foreground">Texte</span>
          <input
            type="color"
            value={theme.text_color ?? "#e8e8ec"}
            onChange={(e) => setTheme({ text_color: e.target.value })}
            className="h-8 w-10 cursor-pointer rounded border bg-transparent p-0.5"
          />
          {theme.text_color && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-[11px]"
              onClick={() => setTheme({ text_color: undefined })}
            >
              Auto
            </Button>
          )}
        </div>
      </div>

      {theme.background_type !== "none" && (
        <Button
          variant="ghost"
          size="sm"
          className="h-7 w-full text-[11px] text-muted-foreground"
          onClick={() => setTheme({ background_type: "none", background_value: undefined })}
        >
          Retirer le fond
        </Button>
      )}
    </>
  );
}

// ---------- Sommaire (colonne de gauche du lecteur) ----------

function SidebarPicker({
  theme,
  setTheme,
}: {
  theme: CourseTheme;
  setTheme: (patch: Partial<CourseTheme>) => void;
}) {
  const rows: { key: keyof CourseTheme; label: string; fallback: string }[] = [
    { key: "sidebar_bg", label: "Fond", fallback: "#111118" },
    { key: "sidebar_title_color", label: "Titres de module", fallback: "#8b8b99" },
    { key: "sidebar_text_color", label: "Leçons", fallback: "#c4c4d0" },
    { key: "sidebar_active_color", label: "Leçon active", fallback: "#8b5cf6" },
  ];

  return (
    <>
      {rows.map((r) => (
        <div key={r.key} className="flex items-center gap-2">
          <span className="flex-1 text-[11px] text-muted-foreground">{r.label}</span>
          <input
            type="color"
            value={(theme[r.key] as string) ?? r.fallback}
            onChange={(e) => setTheme({ [r.key]: e.target.value } as Partial<CourseTheme>)}
            className="h-7 w-10 cursor-pointer rounded border bg-transparent p-0.5"
          />
          {theme[r.key] && (
            <button
              type="button"
              onClick={() => setTheme({ [r.key]: undefined } as Partial<CourseTheme>)}
              className="text-xs text-muted-foreground hover:text-foreground"
              title="Valeur automatique"
            >
              ↺
            </button>
          )}
        </div>
      ))}

      <div className="space-y-1 border-t pt-2">
        <div className="flex justify-between text-[11px] text-muted-foreground">
          <span>Taille du texte</span>
          <span className="tabular-nums">{theme.sidebar_font_size ?? 14} px</span>
        </div>
        <input
          type="range"
          min={11}
          max={22}
          value={theme.sidebar_font_size ?? 14}
          onChange={(e) => setTheme({ sidebar_font_size: Number(e.target.value) })}
          className="h-1 w-full accent-[hsl(var(--brand-primary))]"
        />
      </div>

      {/* Aperçu du sommaire */}
      <div
        className="space-y-1 rounded-md border p-2"
        style={{
          background: theme.sidebar_bg,
          fontSize: theme.sidebar_font_size ?? 14,
        }}
      >
        <p
          className="text-[10px] font-semibold uppercase tracking-wider"
          style={{ color: theme.sidebar_title_color }}
        >
          Module 1 · Introduction
        </p>
        <p style={{ color: theme.sidebar_active_color, fontWeight: 600 }}>
          ● Leçon active
        </p>
        <p style={{ color: theme.sidebar_text_color }}>○ Autre leçon</p>
      </div>
    </>
  );
}

// ---------- Voix off ----------

function VoicePicker({
  voice,
  setVoice,
}: {
  voice: CourseVoiceSettings;
  setVoice: (patch: Partial<CourseVoiceSettings>) => void;
}) {
  const [testing, setTesting] = React.useState<string | null>(null);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const engine = voice.engine ?? "neural";
  const available = voicesForLang(voice.lang);

  async function testVoice(voiceId: string) {
    setTesting(voiceId);
    try {
      const res = await fetch("/api/ai/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          // La phrase d'essai est dite DANS la langue de la voix : une voix
          // arabe à qui l'on fait lire une phrase française prononce du
          // charabia, et l'aperçu ne prouve plus rien.
          text: PHRASE_APERCU[voice.lang] ?? PHRASE_APERCU.fr,
          lang: voice.lang,
          voice_id: voiceId,
          rate: voice.rate,
          pitch: voice.pitch,
        }),
      });
      if (!res.ok) throw new Error("Erreur TTS");
      const blob = await res.blob();
      audioRef.current?.pause();
      const audio = new Audio(URL.createObjectURL(blob));
      audioRef.current = audio;
      audio.onended = () => setTesting(null);
      await audio.play();
    } catch {
      setTesting(null);
      alert("Impossible de générer l'aperçu vocal (vérifiez la connexion réseau du serveur).");
    }
  }

  return (
    <>
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-muted-foreground">Proposer la voix off</span>
        <Switch checked={voice.enabled} onCheckedChange={(v) => setVoice({ enabled: v })} />
      </div>

      {!voice.enabled ? (
        <p className="text-[11px] text-muted-foreground">
          Aucun réglage de voix pour ce cours. Les blocs dont le bouton « Voix » est allumé
          restent lus, avec la voix par défaut.
        </p>
      ) : (
        <div className="space-y-3">
          {/* Moteur */}
          <div className="grid grid-cols-2 gap-1">
            {(
              [
                { key: "neural", label: "Neurale ✨", hint: "Voix humaines HD" },
                { key: "browser", label: "Navigateur", hint: "Hors ligne, basique" },
              ] as const
            ).map((e) => (
              <button
                key={e.key}
                type="button"
                onClick={() => setVoice({ engine: e.key })}
                className={cn(
                  "rounded-md border px-2 py-1.5 text-left transition-colors",
                  engine === e.key
                    ? "border-primary bg-primary/10"
                    : "hover:bg-secondary"
                )}
              >
                <span
                  className={cn(
                    "block text-[11px] font-semibold",
                    engine === e.key ? "text-primary" : "text-foreground"
                  )}
                >
                  {e.label}
                </span>
                <span className="block text-[10px] text-muted-foreground">{e.hint}</span>
              </button>
            ))}
          </div>

          {/* Langue — cinq langues, donc une grille plutôt qu'une rangée :
              cinq boutons côte à côte deviennent illisibles dans un panneau
              latéral, a fortiori sur mobile. */}
          <div className="grid grid-cols-3 gap-1">
            {VOICE_LANGS.map((l) => (
              <button
                key={l.code}
                type="button"
                onClick={() =>
                  setVoice({
                    lang: l.code,
                    voice_id: voixParDefaut(l.code),
                  })
                }
                className={cn(
                  "rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors",
                  voice.lang === l.code
                    ? "border-primary bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-secondary"
                )}
              >
                {l.flag} {l.label}
              </button>
            ))}
          </div>

          {/* Choix de la voix neurale */}
          {engine === "neural" && (
            <div className="space-y-1">
              <p className="text-[11px] font-medium text-muted-foreground">
                {available.length} voix neurales disponibles
              </p>
              <div className="max-h-56 space-y-1 overflow-y-auto pr-1">
                {available.map((v) => {
                  const selected = (voice.voice_id ?? DEFAULT_VOICE_ID) === v.id;
                  return (
                    <div
                      key={v.id}
                      className={cn(
                        "flex items-start gap-2 rounded-md border p-2 transition-colors",
                        selected ? "border-primary bg-primary/5" : "hover:bg-secondary/50"
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => setVoice({ voice_id: v.id })}
                        className="min-w-0 flex-1 text-left"
                      >
                        <span
                          className={cn(
                            "block text-xs font-semibold",
                            selected && "text-primary"
                          )}
                        >
                          {v.label}{" "}
                          <span className="font-normal text-muted-foreground">
                            · {v.gender === "F" ? "♀" : "♂"} {v.accent}
                          </span>
                        </span>
                        {/* La description est écrite dans la langue de la
                            voix : l'arabe doit s'afficher de droite à gauche,
                            sinon la ponctuation atterrit du mauvais côté. */}
                        <span
                          dir={LANGUES_RTL.includes(v.lang) ? "rtl" : "ltr"}
                          className="block text-[10px] leading-snug text-muted-foreground"
                        >
                          {v.description}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => testVoice(v.id)}
                        title="Écouter cette voix"
                        className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded hover:bg-secondary"
                      >
                        {testing === v.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5 text-muted-foreground" />
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Vitesse / hauteur */}
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-muted-foreground">
              <span>Vitesse</span>
              <span className="tabular-nums">{voice.rate.toFixed(2)}×</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={1.5}
              step={0.05}
              value={voice.rate}
              onChange={(e) => setVoice({ rate: Number(e.target.value) })}
              className="h-1 w-full accent-[hsl(var(--brand-primary))]"
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-muted-foreground">
              <span>Hauteur de voix</span>
              <span className="tabular-nums">{voice.pitch.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={1.5}
              step={0.05}
              value={voice.pitch}
              onChange={(e) => setVoice({ pitch: Number(e.target.value) })}
              className="h-1 w-full accent-[hsl(var(--brand-primary))]"
            />
          </div>

          <p className="rounded-md bg-secondary/60 p-2 text-[10px] leading-relaxed text-muted-foreground">
            Activez ensuite la voix <strong>bloc par bloc</strong> avec le bouton « Voix »
            de chaque bloc. L&apos;étudiant pourra seulement activer ou couper le son.
          </p>
        </div>
      )}
    </>
  );
}
