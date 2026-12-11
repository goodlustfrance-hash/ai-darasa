"use client";

import * as React from "react";
import { Reorder, useDragControls } from "framer-motion";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  BarChart3,
  Bold,
  CaseUpper,
  Check,
  CheckCircle2,
  Circle,
  Clapperboard,
  Code2,
  CodeSquare,
  Presentation,
  FileText,
  Quote as QuoteIcon,
  Rows3,
  Search,
  GripVertical,
  Heading1,
  HelpCircle,
  Image as ImageIcon,
  Italic,
  MonitorPlay,
  Palette,
  PenLine,
  Plus,
  Trash2,
  Type,
  Underline,
  Upload,
  Video,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ACCEPT_DIAPOS,
  HAUTEUR_DIAPOS_DEFAUT,
  PROPORTIONS_DIAPOS,
  formatDeFichier,
  natureDiapos,
  passeParUnTiers,
  proportionDiapos,
} from "@/lib/slides";
import { CadreDiapos } from "@/components/player/cadre-diapos";
import { Textarea } from "@/components/ui/textarea";
import { RichTextEditor } from "@/components/builder/rich-text-editor";
import {
  RegenererIA,
  RegenererImageIA,
  type CibleIA,
  type ContexteIA,
  type ResultatIA,
} from "@/components/builder/regenerer-ia";
import { contientBalisage, versHtml, versTextePlat } from "@/lib/texte-riche";
import { estExercice } from "@/lib/exercices";
import { FONTS, FONT_CATEGORIES } from "@/lib/fonts";
import { blockMarginStyle, blockStyleToCss } from "@/lib/block-style";
import { MAX_UPLOAD_BYTES, uploadFile, type UploadedFile } from "@/lib/media-upload";
import type {
  AccordionBlock,
  AccordionItem,
  BlockStyle,
  BlockType,
  CourseVoiceSettings,
  DiaporamaBlock,
  Diapositive,
  VideoBlock,
  KpiBlock,
  KpiItem,
  LessonBlock,
  QuizBlock,
  QuoteBlock,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { ARRONDIS, FORMATS_VIDEO, formatVideo, rayon, toutesLesImages } from "@/lib/medias-bloc";
import type { FormatVideo } from "@/lib/medias-bloc";
import { CadreVideo } from "@/components/player/cadre-video";
import {
  COLONNES_KPI,
  GRILLE_KPI,
  PICTOS_KPI,
  nouveauChiffre,
  nouveauVolet,
} from "@/lib/blocs-riches";
import { requeteRechercheMorte, serviceVideo, videoAffichable } from "@/lib/video";
import {
  MAX_DIAPOS,
  dureeEstimee,
  dureeLisible,
  nouvelleDiapositive,
  paroleDe,
  versDiapositives,
} from "@/lib/diaporama";
import { Diaporama } from "@/components/player/diaporama";

// ============================================================
// Éditeur de blocs drag & drop (leçon) — réorganisation à la
// souris via Framer Motion Reorder, édition inline par bloc.
// ============================================================

const BLOCK_PALETTE: { type: BlockType; label: string; icon: React.ElementType }[] = [
  { type: "heading", label: "Titre", icon: Heading1 },
  { type: "text", label: "Texte", icon: Type },
  { type: "image", label: "Image", icon: ImageIcon },
  { type: "video", label: "Vidéo", icon: Video },
  { type: "diaporama", label: "Diaporama commenté", icon: MonitorPlay },
  { type: "pdf", label: "PDF", icon: FileText },
  { type: "quiz", label: "Quiz", icon: HelpCircle },
  { type: "code", label: "Code", icon: Code2 },
  { type: "slides", label: "Diapositives", icon: Presentation },
  { type: "quote", label: "Citation", icon: QuoteIcon },
  { type: "accordion", label: "Accordéon", icon: Rows3 },
  { type: "kpi", label: "Chiffres / KPI", icon: BarChart3 },
  { type: "embed", label: "HTML / Iframe", icon: CodeSquare },
];

/**
 * Ce que l'IA sait refaire, bloc par bloc.
 *
 * Une vidéo, un PDF, un fichier importé ou du code n'y figurent pas : ce
 * sont des contenus que le formateur apporte, pas des textes à rédiger.
 * Proposer un bouton qui ne produirait rien serait une fausse promesse.
 */
const CIBLE_IA: Partial<Record<BlockType, CibleIA>> = {
  heading: "titre",
  text: "texte",
  quote: "citation",
  accordion: "accordeon",
  kpi: "chiffres",
  quiz: "quiz",
  diaporama: "diaporama",
};

/** Blocs dont le contenu peut être lu par la voix off. */
const VOICEABLE: BlockType[] = [
  "heading", "text", "quiz", "image", "quote", "accordion", "kpi",
];

function newBlock(type: BlockType): LessonBlock {
  const id = `blk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  switch (type) {
    case "heading":
      return { id, type, content: "Nouveau titre", level: 2 };
    case "text":
      return { id, type, content: "" };
    case "image":
      return { id, type, url: "", caption: "" };
    case "video":
      return { id, type, url: "", title: "" };
    case "pdf":
      return { id, type, url: "", title: "Document PDF" };
    case "slides":
      return { id, type, url: "", title: "Diapositives", format: "auto", proportion: "large" };
    case "code":
      return { id, type, language: "javascript", content: "// Votre code ici" };
    case "embed":
      return {
        id,
        type,
        title: "Contenu intégré",
        height: 400,
        html: `<!-- Collez ici votre iframe ou votre HTML/CSS/JS -->\n<div style="font-family:system-ui;text-align:center;padding:2rem">\n  <h2 style="color:#8b5cf6">Votre contenu interactif</h2>\n  <p>Remplacez ce code par le vôtre.</p>\n</div>`,
      };
    case "quote":
      return {
        id,
        type,
        content: "La phrase que vous voulez mettre en avant.",
        author: "",
        role: "",
      };
    case "accordion":
      return { id, type, items: [nouveauVolet(), nouveauVolet()], exclusif: true };
    case "diaporama":
      return {
        id,
        type,
        title: "L'essentiel en images",
        slides: [nouvelleDiapositive(), nouvelleDiapositive()],
      };
    case "kpi":
      return {
        id,
        type,
        columns: 2,
        items: [
          { id: `kpi-${Date.now()}-a`, icon: "👥", value: "10", suffix: "acteurs", label: "Acteurs par vol" },
          { id: `kpi-${Date.now()}-b`, icon: "⏱️", value: "50", suffix: "min", label: "Temps d'escale" },
        ],
      };
    case "quiz":
      return {
        id,
        type,
        title: "Quiz",
        questions: [
          {
            id: `q-${Date.now()}`,
            question: "Votre question ?",
            options: ["Option A", "Option B", "Option C"],
            correct_index: 0,
            explanation: "Explication de la bonne réponse.",
          },
        ],
      };
  }
}

export function BlockEditor({
  blocks,
  onChange,
  contexte,
  voix,
}: {
  blocks: LessonBlock[];
  onChange: (blocks: LessonBlock[]) => void;
  /**
   * Cours, module et leçon dont ces blocs font partie.
   *
   * Sans lui, aucune régénération n'est proposée : refaire un accordéon sans
   * savoir de quelle leçon il parle produirait des volets hors sujet.
   */
  contexte?: ContexteIA;
  /** Voix réglée sur le cours : l'aperçu d'un diaporama parle avec elle. */
  voix?: CourseVoiceSettings;
}) {
  function updateBlock(id: string, patch: Partial<LessonBlock>) {
    onChange(
      blocks.map((b) => (b.id === id ? ({ ...b, ...patch } as LessonBlock) : b))
    );
  }

  function removeBlock(id: string) {
    onChange(blocks.filter((b) => b.id !== id));
  }

  function addBlock(type: BlockType, index?: number) {
    const b = newBlock(type);
    if (index == null) onChange([...blocks, b]);
    else onChange([...blocks.slice(0, index), b, ...blocks.slice(index)]);
  }

  return (
    <div className="space-y-4">
      <Reorder.Group
        axis="y"
        values={blocks}
        onReorder={onChange}
        className="space-y-1"
      >
        {blocks.map((block, i) => (
          <React.Fragment key={block.id}>
            <EditableBlock
              block={block}
              contexte={contexte}
              voix={voix}
              exercice={block.type === "text" ? estExercice(blocks, i) : undefined}
              onUpdate={(patch) => updateBlock(block.id, patch)}
              onRemove={() => removeBlock(block.id)}
            />
            {/* Insertion rapide juste sous ce bloc */}
            <InsertDivider onInsert={(type) => addBlock(type, i + 1)} />
          </React.Fragment>
        ))}
      </Reorder.Group>

      {/* Palette d'insertion */}
      <div className="rounded-xl border-2 border-dashed p-4">
        <p className="mb-3 flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
          <Plus className="h-4 w-4" /> Ajouter un bloc
        </p>
        <div className="flex flex-wrap gap-2">
          {BLOCK_PALETTE.map((item) => (
            <Button
              key={item.type}
              variant="outline"
              size="sm"
              onClick={() => addBlock(item.type)}
            >
              <item.icon className="h-3.5 w-3.5" /> {item.label}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Séparateur discret qui déploie la palette pour insérer un bloc à cet endroit. */
function InsertDivider({ onInsert }: { onInsert: (type: BlockType) => void }) {
  const [open, setOpen] = React.useState(false);

  return (
    <div className="group/ins relative py-1">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex w-full items-center gap-2 opacity-0 transition-opacity focus:opacity-100 group-hover/ins:opacity-100"
          title="Insérer un bloc ici"
        >
          <span className="h-px flex-1 bg-primary/30" />
          <span className="flex items-center gap-1 rounded-full border border-primary/40 bg-background px-2 py-0.5 text-[11px] font-medium text-primary">
            <Plus className="h-3 w-3" /> Insérer un bloc
          </span>
          <span className="h-px flex-1 bg-primary/30" />
        </button>
      ) : (
        <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-primary/40 bg-primary/5 p-2">
          {BLOCK_PALETTE.map((item) => (
            <Button
              key={item.type}
              variant="outline"
              size="sm"
              className="h-7 bg-background px-2 text-[11px]"
              onClick={() => {
                onInsert(item.type);
                setOpen(false);
              }}
            >
              <item.icon className="h-3 w-3" /> {item.label}
            </Button>
          ))}
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto h-7 px-2 text-[11px] text-muted-foreground"
            onClick={() => setOpen(false)}
          >
            Annuler
          </Button>
        </div>
      )}
    </div>
  );
}

function EditableBlock({
  block,
  contexte,
  voix,
  exercice,
  onUpdate,
  onRemove,
}: {
  block: LessonBlock;
  contexte?: ContexteIA;
  voix?: CourseVoiceSettings;
  /**
   * Ce texte attend-il une réponse de l'apprenant ? Absent pour les blocs qui
   * ne sont pas du texte. Calculé par l'appelant : un texte placé sous un
   * titre « Exercice pratique » en est un sans que rien ne soit coché.
   */
  exercice?: boolean;
  onUpdate: (patch: Partial<LessonBlock>) => void;
  onRemove: () => void;
}) {
  const controls = useDragControls();
  const meta = BLOCK_PALETTE.find((p) => p.type === block.type);
  const [showStyle, setShowStyle] = React.useState(false);
  const canSpeak = VOICEABLE.includes(block.type);
  const cibleIA = CIBLE_IA[block.type];

  /**
   * Ce que le bloc devient une fois l'IA passée.
   *
   * Chaque type a sa façon de recevoir le résultat : un texte devient du HTML
   * enrichi ET du texte plat pour la voix off, un accordéon devient des
   * volets, des chiffres deviennent des cartes. Une réponse vide ne touche à
   * rien — mieux vaut garder l'ancien contenu qu'un bloc effacé.
   */
  function appliquerIA(r: ResultatIA) {
    switch (block.type) {
      case "heading": {
        if (!r.texte) return;
        // Le HTML est effacé avec le texte : un titre refait ne doit pas
        // garder la mise en forme mot à mot de l'ancien.
        onUpdate({ content: r.texte, html: undefined } as Partial<LessonBlock>);
        return;
      }
      case "text": {
        if (!r.texte) return;
        onUpdate(
          (contientBalisage(r.texte)
            ? { content: versTextePlat(r.texte), html: versHtml(r.texte) }
            : { content: r.texte, html: undefined }) as Partial<LessonBlock>
        );
        return;
      }
      case "quote": {
        if (!r.citation?.texte) return;
        onUpdate({
          content: r.citation.texte,
          author: r.citation.auteur ?? "",
          role: r.citation.role ?? "",
        } as Partial<LessonBlock>);
        return;
      }
      case "accordion": {
        if (!r.accordeon?.length) return;
        onUpdate({
          items: r.accordeon.map((v, i) => ({
            id: `vol-${Date.now()}-${i}`,
            title: v.titre,
            content: versHtml(v.contenu),
          })),
        } as Partial<LessonBlock>);
        return;
      }
      case "kpi": {
        if (!r.chiffres?.length) return;
        onUpdate({
          columns: r.chiffres.length >= 4 ? 4 : r.chiffres.length === 3 ? 3 : 2,
          items: r.chiffres.map((c, i) => ({
            id: `kpi-${Date.now()}-${i}`,
            icon: c.icone,
            value: c.valeur,
            suffix: c.unite,
            label: c.libelle,
          })),
        } as Partial<LessonBlock>);
        return;
      }
      case "diaporama": {
        if (!r.diaporama?.length) return;
        // Les images déjà posées sont conservées, diapositive par
        // diapositive : refaire le commentaire ne doit pas coûter au
        // formateur les illustrations qu'il avait choisies.
        const anciennes = block.slides;
        onUpdate({
          slides: versDiapositives(r.diaporama).map((d, i) => ({
            ...d,
            ...(anciennes[i]?.image ? { image: anciennes[i].image } : {}),
          })),
        } as Partial<LessonBlock>);
        return;
      }
      case "quiz": {
        if (!r.quiz?.length) return;
        onUpdate({
          questions: r.quiz.map((q, i) => ({
            id: `q-${Date.now()}-${i}`,
            question: q.question,
            options: q.options,
            correct_index: q.correct_index,
            explanation: q.explanation,
          })),
        } as Partial<LessonBlock>);
        return;
      }
      default:
        return;
    }
  }

  /** Le contenu actuel, tel que l'IA doit le lire pour le remplacer. */
  function contenuActuel(): string {
    switch (block.type) {
      case "heading":
      case "text":
        return block.content;
      case "quote":
        return [block.content, block.author, block.role].filter(Boolean).join(" — ");
      case "accordion":
        return block.items.map((v) => `${v.title} : ${v.content}`).join("\n");
      case "kpi":
        return block.items.map((c) => `${c.value} ${c.suffix ?? ""} — ${c.label}`).join("\n");
      case "quiz":
        return block.questions.map((q) => q.question).join("\n");
      case "diaporama":
        return block.slides
          .map((d, i) => `Diapositive ${i + 1} — ${d.title}\n${d.points.join(" · ")}\n${d.narration}`)
          .join("\n\n");
      default:
        return "";
    }
  }

  return (
    <Reorder.Item
      value={block}
      dragListener={false}
      dragControls={controls}
      className="glass group relative rounded-xl border p-4"
      style={blockMarginStyle(block.style)}
      whileDrag={{ scale: 1.02, boxShadow: "0 16px 40px -12px rgba(0,0,0,0.4)" }}
    >
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onPointerDown={(e) => controls.start(e)}
          className="cursor-grab touch-none rounded p-1 text-muted-foreground hover:bg-secondary active:cursor-grabbing"
          aria-label="Réorganiser"
        >
          <GripVertical className="h-4 w-4" />
        </button>
        {meta && (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <meta.icon className="h-3.5 w-3.5 text-primary" /> {meta.label}
          </span>
        )}

        <div className="ml-auto flex items-center gap-1">
          {exercice !== undefined && (
            <Button
              variant="ghost"
              size="sm"
              aria-pressed={exercice}
              className={cn(
                "h-7 gap-1.5 px-2 text-xs",
                exercice
                  ? "bg-primary/10 text-primary hover:bg-primary/15"
                  : "text-muted-foreground"
              )}
              // Le choix est ÉCRIT dans les deux sens : décocher un exercice
              // reconnu à son titre doit tenir, et pas seulement cocher.
              onClick={() => onUpdate({ exercice: !exercice } as Partial<LessonBlock>)}
              title={
                exercice
                  ? "Exercice : l'apprenant écrit sa réponse sous ce texte et vous l'envoie. Cliquez pour en refaire un texte ordinaire."
                  : "Faire de ce texte un exercice : l'apprenant écrira sa réponse dessous et vous l'enverra pour correction."
              }
            >
              <PenLine className="h-3.5 w-3.5" />
              {exercice ? "Exercice ON" : "Exercice"}
            </Button>
          )}
          {canSpeak && (
            <Button
              variant="ghost"
              size="sm"
              className={cn(
                "h-7 gap-1.5 px-2 text-xs",
                block.voice
                  ? "bg-primary/10 text-primary hover:bg-primary/15"
                  : "text-muted-foreground"
              )}
              onClick={() => onUpdate({ voice: !block.voice } as Partial<LessonBlock>)}
              title={
                block.voice
                  ? "Voix off activée sur ce bloc — cliquez pour désactiver"
                  : "Activer la voix off sur ce bloc"
              }
            >
              {block.voice ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              {block.voice ? "Voix ON" : "Voix"}
            </Button>
          )}
          {/* Régénérer : seulement pour ce que l'IA sait réellement refaire,
              et seulement quand on sait de quelle leçon il s'agit. */}
          {cibleIA && contexte && (
            <RegenererIA
              cible={cibleIA}
              contexte={contexte}
              actuel={contenuActuel()}
              onResultat={appliquerIA}
            />
          )}
          <Button
            variant="ghost"
            size="sm"
            className={cn(
              "h-7 gap-1.5 px-2 text-xs",
              showStyle ? "bg-secondary" : "text-muted-foreground"
            )}
            onClick={() => setShowStyle((v) => !v)}
            title="Mise en forme"
          >
            <Palette className="h-3.5 w-3.5" /> Style
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={onRemove}
            aria-label="Supprimer le bloc"
          >
            <Trash2 className="h-3.5 w-3.5 text-destructive" />
          </Button>
        </div>
      </div>

      {showStyle && (
        <StyleToolbar
          style={block.style}
          onChange={(style) => onUpdate({ style } as Partial<LessonBlock>)}
        />
      )}

      {/* Wrapper qui applique le fond + couleur définis dans StyleToolbar */}
      <div style={blockStyleToCss(block.style)}>
        <BlockFields block={block} onUpdate={onUpdate} voix={voix} />
      </div>
    </Reorder.Item>
  );
}

// ============================================================
// Barre de mise en forme d'un bloc
// ============================================================

const TEXT_COLORS = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#06b6d4", "#3b82f6", "#8b5cf6", "#ec4899", "#64748b", "#000000", "#ffffff"];

function StyleToolbar({
  style,
  onChange,
}: {
  style?: BlockStyle;
  onChange: (style: BlockStyle) => void;
}) {
  const s = style ?? {};
  const set = (patch: Partial<BlockStyle>) => onChange({ ...s, ...patch });

  const toggles = [
    { key: "bold" as const, icon: Bold, label: "Gras" },
    { key: "italic" as const, icon: Italic, label: "Italique" },
    { key: "underline" as const, icon: Underline, label: "Souligné" },
    { key: "uppercase" as const, icon: CaseUpper, label: "MAJUSCULES" },
  ];
  const aligns = [
    { key: "left" as const, icon: AlignLeft, label: "Gauche" },
    { key: "center" as const, icon: AlignCenter, label: "Centré" },
    { key: "right" as const, icon: AlignRight, label: "Droite" },
  ];

  return (
    <div className="mb-3 flex flex-wrap items-center gap-3 rounded-lg border bg-secondary/40 p-2.5">
      {/* Gras / italique / souligné / majuscules */}
      <div className="flex gap-0.5">
        {toggles.map((t) => (
          <button
            key={t.key}
            type="button"
            title={t.label}
            onClick={() => set({ [t.key]: !s[t.key] } as Partial<BlockStyle>)}
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded transition-colors",
              s[t.key] ? "bg-primary text-primary-foreground" : "hover:bg-background"
            )}
          >
            <t.icon className="h-3.5 w-3.5" />
          </button>
        ))}
      </div>

      {/* Alignement */}
      <div className="flex gap-0.5 border-l pl-3">
        {aligns.map((a) => (
          <button
            key={a.key}
            type="button"
            title={a.label}
            onClick={() => set({ align: s.align === a.key ? undefined : a.key })}
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded transition-colors",
              s.align === a.key ? "bg-primary text-primary-foreground" : "hover:bg-background"
            )}
          >
            <a.icon className="h-3.5 w-3.5" />
          </button>
        ))}
      </div>

      {/* Police du bloc entier */}
      <div className="flex items-center gap-2 border-l pl-3">
        <span className="text-xs text-muted-foreground">Police</span>
        <select
          value={s.fontFamily ?? ""}
          onChange={(e) => set({ fontFamily: e.target.value || undefined })}
          className="h-7 max-w-[150px] rounded border border-input bg-background px-1.5 text-xs"
          style={{ fontFamily: s.fontFamily }}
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

      {/* Taille */}
      <div className="flex items-center gap-2 border-l pl-3">
        <span className="text-xs text-muted-foreground">Taille</span>
        <input
          type="range"
          min={12}
          max={56}
          step={1}
          value={s.fontSize ?? 16}
          onChange={(e) => set({ fontSize: Number(e.target.value) })}
          className="h-1 w-24 accent-[hsl(var(--brand-primary))]"
        />
        <span className="w-9 text-xs tabular-nums text-muted-foreground">
          {s.fontSize ?? 16}px
        </span>
        {s.fontSize && (
          <button
            type="button"
            onClick={() => set({ fontSize: undefined })}
            className="text-xs text-muted-foreground hover:text-foreground"
            title="Taille par défaut"
          >
            ↺
          </button>
        )}
      </div>

      {/* Couleur du texte */}
      <div className="flex items-center gap-1.5 border-l pl-3">
        <span className="text-xs text-muted-foreground">Texte</span>
        {TEXT_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            title={c}
            onClick={() => set({ color: s.color === c ? undefined : c })}
            style={{ background: c }}
            className={cn(
              "h-5 w-5 rounded-full border transition-transform hover:scale-110",
              s.color === c && "ring-2 ring-primary ring-offset-1 ring-offset-background"
            )}
          />
        ))}
        <input
          type="color"
          value={s.color ?? "#000000"}
          onChange={(e) => set({ color: e.target.value })}
          className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
          title="Couleur personnalisée"
        />
      </div>

      {/* Fond du bloc */}
      <div className="flex items-center gap-1.5 border-l pl-3">
        <span className="text-xs text-muted-foreground">Fond</span>
        <input
          type="color"
          value={s.bgColor && s.bgColor !== "transparent" ? s.bgColor : "#f1f5f9"}
          onChange={(e) => set({ bgColor: e.target.value })}
          className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
          title="Couleur de fond du bloc"
        />
        {s.bgColor && s.bgColor !== "transparent" && (
          <button
            type="button"
            onClick={() => set({ bgColor: undefined })}
            className="text-xs text-muted-foreground hover:text-foreground"
            title="Retirer le fond"
          >
            ↺
          </button>
        )}
      </div>

      {/* Largeur max du bloc */}
      <div className="flex items-center gap-2 border-l pl-3">
        <span className="text-xs text-muted-foreground">Largeur</span>
        <input
          type="range"
          min={200}
          max={1400}
          step={20}
          value={s.maxWidth ?? 1400}
          onChange={(e) => {
            const v = Number(e.target.value);
            set({ maxWidth: v >= 1400 ? undefined : v });
          }}
          className="h-1 w-24 accent-[hsl(var(--brand-primary))]"
        />
        <span className="w-14 text-xs tabular-nums text-muted-foreground">
          {s.maxWidth ? `${s.maxWidth}px` : "100%"}
        </span>
        {s.maxWidth && (
          <button
            type="button"
            onClick={() => set({ maxWidth: undefined })}
            className="text-xs text-muted-foreground hover:text-foreground"
            title="Largeur pleine"
          >
            ↺
          </button>
        )}
      </div>

      {/* Marges (position du bloc) */}
      <div className="flex items-center gap-2 border-l pl-3">
        <span className="text-xs text-muted-foreground">Marges</span>
        {(
          [
            { key: "marginTop" as const, label: "↑" },
            { key: "marginBottom" as const, label: "↓" },
            { key: "marginLeft" as const, label: "←" },
            { key: "marginRight" as const, label: "→" },
          ] as { key: keyof BlockStyle & `margin${string}`; label: string }[]
        ).map(({ key, label }) => (
          <label key={key} className="flex items-center gap-1" title={key}>
            <span className="text-[10px] text-muted-foreground">{label}</span>
            <input
              type="number"
              min={-300}
              max={300}
              step={4}
              value={(s[key] as number | undefined) ?? 0}
              onChange={(e) => {
                const v = Number(e.target.value);
                set({ [key]: v === 0 ? undefined : v });
              }}
              className="h-6 w-14 rounded border border-input bg-background px-1 text-center text-xs tabular-nums"
            />
          </label>
        ))}
        {(s.marginTop || s.marginRight || s.marginBottom || s.marginLeft) && (
          <button
            type="button"
            onClick={() => set({ marginTop: undefined, marginRight: undefined, marginBottom: undefined, marginLeft: undefined })}
            className="text-xs text-muted-foreground hover:text-foreground"
            title="Réinitialiser les marges"
          >
            ↺
          </button>
        )}
      </div>
    </div>
  );
}

/** Langages proposés pour un bloc de code. */
const LANGAGES = [
  { value: "", label: "Texte brut" },
  { value: "javascript", label: "JavaScript" },
  { value: "typescript", label: "TypeScript" },
  { value: "python", label: "Python" },
  { value: "java", label: "Java" },
  { value: "csharp", label: "C#" },
  { value: "cpp", label: "C / C++" },
  { value: "php", label: "PHP" },
  { value: "ruby", label: "Ruby" },
  { value: "go", label: "Go" },
  { value: "rust", label: "Rust" },
  { value: "swift", label: "Swift" },
  { value: "kotlin", label: "Kotlin" },
  { value: "sql", label: "SQL" },
  { value: "html", label: "HTML" },
  { value: "css", label: "CSS" },
  { value: "json", label: "JSON" },
  { value: "yaml", label: "YAML" },
  { value: "bash", label: "Shell / Bash" },
  { value: "r", label: "R" },
] as const;

/**
 * Transforme un lien en iframe prête à l'emploi.
 * YouTube et Vimeo demandent leur URL d'intégration : l'adresse de la page
 * refuse d'être affichée dans un cadre.
 */
function iframeDepuisLien(lien: string, hauteur: number): string {
  const url = lien.trim();
  let src = url;

  const youtube = /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([\w-]{11})/.exec(url);
  if (youtube) src = `https://www.youtube.com/embed/${youtube[1]}`;

  const vimeo = /vimeo\.com\/(?:video\/)?(\d+)/.exec(url);
  if (vimeo) src = `https://player.vimeo.com/video/${vimeo[1]}`;

  const escape = src.replace(/"/g, "&quot;");
  return `<iframe src="${escape}" width="100%" height="${hauteur}" style="border:0;border-radius:12px" allowfullscreen loading="lazy"></iframe>`;
}


/**
 * Choix de l'arrondi d'un média.
 *
 * Un réglage par bloc et non un réglage global : dans un même cours, une
 * photo pleine largeur et une vignette de profil n'appellent pas le même
 * traitement. Les valeurs sont nommées plutôt que chiffrées — « Prononcé »
 * se choisit d'un coup d'œil, « 24 px » demande de l'essayer.
 */
function ChoixArrondi({
  valeur,
  onChange,
}: {
  valeur: number | undefined;
  onChange: (v: number) => void;
}) {
  const actuel = rayon(valeur);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="mr-1 text-xs text-muted-foreground">Coins</span>
      {ARRONDIS.map((a) => (
        <button
          key={a.valeur}
          type="button"
          onClick={() => onChange(a.valeur)}
          aria-pressed={actuel === a.valeur}
          className={cn(
            "flex items-center gap-1.5 border px-2 py-1 text-xs transition-colors",
            actuel === a.valeur
              ? "border-primary bg-primary/10 font-medium text-primary"
              : "text-muted-foreground hover:bg-secondary"
          )}
          style={{ borderRadius: Math.min(a.valeur, 10) }}
        >
          <span
            aria-hidden
            className="h-3 w-3 border border-current"
            style={{ borderRadius: Math.min(a.valeur, 6) }}
          />
          {a.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Forme du cadre d'une vidéo, et la vidéo telle que l'apprenant la verra.
 *
 * Les deux vont ensemble : un format se choisit en le voyant. L'aperçu est le
 * composant du lecteur lui-même — pas une vignette à part, qui montrait une
 * vidéo verticale minuscule entre deux bandes noires quel que soit le réglage.
 *
 * Tant que le formateur n'a rien choisi, un fichier importé dit lui-même sa
 * forme : le bouton correspondant s'allume, et un mot l'explique.
 */
function FormatEtApercuVideo({
  block,
  onUpdate,
}: {
  block: Extract<LessonBlock, { type: "video" }>;
  onUpdate: (patch: Partial<LessonBlock>) => void;
}) {
  const [detecte, setDetecte] = React.useState<FormatVideo | null>(null);
  React.useEffect(() => setDetecte(null), [block.url]);

  const actuel = formatVideo(block.format ?? detecte).id;
  const reconnu = !block.format && detecte !== null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-xs text-muted-foreground">Format</span>
        {FORMATS_VIDEO.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => onUpdate({ format: f.id })}
            aria-pressed={actuel === f.id}
            className={cn(
              "flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs transition-colors",
              actuel === f.id
                ? "border-primary bg-primary/10 font-medium text-primary"
                : "text-muted-foreground hover:bg-secondary"
            )}
          >
            {/* La forme du cadre, en petit : elle se lit avant le mot. */}
            <span className="flex h-4 w-4 items-center justify-center" aria-hidden>
              <span
                className="rounded-[2px] border border-current"
                style={
                  f.l >= f.h
                    ? { width: 16, height: Math.round((16 * f.h) / f.l) }
                    : { height: 16, width: Math.round((16 * f.l) / f.h) }
                }
              />
            </span>
            <span>{f.label}</span>
            <span className="tabular-nums opacity-70" data-no-translate>
              {f.ratio}
            </span>
          </button>
        ))}
      </div>
      {reconnu && (
        <p className="text-xs text-muted-foreground">
          Format reconnu d&apos;après la vidéo. Choisissez-en un autre pour l&apos;imposer.
        </p>
      )}
      <CadreVideo block={block} onFormatDetecte={setDetecte} />
    </div>
  );
}

function BlockFields({
  block,
  onUpdate,
  voix,
}: {
  block: LessonBlock;
  onUpdate: (patch: Partial<LessonBlock>) => void;
  voix?: CourseVoiceSettings;
}) {
  // Déclaré ici et non dans la branche « embed » : un hook appelé dans un
  // seul cas d'un switch changerait d'ordre selon le type de bloc.
  const [lienIntegre, setLienIntegre] = React.useState("");

  switch (block.type) {
    case "heading":
      return (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <select
              value={block.level}
              onChange={(e) => onUpdate({ level: Number(e.target.value) as 1 | 2 | 3 })}
              className="h-8 rounded-md border border-input bg-transparent px-2 text-xs"
            >
              <option value={1}>H1</option>
              <option value={2}>H2</option>
              <option value={3}>H3</option>
            </select>
            <span className="text-[11px] text-muted-foreground">
              Sélectionnez des lettres pour les styliser individuellement
            </span>
          </div>
          <RichTextEditor
            html={block.html}
            plainText={block.content}
            singleLine
            minHeight={44}
            placeholder="Titre de section"
            onChange={({ html, content }) => onUpdate({ html, content })}
            className={cn(block.level === 1 ? "text-lg" : "text-base")}
          />
        </div>
      );
    case "text":
      return (
        <RichTextEditor
          html={block.html}
          plainText={block.content}
          placeholder="Rédigez votre contenu…"
          onChange={({ html, content }) => onUpdate({ html, content })}
        />
      );
    case "image": {
      const autres = block.autres ?? [];
      return (
        <div className="space-y-2">
          <div className="flex gap-2">
            <Input
              value={block.url}
              onChange={(e) => onUpdate({ url: e.target.value })}
              placeholder="URL de l'image (https://…)"
            />
            <UploadButton
              accept="image/*"
              label="Importer"
              onFile={(dataUrl) => onUpdate({ url: dataUrl })}
            />
            <RegenererImageIA
              urlActuelle={block.url || undefined}
              legende={block.caption}
              onImage={(dataUrl) => onUpdate({ url: dataUrl })}
            />
          </div>
          <Input
            value={block.caption ?? ""}
            onChange={(e) => onUpdate({ caption: e.target.value })}
            placeholder="Légende (optionnel)"
          />

          {/* Images voisines.
              Elles partagent la ligne à parts égales. Passé trois ou quatre,
              chacune devient trop petite pour montrer quoi que ce soit : on
              ne l'interdit pas, mais on le dit. */}
          {autres.map((autre, i) => (
            <div key={i} className="space-y-2 rounded-lg border border-dashed p-2">
              <div className="flex items-center gap-2">
                <span className="shrink-0 text-xs text-muted-foreground">
                  Image {i + 2}
                </span>
                <Input
                  value={autre.url}
                  onChange={(e) => {
                    const copie = [...autres];
                    copie[i] = { ...copie[i], url: e.target.value };
                    onUpdate({ autres: copie });
                  }}
                  placeholder="URL de l'image"
                />
                <UploadButton
                  accept="image/*"
                  label="Importer"
                  onFile={(dataUrl) => {
                    const copie = [...autres];
                    copie[i] = { ...copie[i], url: dataUrl };
                    onUpdate({ autres: copie });
                  }}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Retirer l'image ${i + 2}`}
                  onClick={() => onUpdate({ autres: autres.filter((_, j) => j !== i) })}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
              <Input
                value={autre.caption ?? ""}
                onChange={(e) => {
                  const copie = [...autres];
                  copie[i] = { ...copie[i], caption: e.target.value };
                  onUpdate({ autres: copie });
                }}
                placeholder="Légende (optionnel)"
              />
            </div>
          ))}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onUpdate({ autres: [...autres, { url: "" }] })}
            >
              <Plus className="h-3.5 w-3.5" /> Ajouter une image à côté
            </Button>
            {autres.length >= 3 && (
              <span className="text-xs text-muted-foreground">
                {autres.length + 1} images sur la ligne — au-delà, chacune devient
                difficile à lire.
              </span>
            )}
          </div>

          <ChoixArrondi valeur={block.arrondi} onChange={(arrondi) => onUpdate({ arrondi })} />

          {toutesLesImages(block).some((i) => i.url) && (
            <div className="flex flex-wrap gap-2">
              {toutesLesImages(block)
                .filter((i) => i.url)
                .map((img, i) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={i}
                    src={img.url}
                    alt={img.caption ?? ""}
                    className="max-h-32 min-w-0 flex-1 border object-cover"
                    style={{ borderRadius: rayon(block.arrondi) }}
                  />
                ))}
            </div>
          )}
        </div>
      );
    }
    case "video":
      return (
        <div className="space-y-2">
          <div className="flex gap-2">
            <Input
              value={block.url}
              onChange={(e) => onUpdate({ url: e.target.value })}
              placeholder="Lien de partage YouTube, Vimeo, FlexClip, Loom… ou fichier vidéo"
            />
            <UploadButton
              accept="video/*"
              label="Importer"
              onFile={(url, fichier) =>
                onUpdate({ url, title: block.title || fichier.name.replace(/\.[^.]+$/, "") })
              }
            />
          </div>
          <Input
            value={block.title ?? ""}
            onChange={(e) => onUpdate({ title: e.target.value })}
            placeholder="Titre affiché au-dessus de la vidéo (optionnel)"
          />

          {!videoAffichable(block.url) && <VideoAChoisir block={block} onUpdate={onUpdate} />}

          <ClipIA
            suggestion={(
              requeteRechercheMorte(block.url) ||
              (block.title ?? "").replace(/^(À choisir|Vidéo)\s*—\s*/i, "")
            ).trim()}
            onClip={(url, titre) => onUpdate({ url, title: titre || block.title })}
          />

          {/* Le service reconnu est nommé.
              Coller un lien et ne rien voir ensuite ne dit pas si l'adresse
              est mauvaise ou si le service n'est pas géré. */}
          {videoAffichable(block.url) && (
            <p className="text-xs text-muted-foreground">
              {serviceVideo(block.url)
                ? `Reconnu : ${serviceVideo(block.url)} — le lien de partage est converti en lien d'affichage.`
                : "Service non reconnu : le lien sera affiché tel quel. Si le cadre reste vide, c'est que le service refuse d'être intégré — cherchez son lien « Intégrer » ou « Embed »."}
            </p>
          )}

          <ChoixArrondi valeur={block.arrondi} onChange={(arrondi) => onUpdate({ arrondi })} />

          <MediaConfirmation url={block.url} kind="video" sansApercu />

          {videoAffichable(block.url) && <FormatEtApercuVideo block={block} onUpdate={onUpdate} />}
        </div>
      );
    case "pdf":
      return (
        <div className="space-y-2">
          <div className="flex gap-2">
            <Input
              value={block.url}
              onChange={(e) => onUpdate({ url: e.target.value })}
              placeholder="URL du document PDF"
            />
            <UploadButton
              accept=".pdf"
              label="Importer"
              onFile={(url, fichier) =>
                onUpdate({ url, title: block.title || fichier.name })
              }
            />
          </div>
          <Input
            value={block.title ?? ""}
            onChange={(e) => onUpdate({ title: e.target.value })}
            placeholder="Titre du document"
          />
          <MediaConfirmation url={block.url} kind="pdf" />
        </div>
      );
    case "slides":
      return (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <Input
              value={block.url}
              onChange={(e) => onUpdate({ url: e.target.value })}
              placeholder="Lien Google Slides, Canva, PDF… ou importez un fichier"
              className="min-w-[14rem] flex-1"
            />
            <UploadButton
              accept={ACCEPT_DIAPOS}
              label="Importer"
              onFile={(url, fichier) =>
                // Le format est fixé ici plutôt que deviné plus tard : c'est
                // le seul moment où l'on tient le VRAI nom du fichier. Une
                // fois importé, il ne reste que son adresse, et un support
                // dont l'adresse ne dit pas la nature s'afficherait de
                // travers — un PowerPoint dans un cadre vide, un PDF sous la
                // barre d'outils du navigateur.
                onUpdate({
                  url,
                  title: block.title || fichier.name,
                  format: formatDeFichier(fichier.name),
                })
              }
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={block.title ?? ""}
              onChange={(e) => onUpdate({ title: e.target.value })}
              placeholder="Titre du support"
              className="min-w-[10rem] flex-1"
            />
            {/* « Auto » convient presque toujours. Le choix manuel sert au
                lien qui ne dit pas son format — une adresse de partage sans
                extension, par exemple. */}
            <select
              value={block.format ?? "auto"}
              onChange={(e) => onUpdate({ format: e.target.value as "auto" | "pdf" | "office" | "web" })}
              className="h-9 rounded-md border bg-background px-2 text-sm"
            >
              <option value="auto">Auto</option>
              <option value="pdf">PDF</option>
              <option value="office">PowerPoint</option>
              <option value="web">Page web</option>
            </select>
          </div>

          {/* La forme du cadre. Une diapositive a une forme, pas une hauteur :
              dans un cadre trop haut ou trop large, la visionneuse comble le
              reste de noir. « Hauteur libre » reste là pour une page ou un
              document qui se fait défiler. */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs text-muted-foreground">Cadre</span>
            {PROPORTIONS_DIAPOS.map((f) => {
              const actif = proportionDiapos(block) === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onUpdate({ proportion: f.id })}
                  aria-pressed={actif}
                  className={cn(
                    "flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs transition-colors",
                    actif
                      ? "border-primary bg-primary/10 font-medium text-primary"
                      : "text-muted-foreground hover:bg-secondary"
                  )}
                >
                  <span className="flex h-4 w-4 items-center justify-center" aria-hidden>
                    <span
                      className="rounded-[2px] border border-current"
                      style={
                        f.l >= f.h
                          ? { width: 16, height: Math.round((16 * f.h) / f.l) }
                          : { height: 16, width: Math.round((16 * f.l) / f.h) }
                      }
                    />
                  </span>
                  <span>{f.label}</span>
                  <span className="tabular-nums opacity-70" data-no-translate>
                    {f.ratio}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => onUpdate({ proportion: "libre" })}
              aria-pressed={proportionDiapos(block) === "libre"}
              className={cn(
                "rounded-md border px-2 py-1 text-xs transition-colors",
                proportionDiapos(block) === "libre"
                  ? "border-primary bg-primary/10 font-medium text-primary"
                  : "text-muted-foreground hover:bg-secondary"
              )}
            >
              Hauteur libre
            </button>
            <span className="ml-auto text-xs text-muted-foreground">
              {natureDiapos(block.url, block.format ?? "auto")}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor={`largeur-${block.id}`} className="text-xs text-muted-foreground">
              Largeur maximale
            </label>
            <Input
              id={`largeur-${block.id}`}
              type="number"
              min={200}
              max={2560}
              step={10}
              placeholder="100%"
              value={block.width ?? ""}
              onChange={(e) => onUpdate({ width: e.target.value ? Number(e.target.value) : undefined })}
              className="w-24"
            />
            {proportionDiapos(block) === "libre" && (
              <>
                <label htmlFor={`hauteur-${block.id}`} className="text-xs text-muted-foreground">
                  Hauteur
                </label>
                <Input
                  id={`hauteur-${block.id}`}
                  type="number"
                  min={240}
                  max={1400}
                  step={20}
                  value={block.height ?? HAUTEUR_DIAPOS_DEFAUT}
                  onChange={(e) =>
                    onUpdate({ height: Number(e.target.value) || HAUTEUR_DIAPOS_DEFAUT })
                  }
                  className="w-24"
                />
              </>
            )}
            <span className="text-xs text-muted-foreground" data-no-translate>
              px
            </span>
            {!block.width && (
              <span className="text-xs text-muted-foreground">
                Vide : toute la largeur de la leçon.
              </span>
            )}
          </div>

          {passeParUnTiers(block.url, block.format ?? "auto") && (
            /* Un .pptx ne s'ouvre pas dans un navigateur : c'est Microsoft qui
               le rend, depuis ses propres serveurs, après être allé CHERCHER
               le fichier. Cette dépendance échoue de plusieurs façons — fichier
               réenregistré par un autre logiciel, adresse injoignable, service
               qui refuse — et elle échoue toujours de la même manière : un
               cadre vide, sans message.
               D'où ce panneau, qui ne se contente pas d'avertir : il donne la
               marche à suivre pour s'en passer. */
            <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-start text-xs text-amber-900">
              <p className="font-semibold">Ce format dépend d’un service extérieur</p>
              <p>
                Un PowerPoint ne s’ouvre pas tout seul dans un navigateur : c’est Microsoft
                qui le convertit, après avoir téléchargé le fichier depuis votre site. S’il
                refuse — fichier réenregistré par un autre logiciel, service indisponible —
                le cadre reste vide, sans expliquer pourquoi.
              </p>
              <p className="font-semibold">Le PDF est plus sûr</p>
              <ul className="ml-4 list-disc space-y-0.5">
                <li>il s’affiche partout, sans dépendre de personne ;</li>
                <li>il fonctionne hors ligne, dans vos exports HTML et SCORM ;</li>
                <li>il s’ouvre plus vite pour l’étudiant.</li>
              </ul>
              <p>
                Dans PowerPoint : <strong>Fichier → Enregistrer sous → PDF</strong>, puis
                réimportez le PDF ici. Seules les animations sont perdues.
              </p>
            </div>
          )}

          {/* Le cadre du lecteur lui-même, titre compris : le panneau
              « Style » et le réglage « Cadre » se jugent sans quitter
              l'éditeur. */}
          {block.url && <CadreDiapos block={block} />}
        </div>
      );
    case "code":
      return (
        <div className="space-y-2">
          {/* Le langage se saisissait à la main, au risque d'une faute de
              frappe qui privait le bloc de sa coloration. */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={LANGAGES.some((l) => l.value === block.language) ? block.language : "__autre"}
              onChange={(e) =>
                onUpdate({ language: e.target.value === "__autre" ? "" : e.target.value })
              }
              className="h-9 rounded-md border border-input bg-background px-2 text-xs"
            >
              {LANGAGES.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
              <option value="__autre">Autre…</option>
            </select>
            {!LANGAGES.some((l) => l.value === block.language) && (
              <Input
                value={block.language}
                onChange={(e) => onUpdate({ language: e.target.value })}
                placeholder="Nom du langage"
                className="h-9 max-w-[180px] font-mono text-xs"
              />
            )}
          </div>
          <Textarea
            value={block.content}
            onChange={(e) => onUpdate({ content: e.target.value })}
            rows={6}
            className="font-mono text-xs"
            spellCheck={false}
          />
        </div>
      );
    case "embed":
      return (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <Input
              value={block.title ?? ""}
              onChange={(e) => onUpdate({ title: e.target.value })}
              placeholder="Titre du contenu intégré"
              className="max-w-[200px]"
            />
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Largeur</span>
              <Input
                type="number"
                min={200}
                max={2560}
                step={10}
                placeholder="100%"
                value={block.width ?? ""}
                onChange={(e) => onUpdate({ width: e.target.value ? Number(e.target.value) : undefined })}
                className="w-24"
              />
              <span className="text-xs text-muted-foreground">Hauteur</span>
              <Input
                type="number"
                min={100}
                max={1200}
                step={20}
                value={block.height ?? 400}
                onChange={(e) => onUpdate({ height: Number(e.target.value) || 400 })}
                className="w-24"
              />
              <span className="text-xs text-muted-foreground">px</span>
            </div>
          </div>
          {/* Coller une simple adresse suffit : l'iframe est écrite pour vous,
              plutôt que d'exiger de savoir la rédiger. */}
          <div className="flex flex-wrap gap-2">
            <Input
              value={lienIntegre}
              onChange={(e) => setLienIntegre(e.target.value)}
              placeholder="Coller un lien à intégrer (https://…)"
              className="flex-1"
              onKeyDown={(e) => {
                if (e.key !== "Enter" || !lienIntegre.trim()) return;
                e.preventDefault();
                onUpdate({ html: iframeDepuisLien(lienIntegre, block.height ?? 400) });
                setLienIntegre("");
              }}
            />
            <Button
              variant="outline"
              size="sm"
              className="h-10"
              disabled={!/^https?:\/\//i.test(lienIntegre.trim())}
              onClick={() => {
                onUpdate({ html: iframeDepuisLien(lienIntegre, block.height ?? 400) });
                setLienIntegre("");
              }}
            >
              <Plus className="h-3.5 w-3.5" /> Intégrer le lien
            </Button>
          </div>
          <Textarea
            value={block.html}
            onChange={(e) => onUpdate({ html: e.target.value })}
            rows={8}
            spellCheck={false}
            className="font-mono text-xs"
            placeholder="<iframe src='…'></iframe>  ou  votre HTML/CSS/JS complet"
          />
          <p className="text-[11px] text-muted-foreground">
            Collez un lien ci-dessus (YouTube, Genially, Figma, Google Slides…), une
            iframe toute faite, ou écrivez directement du HTML/CSS/JS. Le rendu est
            isolé dans un cadre sécurisé.
          </p>
          {block.html.trim() && (
            <div className="overflow-hidden rounded-lg border">
              <p className="border-b bg-secondary/50 px-3 py-1 text-[11px] font-medium text-muted-foreground">
                Aperçu
              </p>
              <iframe
                srcDoc={block.html}
                title={block.title ?? "Aperçu"}
                sandbox="allow-scripts allow-same-origin allow-popups allow-forms allow-presentation"
                className="w-full bg-white"
                style={{ height: Math.min(block.height ?? 400, 300) }}
              />
            </div>
          )}
        </div>
      );
    case "quote":
      return <QuoteFields block={block} onUpdate={onUpdate} />;
    case "accordion":
      return <AccordionFields block={block} onUpdate={onUpdate} />;
    case "kpi":
      return <KpiFields block={block} onUpdate={onUpdate} />;
    case "diaporama":
      return <DiaporamaFields block={block} onUpdate={onUpdate} voix={voix} />;
    case "quiz":
      return <QuizFields block={block} onUpdate={onUpdate} />;
  }
}

// ─── Citation ────────────────────────────────────────────────

function QuoteFields({
  block,
  onUpdate,
}: {
  block: QuoteBlock;
  onUpdate: (patch: Partial<QuoteBlock>) => void;
}) {
  return (
    <div className="space-y-3">
      {/* Aperçu : une citation se juge à sa composition, pas à son texte
          dans un champ de saisie. */}
      <blockquote className="rounded-xl border-l-4 border-primary/50 bg-secondary/40 p-4">
        <p className="text-base italic leading-relaxed">
          {block.content.trim() || "Votre citation apparaîtra ici."}
        </p>
        {(block.author || block.role) && (
          <footer className="mt-3 flex items-center gap-3">
            {block.avatar && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={block.avatar} alt="" className="h-9 w-9 rounded-full object-cover" />
            )}
            <span className="text-sm">
              <span className="font-semibold">{block.author}</span>
              {block.role && (
                <span className="block text-xs text-muted-foreground">{block.role}</span>
              )}
            </span>
          </footer>
        )}
      </blockquote>

      <Textarea
        value={block.content}
        onChange={(e) => onUpdate({ content: e.target.value })}
        placeholder="La citation"
        rows={3}
      />
      <div className="grid gap-2 sm:grid-cols-2">
        <Input
          value={block.author ?? ""}
          onChange={(e) => onUpdate({ author: e.target.value })}
          placeholder="Auteur (optionnel)"
        />
        <Input
          value={block.role ?? ""}
          onChange={(e) => onUpdate({ role: e.target.value })}
          placeholder="Fonction (optionnel)"
        />
      </div>
      <div className="flex gap-2">
        <Input
          value={block.avatar ?? ""}
          onChange={(e) => onUpdate({ avatar: e.target.value })}
          placeholder="Portrait de l'auteur — adresse de l'image (optionnel)"
        />
        <UploadButton
          accept="image/*"
          label="Importer"
          onFile={(url) => onUpdate({ avatar: url })}
        />
      </div>
    </div>
  );
}

// ─── Accordéon ───────────────────────────────────────────────

function AccordionFields({
  block,
  onUpdate,
}: {
  block: AccordionBlock;
  onUpdate: (patch: Partial<AccordionBlock>) => void;
}) {
  function modifier(i: number, patch: Partial<AccordionItem>) {
    onUpdate({ items: block.items.map((v, j) => (j === i ? { ...v, ...patch } : v)) });
  }

  return (
    <div className="space-y-3">
      <label className="flex items-center gap-2 text-xs text-muted-foreground">
        <input
          type="checkbox"
          checked={block.exclusif ?? true}
          onChange={(e) => onUpdate({ exclusif: e.target.checked })}
          className="h-4 w-4"
        />
        Ouvrir un volet referme les autres
      </label>

      {block.items.map((volet, i) => (
        <div key={volet.id} className="space-y-2 rounded-lg border p-3">
          <div className="flex items-center gap-2">
            <span className="shrink-0 text-xs font-semibold text-muted-foreground">
              {i + 1}
            </span>
            <Input
              value={volet.title}
              onChange={(e) => modifier(i, { title: e.target.value })}
              placeholder="Titre du volet"
            />
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Retirer le volet ${i + 1}`}
              disabled={block.items.length <= 1}
              onClick={() => onUpdate({ items: block.items.filter((_, j) => j !== i) })}
            >
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          </div>
          <RichTextEditor
            html={volet.content}
            plainText=""
            minHeight={80}
            placeholder="Contenu du volet"
            onChange={({ html }) => modifier(i, { content: html })}
          />
        </div>
      ))}

      <Button
        variant="outline"
        size="sm"
        onClick={() => onUpdate({ items: [...block.items, nouveauVolet()] })}
      >
        <Plus className="h-3.5 w-3.5" /> Ajouter un volet
      </Button>
    </div>
  );
}

// ─── Vidéo à choisir ─────────────────────────────────────────

/**
 * Bloc vidéo laissé vide par la génération.
 *
 * L'IA sait dire qu'une démonstration filmée servirait la leçon, et quoi
 * chercher ; elle ne connaît aucune adresse. Quand la recherche n'a pas pu
 * être résolue, le bloc reste vide — invisible pour l'étudiant — et c'est
 * ici que le formateur le complète, en un clic ou à la main.
 */
function VideoAChoisir({
  block,
  onUpdate,
}: {
  block: VideoBlock;
  onUpdate: (patch: Partial<LessonBlock>) => void;
}) {
  // Un cours généré avant novembre 2026 porte encore l'ancien lecteur
  // « recherche » : la requête d'origine est dans son adresse.
  const requete =
    requeteRechercheMorte(block.url) ||
    (block.title ?? "").replace(/^(À choisir|Vidéo)\s*—\s*/i, "").trim();
  const ancienLecteur = requeteRechercheMorte(block.url) !== null;
  const [enCours, setEnCours] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);

  async function trouver() {
    setEnCours(true);
    setMessage(null);
    try {
      const res = await fetch("/api/ai/video-recherche", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requete }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.video?.url) {
        onUpdate({ url: data.video.url, title: data.video.titre || requete });
      } else {
        setMessage(
          res.ok
            ? "Aucune vidéo convenable n'a été trouvée pour cette recherche. Reformulez le titre, ou collez un lien."
            : (data.error ?? "Recherche impossible.")
        );
      }
    } catch {
      setMessage("Recherche impossible : le serveur n'a pas répondu.");
    } finally {
      setEnCours(false);
    }
  }

  return (
    <div className="space-y-2 rounded-lg border border-amber-400/50 bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-100">
      <p>
        <strong>Emplacement à compléter.</strong>{" "}
        {ancienLecteur
          ? "Ce bloc contenait une recherche YouTube, que YouTube n'affiche plus depuis 2020 : vos étudiants voyaient un cadre vide. Il est masqué chez eux tant qu'aucune vidéo n'est choisie."
          : "Tant qu'aucune vidéo n'est choisie, ce bloc n'apparaît pas chez l'étudiant."}
      </p>
      {requete && (
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" className="h-8" disabled={enCours} onClick={trouver}>
            <Search className="h-3.5 w-3.5" />
            {enCours ? "Recherche…" : "Trouver la vidéo"}
          </Button>
          <a
            href={`https://www.youtube.com/results?search_query=${encodeURIComponent(requete)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2"
          >
            ou chercher « {requete} » sur YouTube
          </a>
        </div>
      )}
      {message && <p>{message}</p>}
    </div>
  );
}

// ─── Clip vidéo produit par IA ───────────────────────────────

interface DevisClip {
  id: string;
  duree: number;
  resolution?: string;
  coutEstime: number;
  son: boolean;
}

/** « 0,64 $ » — le compte OpenRouter est tenu en dollars, on n'invente pas de conversion. */
function prixClip(usd: number): string {
  return `${usd.toFixed(2).replace(".", ",")} $`;
}

/**
 * Produire un court clip avec OpenRouter, et le poser dans le bloc.
 *
 * Trois choses distinguent ce panneau des autres boutons d'IA de l'éditeur,
 * et toutes trois tiennent au fait qu'ici on DÉPENSE :
 *   · rien ne part sans un devis affiché — modèle, durée, prix estimé ;
 *   · le bouton de lancement porte le prix ;
 *   · ce que c'est est dit avant : quelques secondes d'image, sans voix.
 */
function ClipIA({
  suggestion,
  onClip,
}: {
  /** Ce que la leçon suggérait de montrer, pour amorcer la description. */
  suggestion: string;
  onClip: (url: string, titre: string) => void;
}) {
  const [ouvert, setOuvert] = React.useState(false);
  const [devis, setDevis] = React.useState<DevisClip[] | null>(null);
  const [modele, setModele] = React.useState("");
  const [description, setDescription] = React.useState(suggestion);
  const [phase, setPhase] = React.useState<"repos" | "devis" | "production">("repos");
  const [secondes, setSecondes] = React.useState(0);
  const [message, setMessage] = React.useState<string | null>(null);
  // Ce que le serveur sait déjà du compte de la clé : un clip qui sera refusé
  // se dit avant le bouton, pas après le clic.
  const [alerte, setAlerte] = React.useState<string | null>(null);
  // Fermer le panneau ou quitter la leçon arrête de suivre la production —
  // le clip, lui, continue chez le fournisseur et reste facturé.
  const vivant = React.useRef(true);
  React.useEffect(() => {
    vivant.current = true;
    return () => {
      vivant.current = false;
    };
  }, []);

  async function appeler(corps: Record<string, unknown>) {
    const res = await fetch("/api/ai/video-clip", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corps),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error ?? "Service indisponible.");
    return data;
  }

  async function ouvrir() {
    setOuvert(true);
    if (devis) return;
    setPhase("devis");
    setMessage(null);
    try {
      const data = await appeler({ action: "devis" });
      const choix = (data.choix ?? []) as DevisClip[];
      setDevis(choix);
      setModele(choix[0]?.id ?? "");
      setAlerte(typeof data.alerte === "string" && data.alerte ? data.alerte : null);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Devis impossible.");
    } finally {
      setPhase("repos");
    }
  }

  async function lancer() {
    setPhase("production");
    setMessage(null);
    setSecondes(0);
    const debut = Date.now();
    const horloge = window.setInterval(() => {
      if (vivant.current) setSecondes(Math.round((Date.now() - debut) / 1000));
    }, 1000);
    try {
      const depot = await appeler({ action: "lancer", prompt: description.trim(), modele });
      // Une interrogation toutes les six secondes, dix minutes au plus.
      for (let i = 0; i < 100; i++) {
        await new Promise((r) => setTimeout(r, 6_000));
        if (!vivant.current) return;
        const etat = await appeler({ action: "suivre", id: depot.id, titre: description.trim().slice(0, 60) });
        if (etat.statut === "termine") {
          onClip(String(etat.url), description.trim().slice(0, 80));
          setOuvert(false);
          return;
        }
        if (etat.statut === "echec") throw new Error(etat.error ?? "La production a échoué.");
      }
      throw new Error("Le clip n'était toujours pas prêt après dix minutes. Il a peut-être abouti chez le fournisseur : vérifiez votre compte OpenRouter avant de relancer.");
    } catch (e) {
      if (vivant.current) setMessage(e instanceof Error ? e.message : "Production impossible.");
    } finally {
      window.clearInterval(horloge);
      if (vivant.current) setPhase("repos");
    }
  }

  const choisi = devis?.find((d) => d.id === modele);

  if (!ouvert) {
    return (
      <Button variant="outline" size="sm" className="h-8" onClick={ouvrir}>
        <Clapperboard className="h-3.5 w-3.5" /> Créer un clip par IA
      </Button>
    );
  }

  return (
    <div className="space-y-3 rounded-lg border p-3 text-xs">
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 flex-1">
          <strong>Clip par IA.</strong> Quelques secondes d&apos;image, sans voix ni texte, pour{" "}
          <em>montrer</em> un geste ou un lieu. Pour expliquer, le diaporama commenté fait mieux, et
          gratuitement.
        </p>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 shrink-0"
          disabled={phase === "production"}
          onClick={() => setOuvert(false)}
        >
          Fermer
        </Button>
      </div>

      {phase === "devis" && <p className="text-muted-foreground">Lecture des tarifs…</p>}

      {devis && devis.length > 0 && (
        <>
          <label className="block space-y-1">
            <span className="font-medium text-muted-foreground">Que doit montrer le clip ?</span>
            <Textarea
              value={description}
              rows={3}
              disabled={phase === "production"}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="ex. un agent de piste guide un avion vers son poste avec des bâtons lumineux, vue large, de jour"
            />
          </label>

          <fieldset className="space-y-1.5" disabled={phase === "production"}>
            <legend className="mb-1 font-medium text-muted-foreground">
              Modèle — facturé sur votre compte OpenRouter
            </legend>
            {devis.map((d) => (
              <label
                key={d.id}
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-md border px-2.5 py-2",
                  modele === d.id && "border-primary/60 bg-primary/5"
                )}
              >
                <input
                  type="radio"
                  name="modele-clip"
                  checked={modele === d.id}
                  onChange={() => setModele(d.id)}
                  className="h-3.5 w-3.5"
                />
                <span className="min-w-0 flex-1 truncate font-mono text-[11px]">{d.id}</span>
                <span className="shrink-0 text-muted-foreground">
                  {d.duree} s{d.resolution ? ` · ${d.resolution}` : ""}
                </span>
                <span className="shrink-0 font-semibold tabular-nums">≈ {prixClip(d.coutEstime)}</span>
              </label>
            ))}
          </fieldset>

          {alerte && !message && (
            <p
              role="status"
              className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-amber-800 dark:text-amber-300"
            >
              {alerte}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              disabled={phase === "production" || !choisi || description.trim().length < 8}
              onClick={lancer}
            >
              {phase === "production"
                ? `Production en cours… ${secondes} s`
                : choisi
                  ? `Lancer — environ ${prixClip(choisi.coutEstime)}`
                  : "Lancer"}
            </Button>
            <span className="min-w-0 flex-1 basis-40 text-muted-foreground">
              {phase === "production"
                ? "Comptez une à trois minutes. Ne fermez pas cette leçon."
                : "Prix estimé d'après le tarif public ; le montant exact est celui débité par OpenRouter."}
            </span>
          </div>
        </>
      )}

      {message && (
        <p className="rounded-md border border-destructive/40 bg-destructive/5 p-2 text-destructive">
          {message}
        </p>
      )}
    </div>
  );
}

// ─── Diaporama commenté ──────────────────────────────────────

function DiaporamaFields({
  block,
  onUpdate,
  voix,
}: {
  block: DiaporamaBlock;
  onUpdate: (patch: Partial<DiaporamaBlock>) => void;
  voix?: CourseVoiceSettings;
}) {
  const [apercu, setApercu] = React.useState(false);
  const slides = block.slides;

  function modifier(i: number, patch: Partial<Diapositive>) {
    onUpdate({ slides: slides.map((d, j) => (j === i ? { ...d, ...patch } : d)) });
  }

  function deplacer(i: number, sens: -1 | 1) {
    const j = i + sens;
    if (j < 0 || j >= slides.length) return;
    const suivant = [...slides];
    [suivant[i], suivant[j]] = [suivant[j], suivant[i]];
    onUpdate({ slides: suivant });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          value={block.title ?? ""}
          onChange={(e) => onUpdate({ title: e.target.value })}
          placeholder="Titre du diaporama (optionnel)"
          className="min-w-0 flex-1 basis-56"
        />
        <Button
          variant={apercu ? "secondary" : "outline"}
          size="sm"
          className="h-10"
          onClick={() => setApercu((v) => !v)}
        >
          <MonitorPlay className="h-3.5 w-3.5" />
          {apercu ? "Fermer l'aperçu" : "Aperçu avec la voix"}
        </Button>
      </div>

      <p className="text-xs text-muted-foreground">
        {slides.length} diapositive{slides.length > 1 ? "s" : ""} · environ{" "}
        {dureeLisible(dureeEstimee(slides))} de voix off. Les points s&apos;affichent, le
        commentaire est lu : évitez d&apos;écrire deux fois la même phrase.
      </p>

      {apercu && <Diaporama block={block} voix={voix} />}

      {slides.map((d, i) => {
        const mots = paroleDe(d).split(/\s+/).filter(Boolean).length;
        return (
          <div key={d.id} className="space-y-2 rounded-lg border p-3">
            <div className="flex items-center gap-1">
              <span className="mr-1 shrink-0 text-xs font-semibold text-muted-foreground">
                Diapositive {i + 1}
              </span>
              <span className="flex-1" />
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label={`Monter la diapositive ${i + 1}`}
                disabled={i === 0}
                onClick={() => deplacer(i, -1)}
              >
                <ArrowUp className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label={`Descendre la diapositive ${i + 1}`}
                disabled={i === slides.length - 1}
                onClick={() => deplacer(i, 1)}
              >
                <ArrowDown className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label={`Retirer la diapositive ${i + 1}`}
                disabled={slides.length <= 1}
                onClick={() => onUpdate({ slides: slides.filter((_, j) => j !== i) })}
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>

            <Input
              value={d.title}
              onChange={(e) => modifier(i, { title: e.target.value })}
              placeholder="Titre affiché"
            />

            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted-foreground">
                Points affichés — un par ligne, courts
              </span>
              <Textarea
                value={d.points.join("\n")}
                rows={Math.max(2, Math.min(5, d.points.length + 1))}
                onChange={(e) => modifier(i, { points: e.target.value.split("\n") })}
                // Les lignes vides sont gardées pendant la frappe — sans
                // cela, appuyer sur Entrée ne créerait jamais de ligne — et
                // retirées quand on quitte le champ.
                onBlur={() =>
                  modifier(i, { points: d.points.map((p) => p.trim()).filter(Boolean) })
                }
                placeholder={"Premier point\nDeuxième point"}
              />
            </label>

            <label className="block space-y-1">
              <span className="flex items-baseline justify-between gap-2 text-xs font-medium text-muted-foreground">
                <span>Commentaire lu par la voix off</span>
                <span className="font-normal tabular-nums">
                  {mots} mot{mots > 1 ? "s" : ""} · ≈ {dureeLisible(dureeEstimee([d]))}
                </span>
              </span>
              <Textarea
                value={d.narration}
                rows={3}
                onChange={(e) => modifier(i, { narration: e.target.value })}
                placeholder="Ce que la voix explique pendant que la diapositive est à l'écran. Laissé vide, elle lit le titre et les points."
              />
            </label>

            <div className="flex flex-wrap items-center gap-2">
              {d.image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={d.image} alt="" className="h-10 w-16 shrink-0 rounded border object-cover" />
              )}
              <Input
                value={d.image?.startsWith("data:") ? "" : (d.image ?? "")}
                onChange={(e) => modifier(i, { image: e.target.value || undefined })}
                placeholder={
                  d.image?.startsWith("data:")
                    ? "Image importée"
                    : "Illustration (optionnelle) — adresse de l'image"
                }
                className="min-w-0 flex-1 basis-48"
              />
              <UploadButton
                accept="image/*"
                label="Importer"
                onFile={(url) => modifier(i, { image: url })}
              />
              <RegenererImageIA
                urlActuelle={d.image || undefined}
                legende={d.title}
                onImage={(url) => modifier(i, { image: url })}
              />
              {d.image && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9"
                  aria-label={`Retirer l'image de la diapositive ${i + 1}`}
                  onClick={() => modifier(i, { image: undefined })}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              )}
            </div>
          </div>
        );
      })}

      <Button
        variant="outline"
        size="sm"
        disabled={slides.length >= MAX_DIAPOS}
        onClick={() => onUpdate({ slides: [...slides, nouvelleDiapositive()] })}
      >
        <Plus className="h-3.5 w-3.5" /> Ajouter une diapositive
      </Button>
    </div>
  );
}

// ─── Chiffres / KPI ──────────────────────────────────────────

function KpiFields({
  block,
  onUpdate,
}: {
  block: KpiBlock;
  onUpdate: (patch: Partial<KpiBlock>) => void;
}) {
  function modifier(i: number, patch: Partial<KpiItem>) {
    onUpdate({ items: block.items.map((v, j) => (j === i ? { ...v, ...patch } : v)) });
  }

  const colonnes = block.columns ?? 2;

  return (
    <div className="space-y-3">
      {/* Aperçu de la grille telle que l'étudiant la verra */}
      <div className={cn("grid gap-3", GRILLE_KPI[colonnes])}>
        {block.items.map((c) => (
          <div key={c.id} className="rounded-xl border bg-card p-4 text-center">
            {c.icon && <div className="mb-1 text-xl">{c.icon}</div>}
            <p className="text-2xl font-bold tracking-tight">
              {c.value || "—"}
              {c.suffix && (
                <span className="ml-0.5 text-sm font-medium text-muted-foreground">
                  {c.suffix}
                </span>
              )}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">{c.label}</p>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground">Colonnes</span>
        <select
          value={colonnes}
          onChange={(e) => onUpdate({ columns: Number(e.target.value) as 2 | 3 | 4 })}
          className="h-8 rounded-md border border-input bg-transparent px-2 text-xs"
        >
          {COLONNES_KPI.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </div>

      {block.items.map((c, i) => (
        <div key={c.id} className="space-y-2 rounded-lg border p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Chiffre {i + 1}
            </span>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Retirer le chiffre ${i + 1}`}
              disabled={block.items.length <= 1}
              onClick={() => onUpdate({ items: block.items.filter((_, j) => j !== i) })}
            >
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          </div>

          <div className="flex flex-wrap gap-1">
            {PICTOS_KPI.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => modifier(i, { icon: c.icon === p ? "" : p })}
                aria-pressed={c.icon === p}
                className={cn(
                  "rounded-md border px-1.5 py-1 text-base leading-none transition-colors",
                  c.icon === p ? "border-primary bg-primary/10" : "hover:bg-secondary"
                )}
              >
                {p}
              </button>
            ))}
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <Input
              value={c.value}
              onChange={(e) => modifier(i, { value: e.target.value })}
              placeholder="Valeur — ex. 87"
            />
            <Input
              value={c.suffix ?? ""}
              onChange={(e) => modifier(i, { suffix: e.target.value })}
              placeholder="Unité — ex. %, min"
            />
          </div>
          <Input
            value={c.label}
            onChange={(e) => modifier(i, { label: e.target.value })}
            placeholder="Intitulé — ce que le chiffre mesure"
          />
        </div>
      ))}

      <Button
        variant="outline"
        size="sm"
        onClick={() => onUpdate({ items: [...block.items, nouveauChiffre()] })}
      >
        <Plus className="h-3.5 w-3.5" /> Ajouter un chiffre
      </Button>
    </div>
  );
}

/**
 * Confirme qu'un média est bien pris en compte : sans cela, coller une URL
 * ne produisait aucun retour et rien ne distinguait une adresse reconnue
 * d'une faute de frappe.
 */
function MediaConfirmation({
  url,
  kind,
  sansApercu = false,
}: {
  url: string;
  kind: "video" | "pdf";
  /** Le bloc vidéo montre lui-même la vidéo, dans son vrai cadre. */
  sansApercu?: boolean;
}) {
  if (!url.trim()) return null;

  const importe = url.startsWith("/api/media/");
  const externe = /^https?:\/\//i.test(url);
  const youtube = /youtube\.com|youtu\.be|vimeo\.com/i.test(url);

  if (!importe && !externe && !url.startsWith("data:")) {
    return (
      <p className="flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-700">
        <HelpCircle className="h-3.5 w-3.5 shrink-0" />
        Adresse incomplète — une URL commence par « https:// ».
      </p>
    );
  }

  const label = importe
    ? `${kind === "video" ? "Vidéo" : "Document"} importé sur la plateforme`
    : youtube
      ? "Vidéo reconnue (lecteur intégré)"
      : `${kind === "video" ? "Vidéo" : "Document"} externe lié`;

  return (
    <div className="space-y-2">
      <p className="flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-medium text-emerald-700">
        <Check className="h-3.5 w-3.5 shrink-0" />
        {label}
      </p>
      {kind === "video" && !youtube && !sansApercu && (
        // eslint-disable-next-line jsx-a11y/media-has-caption
        <video src={url} controls preload="metadata" className="max-h-48 w-full rounded-lg border bg-black" />
      )}
    </div>
  );
}

/**
 * Bouton d'import de fichier.
 *
 * Le fichier part vers /api/media et seule son URL est conservée dans le
 * cours (repli sur une data:URL en mode démonstration). Auparavant tout
 * était encodé en base64 à l'intérieur du cours, qui devenait trop lourd
 * pour être enregistré.
 */
export function UploadButton({
  accept,
  label,
  maxBytes = MAX_UPLOAD_BYTES,
  className,
  onFile,
}: {
  accept: string;
  label?: string;
  maxBytes?: number;
  className?: string;
  onFile: (url: string, file: UploadedFile) => void;
}) {
  const ref = React.useRef<HTMLInputElement>(null);
  // Sans retour visible, rien n'indiquait que le média avait été pris en
  // compte : l'envoi d'un gros fichier prend plusieurs secondes et le
  // bouton restait strictement identique du début à la fin.
  const [state, setState] = React.useState<"idle" | "reading" | "done">("idle");

  React.useEffect(() => {
    if (state !== "done") return;
    const t = setTimeout(() => setState("idle"), 2500);
    return () => clearTimeout(t);
  }, [state]);

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className={cn(
          "h-10 shrink-0 transition-colors",
          state === "done" && "border-emerald-400 bg-emerald-50 text-emerald-700",
          className
        )}
        title="Importer un fichier depuis votre ordinateur"
        disabled={state === "reading"}
        onClick={() => ref.current?.click()}
      >
        {state === "done" ? (
          <Check className="h-3.5 w-3.5" />
        ) : (
          <Upload className={cn("h-3.5 w-3.5", state === "reading" && "animate-pulse")} />
        )}
        {state === "reading" ? "Envoi…" : state === "done" ? "Ajouté !" : label}
      </Button>
      <input
        ref={ref}
        type="file"
        accept={accept}
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          if (file.size > maxBytes) {
            alert(`Fichier trop volumineux (max ${Math.round(maxBytes / 1024 / 1024)} Mo). Compressez le fichier, ou hébergez-le ailleurs et collez son URL.`);
            return;
          }
          setState("reading");
          try {
            const importe = await uploadFile(file);
            onFile(importe.url, importe);
            setState("done");
          } catch (err) {
            setState("idle");
            alert(err instanceof Error ? err.message : "Ce fichier n'a pas pu être importé.");
          }
        }}
      />
    </>
  );
}

function QuizFields({
  block,
  onUpdate,
}: {
  block: QuizBlock;
  onUpdate: (patch: Partial<QuizBlock>) => void;
}) {
  function updateQuestion(qIndex: number, patch: Partial<QuizBlock["questions"][number]>) {
    const questions = block.questions.map((q, i) => (i === qIndex ? { ...q, ...patch } : q));
    onUpdate({ questions });
  }

  function addQuestion() {
    onUpdate({
      questions: [
        ...block.questions,
        {
          id: `q-${Date.now()}`,
          question: "Nouvelle question ?",
          options: ["Option A", "Option B"],
          correct_index: 0,
          explanation: "",
        },
      ],
    });
  }

  function removeQuestion(qIndex: number) {
    onUpdate({ questions: block.questions.filter((_, i) => i !== qIndex) });
  }

  return (
    <div className="space-y-4">
      <Input
        value={block.title}
        onChange={(e) => onUpdate({ title: e.target.value })}
        placeholder="Titre du quiz"
        className="font-semibold"
      />
      {block.questions.map((q, qi) => (
        <div key={q.id} className="space-y-2 rounded-lg border bg-secondary/30 p-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-primary">Q{qi + 1}</span>
            <Input
              value={q.question}
              onChange={(e) => updateQuestion(qi, { question: e.target.value })}
              placeholder="Question"
            />
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0"
              onClick={() => removeQuestion(qi)}
              aria-label="Supprimer la question"
            >
              <Trash2 className="h-3.5 w-3.5 text-destructive" />
            </Button>
          </div>
          {q.a_verifier && (
            <div className="ml-6 flex flex-wrap items-center gap-2 rounded-md border border-amber-400/50 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-100">
              <span className="min-w-0 flex-1 basis-48">
                <strong>Bonne réponse à confirmer.</strong> Cette question vient de votre
                support, qui n&apos;indiquait pas la réponse : l&apos;IA l&apos;a déduite.
              </span>
              <Button
                variant="outline"
                size="sm"
                className="h-7 shrink-0"
                onClick={() => updateQuestion(qi, { a_verifier: undefined })}
              >
                C&apos;est vérifié
              </Button>
            </div>
          )}
          <p className="pl-6 text-xs text-muted-foreground">
            Cliquez sur <span className="font-semibold text-emerald-500">✓ Correcte</span> pour
            définir la bonne réponse de la question.
          </p>
          {q.options.map((opt, oi) => {
            const isCorrect = q.correct_index === oi;
            return (
            <div key={oi} className="flex items-center gap-2 pl-6">
              <button
                type="button"
                onClick={() => updateQuestion(qi, { correct_index: oi, a_verifier: undefined })}
                title={isCorrect ? "Bonne réponse actuelle" : "Définir comme bonne réponse"}
                className={cn(
                  "flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-xs font-semibold transition-all",
                  isCorrect
                    ? "border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                    : "border-input text-muted-foreground hover:border-emerald-500/50 hover:text-emerald-500"
                )}
              >
                {isCorrect ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5" />}
                {isCorrect ? "Correcte" : "Marquer"}
              </button>
              <Input
                value={opt}
                onChange={(e) => {
                  const options = [...q.options];
                  options[oi] = e.target.value;
                  updateQuestion(qi, { options });
                }}
                className={cn("h-8 text-sm", isCorrect && "border-emerald-500/50")}
              />
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 shrink-0"
                onClick={() =>
                  updateQuestion(qi, {
                    options: q.options.filter((_, i) => i !== oi),
                    correct_index: q.correct_index >= oi && q.correct_index > 0 ? q.correct_index - 1 : q.correct_index,
                  })
                }
                aria-label="Supprimer l'option"
              >
                <Trash2 className="h-3 w-3" />
              </Button>
            </div>
            );
          })}
          <div className="flex gap-2 pl-6">
            <Button
              variant="outline"
              size="sm"
              onClick={() => updateQuestion(qi, { options: [...q.options, `Option ${String.fromCharCode(65 + q.options.length)}`] })}
            >
              <Plus className="h-3 w-3" /> Option
            </Button>
          </div>
          <Textarea
            value={q.explanation}
            onChange={(e) => updateQuestion(qi, { explanation: e.target.value })}
            placeholder="Explication de la bonne réponse"
            rows={2}
            className="text-sm"
          />
        </div>
      ))}
      <Button variant="outline" size="sm" onClick={addQuestion}>
        <Plus className="h-3.5 w-3.5" /> Ajouter une question
      </Button>
    </div>
  );
}
