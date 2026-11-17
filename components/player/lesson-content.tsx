"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { enTexte } from "@/lib/normaliser-blocs";
import { CheckCircle2, ChevronDown, FileText, Pause, Play, XCircle } from "lucide-react";
// AnimatePresence/motion used by QuizView
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { origineCanonique } from "@/lib/origine";
import { sourceDiapos } from "@/lib/slides";
import type { CourseVoiceSettings, LessonBlock, QuizBlock } from "@/lib/types";
import { Diaporama } from "@/components/player/diaporama";
import { ReponseExercice } from "@/components/player/reponse-exercice";
import { estExercice } from "@/lib/exercices";
import type { EnvoiExercice } from "@/lib/exercices";
import { blockMarginStyle, blockStyleToCss } from "@/lib/block-style";
import { blockSpeechText } from "@/lib/speech";
import { sanitizeHtml } from "@/lib/sanitize";
import { GRILLE_KPI } from "@/lib/blocs-riches";
import { sourceVideo, videoAffichable } from "@/lib/video";
import { rayon, toutesLesImages } from "@/lib/medias-bloc";
import { cn } from "@/lib/utils";

// ============================================================
// Rendu des blocs de leçon côté étudiant (lecture + quiz live)
// ============================================================

export function LessonContent({
  blocks,
  onQuizComplete,
  speakingBlockId,
  activeBlockId,
  onPlayBlock,
  voix,
  exercices,
}: {
  blocks: LessonBlock[];
  /**
   * Les réponses aux exercices. Absent, les exercices restent de simples
   * textes — c'est le cas d'une formation intégrée sur un autre site, lue
   * sans connexion.
   */
  exercices?: {
    role: "apprenant" | "formateur";
    /** Tous les envois de la formation, du plus ancien au plus récent. */
    envois: EnvoiExercice[];
    envoyer: (blockId: string, reponse: string) => Promise<void>;
  };
  /** Réglages de voix du cours, pour les diaporamas commentés. */
  voix?: CourseVoiceSettings;
  /** Le bloc est identifie : un cours compte plusieurs quiz, et refaire
   *  l'un d'eux doit remplacer SON resultat, pas s'ajouter aux autres. */
  onQuizComplete?: (blocId: string, justes: number, total: number) => void;
  speakingBlockId?: string | null;
  activeBlockId?: string | null;
  onPlayBlock?: (blockId: string, text: string) => void;
}) {
  return (
    <div className="space-y-6">
      {blocks.map((block, i) => {
        const speechText = onPlayBlock ? blockSpeechText(block) : null;
        const isPlaying = activeBlockId === block.id || speakingBlockId === block.id;

        return (
          <div
            key={block.id}
            style={blockMarginStyle(block.style)}
            className={cn(
              "scroll-mt-24 rounded-xl transition-all duration-300",
              isPlaying && "ring-2 ring-primary/60 ring-offset-2"
            )}
            data-block-id={block.id}
          >
            <BlockView
              block={block}
              voix={voix}
              onQuizComplete={onQuizComplete}
              isPlaying={isPlaying}
              onPlayBlock={speechText && block.voice && onPlayBlock
                ? () => onPlayBlock(block.id, speechText)
                : undefined}
            />
            {exercices && estExercice(blocks, i) && (
              <ReponseExercice
                blockId={block.id}
                role={exercices.role}
                envois={exercices.envois.filter((e) => e.block_id === block.id)}
                onEnvoyer={(reponse) => exercices.envoyer(block.id, reponse)}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

// ── Vue d'un bloc ───────────────────────────────────────────

const TEXT_COL = "max-w-3xl mx-auto";

// Colonne des blocs lisibles à voix haute. Le rembourrage est TOUJOURS
// présent (et la largeur maximale augmentée d'autant) : seule la couleur
// de fond change pendant la lecture. Auparavant la surbrillance ajoutait
// `-mx-3`, ce qui écrasait le `mx-auto` de TEXT_COL — la colonne perdait
// son centrage et le texte sautait vers la gauche à chaque lecture.
const TEXT_COL_SPEAKABLE =
  "max-w-[49.5rem] mx-auto px-3 py-1 rounded-lg transition-colors duration-300";

/** Bouton lecture flottant en haut à droite du bloc */
function PlayButton({ isPlaying, onClick }: { isPlaying: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "float-right ml-3 mb-1 inline-flex items-center justify-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors",
        // Largeur figée : sans elle, le passage de « Écouter » à « Stop »
        // rétrécit le flottant et fait refluer tout le paragraphe.
        "w-[5.25rem]",
        isPlaying
          ? "bg-primary text-primary-foreground shadow"
          : "bg-secondary/80 text-muted-foreground hover:bg-primary/10 hover:text-primary"
      )}
      aria-label={isPlaying ? "Arrêter la lecture" : "Écouter"}
    >
      {isPlaying ? <Pause className="h-3 w-3 shrink-0" /> : <Play className="h-3 w-3 shrink-0" />}
      {isPlaying ? "Stop" : "Écouter"}
    </button>
  );
}

function BlockView({
  block,
  onQuizComplete,
  isPlaying = false,
  onPlayBlock,
  voix,
}: {
  block: LessonBlock;
  voix?: CourseVoiceSettings;
  /** Le bloc est identifie : un cours compte plusieurs quiz, et refaire
   *  l'un d'eux doit remplacer SON resultat, pas s'ajouter aux autres. */
  onQuizComplete?: (blocId: string, justes: number, total: number) => void;
  isPlaying?: boolean;
  onPlayBlock?: () => void;
}) {
  const style = blockStyleToCss(block.style);

  switch (block.type) {
    case "heading": {
      // Restreint aux trois balises réellement possibles, et non à
      // `keyof JSX.IntrinsicElements` : depuis l'arrivée de react-three-fiber,
      // cette union contient aussi les deux cents éléments de three.js, dont
      // certains exigent des propriétés qu'un titre HTML n'aura jamais.
      const Tag = `h${block.level}` as "h1" | "h2" | "h3";
      const cls = cn(
        TEXT_COL,
        "font-bold tracking-tight",
        !block.style?.fontSize && block.level === 1 && "text-3xl",
        !block.style?.fontSize && block.level === 2 && "text-2xl",
        !block.style?.fontSize && block.level === 3 && "text-xl"
      );
      return (
        <div className={cn(TEXT_COL_SPEAKABLE, isPlaying && "bg-primary/5")}>
          {onPlayBlock && <PlayButton isPlaying={isPlaying} onClick={onPlayBlock} />}
          {block.html ? (
            <Tag style={style} className={cls} data-no-translate dangerouslySetInnerHTML={{ __html: sanitizeHtml(block.html) }} />
          ) : (
            <Tag style={style} className={cls}>{block.content}</Tag>
          )}
        </div>
      );
    }
    case "text":
      return (
        <div className={cn(TEXT_COL_SPEAKABLE, isPlaying && "bg-primary/5")}>
          {onPlayBlock && <PlayButton isPlaying={isPlaying} onClick={onPlayBlock} />}
          {block.html ? (
            <div
              style={style}
              className="rich-content space-y-4 leading-relaxed text-foreground/90"
              data-no-translate dangerouslySetInnerHTML={{ __html: sanitizeHtml(block.html) }}
            />
          ) : (
            <div style={style} className="space-y-4 leading-relaxed text-foreground/90">
              {enTexte(block.content).split("\n\n").map((para, i) => (
                <p key={i}>{para}</p>
              ))}
            </div>
          )}
        </div>
      );
    case "image": {
      const imgStyle: React.CSSProperties = {
        textAlign: block.style?.align,
        ...(block.style?.maxWidth ? { maxWidth: block.style.maxWidth, margin: "0 auto" } : {}),
      };
      return (
        <figure className="space-y-2" style={imgStyle}>
          {onPlayBlock && (
            <div className="flex justify-end">
              <PlayButton isPlaying={isPlaying} onClick={onPlayBlock} />
            </div>
          )}
          {/* Une seule image, ou plusieurs sur la même ligne.
              `flex-1` avec `basis-0` leur donne des largeurs égales quelles
              que soient leurs dimensions d'origine ; `min-w-[8rem]` les fait
              passer à la ligne sur un téléphone plutôt que de les réduire à
              des timbres-poste. */}
          <div className="flex flex-wrap gap-3">
            {toutesLesImages(block).map((img, i) => (
              <figure key={i} className="min-w-[8rem] flex-1 basis-0 space-y-1.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img.url}
                  alt={img.caption ?? ""}
                  className="w-full border"
                  style={{ borderRadius: rayon(block.arrondi) }}
                />
                {img.caption && (
                  <figcaption
                    style={{ color: style.color }}
                    className="text-center text-sm text-muted-foreground"
                  >
                    {img.caption}
                  </figcaption>
                )}
              </figure>
            ))}
          </div>
        </figure>
      );
    }
    case "slides": {
      // Réglages du créateur : largeur en px (absente = pleine largeur) et
      // hauteur du cadre. Une présentation en 16/9 se lit mal dans un cadre
      // trop court — d'où un plancher, et non la hauteur brute saisie.
      const largeur = block.width;
      const hauteur = Math.max(block.height ?? 480, 240);
      return (
        <div
          className="overflow-hidden rounded-xl border"
          style={largeur ? { width: largeur, maxWidth: "100%" } : undefined}
        >
          {block.title && (
            // Le style du bloc s'applique ICI, sur le titre.
            //
            // Les classes ne fixent plus que le fond et l'espacement : taille,
            // police, couleur, graisse et alignement viennent du panneau
            // « Style », comme sur un bloc de titre ordinaire. Elles étaient
            // écrites en dur — `text-sm font-medium` — et l'emportaient sur
            // les réglages du formateur, qui n'avaient donc aucun effet
            // visible sur ce bloc.
            <div
              className="border-b bg-secondary/50 px-4 py-2"
              style={{ fontSize: 14, fontWeight: 500, ...blockStyleToCss(block.style) }}
            >
              {block.title}
            </div>
          )}
          {block.url ? (
            <iframe
              src={sourceDiapos(block.url, block.format ?? "auto", origineCanonique())}
              title={block.title ?? "Diapositives"}
              className="block w-full bg-white"
              style={{ height: hauteur, border: 0 }}
              allowFullScreen
              loading="lazy"
            />
          ) : (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">
              Aucun support de présentation n&apos;a encore été ajouté.
            </p>
          )}
        </div>
      );
    }
    case "embed": {
      const embedWidth = block.width ?? block.style?.maxWidth;
      const iframeHeight = block.height ?? 400;
      const containerStyle: React.CSSProperties = embedWidth
        ? { width: embedWidth, maxWidth: "100%" }
        : {};
      return (
        <div className="overflow-hidden rounded-xl border" style={containerStyle}>
          {block.title && (
            <div className="border-b bg-secondary/50 px-4 py-2 text-sm font-medium">
              {block.title}
            </div>
          )}
          {/* Sur mobile, on limite la hauteur et on permet le scroll interne */}
          <div className="w-full overflow-auto" style={{ maxHeight: Math.max(iframeHeight, 300) }}>
            <iframe
              srcDoc={block.html}
              title={block.title ?? "Contenu intégré"}
              sandbox="allow-scripts allow-same-origin allow-popups allow-forms allow-presentation"
              className="bg-white"
              style={{ width: Math.max(block.width ?? 600, 600), height: iframeHeight, display: "block" }}
            />
          </div>
        </div>
      );
    }
    case "video": {
      // Une adresse de PARTAGE n'est pas une adresse d'intégration : la
      // traduction vit dans lib/video.ts, qui connaît YouTube, Vimeo,
      // FlexClip, Loom, Dailymotion et Google Drive.
      // Emplacement laissé à compléter par le formateur — la génération en
      // pose un quand elle n'a pas pu retrouver de vidéo — ou ancien lecteur
      // YouTube « recherche », mort depuis 2020, dont les cours déjà
      // enregistrés sont pleins. L'étudiant n'a rien à voir d'un cadre vide.
      if (!videoAffichable(block.url)) return null;
      const source = sourceVideo(block.url);
      const videoStyle: React.CSSProperties = {
        borderRadius: rayon(block.arrondi),
        ...(block.style?.maxWidth ? { maxWidth: block.style.maxWidth, margin: "0 auto" } : {}),
      };
      return (
        <div className="overflow-hidden border bg-black" style={videoStyle}>
          {source.kind === "fichier" ? (
            <video controls src={source.src} className="aspect-video w-full" />
          ) : (
            <iframe
              src={source.src}
              title={block.title ?? "Vidéo"}
              className="aspect-video w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            />
          )}
        </div>
      );
    }
    case "pdf":
      return (
        <div className="overflow-hidden rounded-xl border">
          <div className="flex items-center gap-2 border-b bg-secondary/50 px-4 py-2 text-sm font-medium">
            <FileText className="h-4 w-4 text-primary" />
            {block.title ?? "Document PDF"}
          </div>
          <iframe src={block.url} title={block.title ?? "PDF"} className="h-[480px] w-full" />
        </div>
      );
    case "code":
      return (
        <div className={cn(TEXT_COL, "overflow-hidden rounded-xl border")}>
          <div className="border-b bg-secondary/50 px-4 py-1.5 font-mono text-xs text-muted-foreground">
            {block.language}
          </div>
          <pre className="scrollbar-thin overflow-x-auto bg-zinc-950 p-4 text-sm leading-relaxed text-emerald-300 dark:bg-black/60">
            <code>{block.content}</code>
          </pre>
        </div>
      );
    case "quote":
      return (
        <div className={cn(TEXT_COL_SPEAKABLE, isPlaying && "bg-primary/5")}>
          {onPlayBlock && <PlayButton isPlaying={isPlaying} onClick={onPlayBlock} />}
          <blockquote
            style={style}
            className="rounded-xl border-l-4 border-primary/50 bg-secondary/40 p-5"
          >
            <p className="text-lg italic leading-relaxed text-foreground/90">
              {block.content}
            </p>
            {(block.author || block.role) && (
              <footer className="mt-4 flex items-center gap-3">
                {block.avatar && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={block.avatar}
                    alt=""
                    className="h-10 w-10 shrink-0 rounded-full object-cover"
                  />
                )}
                <span className="text-sm">
                  {block.author && <span className="font-semibold">{block.author}</span>}
                  {block.role && (
                    <span className="block text-xs text-muted-foreground">{block.role}</span>
                  )}
                </span>
              </footer>
            )}
          </blockquote>
        </div>
      );
    case "accordion":
      return (
        <div className={cn(TEXT_COL_SPEAKABLE, isPlaying && "bg-primary/5")}>
          {onPlayBlock && <PlayButton isPlaying={isPlaying} onClick={onPlayBlock} />}
          <div style={style} className="divide-y overflow-hidden rounded-xl border">
            {block.items.map((volet) => (
              // <details> plutôt qu'un état React : le repli fonctionne alors
              // sans JavaScript, au clavier, et à l'identique dans les exports
              // HTML et SCORM — un seul comportement à entretenir.
              //
              // `name` regroupe les volets pour n'en garder qu'un ouvert. Les
              // navigateurs qui ne le connaissent pas encore les laissent
              // simplement indépendants : la page reste utilisable.
              <details
                key={volet.id}
                name={block.exclusif === false ? undefined : `acc-${block.id}`}
                className="group bg-card"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 font-semibold hover:bg-secondary/50 [&::-webkit-details-marker]:hidden">
                  {volet.title}
                  <ChevronDown className="acc-chevron h-4 w-4 shrink-0 text-muted-foreground" />
                </summary>
                <div
                  className="rich-content border-t px-4 pb-4 pt-3 text-sm leading-relaxed text-foreground/85"
                  data-no-translate dangerouslySetInnerHTML={{ __html: sanitizeHtml(volet.content) }}
                />
              </details>
            ))}
          </div>
        </div>
      );
    case "kpi":
      return (
        <div className={cn(TEXT_COL_SPEAKABLE, isPlaying && "bg-primary/5")}>
          {onPlayBlock && <PlayButton isPlaying={isPlaying} onClick={onPlayBlock} />}
          <div
            style={style}
            className={cn("grid gap-4", GRILLE_KPI[block.columns ?? 2] ?? GRILLE_KPI[2])}
          >
            {block.items.map((c) => (
              <div
                key={c.id}
                className="rounded-2xl border bg-card p-5 text-center shadow-sm"
              >
                {c.icon && <div className="mb-2 text-2xl">{c.icon}</div>}
                <p className="text-3xl font-bold tracking-tight">
                  {c.value}
                  {c.suffix && (
                    <span className="ml-1 text-base font-medium text-muted-foreground">
                      {c.suffix}
                    </span>
                  )}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">{c.label}</p>
              </div>
            ))}
          </div>
        </div>
      );
    case "diaporama":
      if (!block.slides.length) return null;
      return (
        <div className="mx-auto max-w-4xl">
          <Diaporama block={block} voix={voix} />
        </div>
      );
    case "quiz":
      return (
        <div className={TEXT_COL}>
          <QuizView
            block={block}
            onComplete={(justes, total) => onQuizComplete?.(block.id, justes, total)}
            containerStyle={
              block.style?.bgColor && block.style.bgColor !== "transparent"
                ? { backgroundColor: block.style.bgColor, padding: "1.5rem", borderRadius: "0.75rem" }
                : undefined
            }
          />
        </div>
      );
  }
}

// ── Quiz interactif ─────────────────────────────────────────

function QuizView({
  block,
  onComplete,
  containerStyle,
}: {
  block: QuizBlock;
  onComplete?: (score: number, total: number) => void;
  containerStyle?: React.CSSProperties;
}) {
  const [answers, setAnswers] = React.useState<Record<string, number>>({});
  const [submitted, setSubmitted] = React.useState(false);

  const total = block.questions.length;
  const answered = Object.keys(answers).length;
  const score = block.questions.filter((q) => answers[q.id] === q.correct_index).length;

  function submit() {
    setSubmitted(true);
    onComplete?.(score, total);
  }

  return (
    <div
      className="space-y-5 rounded-xl border-2 border-primary/20 p-6"
      style={containerStyle ?? { backdropFilter: "blur(24px)", backgroundColor: "hsl(var(--background) / 0.6)" }}
    >
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-bold">{block.title}</h3>
        {submitted && (
          <Badge variant={score === total ? "success" : score >= total / 2 ? "warning" : "destructive"}>
            Score : {score}/{total}
          </Badge>
        )}
      </div>

      {block.questions.map((q, qi) => {
        const selected = answers[q.id];
        const isCorrect = submitted && selected === q.correct_index;
        return (
          <div key={q.id} className="space-y-2">
            <p className="font-medium">
              <span className="mr-2 text-primary">{qi + 1}.</span>
              {q.question}
            </p>
            <div className="grid gap-2">
              {q.options.map((opt, oi) => {
                const chosen = selected === oi;
                const correct = submitted && oi === q.correct_index;
                const wrong = submitted && chosen && oi !== q.correct_index;
                return (
                  <button
                    key={oi}
                    type="button"
                    disabled={submitted}
                    onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: oi }))}
                    className={cn(
                      "flex items-center gap-3 rounded-lg border p-3 text-left text-sm transition-all",
                      !submitted && chosen && "border-primary/60 bg-primary/10 ring-1 ring-primary/30",
                      !submitted && !chosen && "hover:border-primary/30 hover:bg-secondary/60",
                      correct && "border-emerald-500/60 bg-emerald-500/10",
                      wrong && "border-red-500/60 bg-red-500/10"
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold",
                        chosen && !submitted && "border-primary bg-primary text-primary-foreground",
                        correct && "border-emerald-500 bg-emerald-500 text-white",
                        wrong && "border-red-500 bg-red-500 text-white"
                      )}
                    >
                      {String.fromCharCode(65 + oi)}
                    </span>
                    <span className="flex-1">{opt}</span>
                    {correct && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
                    {wrong && <XCircle className="h-4 w-4 text-red-500" />}
                  </button>
                );
              })}
            </div>
            <AnimatePresence>
              {submitted && (
                <motion.p
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  className={cn(
                    "rounded-lg p-3 text-sm",
                    isCorrect
                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                      : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                  )}
                >
                  💡 {q.explanation}
                </motion.p>
              )}
            </AnimatePresence>
          </div>
        );
      })}

      {!submitted ? (
        <Button variant="gradient" disabled={answered < total} onClick={submit}>
          Valider mes réponses ({answered}/{total})
        </Button>
      ) : (
        <Button
          variant="outline"
          onClick={() => {
            setAnswers({});
            setSubmitted(false);
          }}
        >
          Recommencer le quiz
        </Button>
      )}
    </div>
  );
}
