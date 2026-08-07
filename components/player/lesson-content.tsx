"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, FileText, Pause, Play, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { LessonBlock, QuizBlock } from "@/lib/types";
import { blockMarginStyle, blockStyleToCss } from "@/lib/block-style";
import { blockSpeechText } from "@/lib/speech";
import { sanitizeHtml } from "@/lib/sanitize";
import { extractYoutubeId } from "@/lib/youtube";
import { cn } from "@/lib/utils";

// ============================================================
// Rendu des blocs de leçon côté étudiant (lecture + quiz live)
// ============================================================

export function LessonContent({
  blocks,
  onQuizComplete,
  speakingBlockId,
  activeBlockId,
  activeCharIdx,
  onPlayBlock,
}: {
  blocks: LessonBlock[];
  onQuizComplete?: (score: number, total: number) => void;
  /** Bloc lu par la voix auto (surlignage global hérité) */
  speakingBlockId?: string | null;
  /** Bloc actuellement lu via clic-pour-écouter */
  activeBlockId?: string | null;
  /** Position char courante dans le texte (événement boundary) */
  activeCharIdx?: number;
  /** Callback clic-pour-écouter : (blockId, text) */
  onPlayBlock?: (blockId: string, text: string) => void;
}) {
  return (
    <div className="space-y-6">
      {blocks.map((block) => {
        const speechText = onPlayBlock ? blockSpeechText(block) : null;
        const isPlaying = activeBlockId === block.id;
        const isAutoSpeaking = speakingBlockId === block.id;

        return (
          <div
            key={block.id}
            style={blockMarginStyle(block.style)}
            className={cn(
              "scroll-mt-24 rounded-xl transition-shadow",
              (isPlaying || isAutoSpeaking) &&
                "shadow-[0_0_0_2px_hsl(var(--brand-primary)/0.5)]"
            )}
            data-block-id={block.id}
          >
            {/* Bouton lecture (si la voix est activée sur ce bloc) */}
            {speechText && block.voice && onPlayBlock && (
              <div className="mb-1.5 flex justify-end">
                <button
                  type="button"
                  onClick={() => onPlayBlock(block.id, speechText)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-all",
                    isPlaying
                      ? "bg-primary text-primary-foreground shadow-md"
                      : "bg-secondary text-muted-foreground hover:bg-primary/10 hover:text-primary"
                  )}
                  aria-label={isPlaying ? "Arrêter la lecture" : "Écouter ce bloc"}
                >
                  {isPlaying ? (
                    <Pause className="h-3 w-3" />
                  ) : (
                    <Play className="h-3 w-3" />
                  )}
                  {isPlaying ? "Arrêt" : "Écouter"}
                </button>
              </div>
            )}

            <BlockView block={block} onQuizComplete={onQuizComplete} />

            {/* Bandeau sous-titre avec surlignage mot par mot */}
            <AnimatePresence>
              {isPlaying && speechText && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.2 }}
                >
                  <SubtitleStrip text={speechText} charIdx={activeCharIdx ?? -1} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}

// ── Bandeau sous-titre ──────────────────────────────────────

function SubtitleStrip({ text, charIdx }: { text: string; charIdx: number }) {
  const words = React.useMemo(() => {
    const result: Array<{ text: string; start: number }> = [];
    const re = /\S+/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      result.push({ text: m[0], start: m.index });
    }
    return result;
  }, [text]);

  return (
    <div className="mt-2 rounded-xl border bg-black/85 px-4 py-3 text-sm leading-relaxed text-white backdrop-blur-sm dark:bg-black/60">
      {words.map((w, i) => {
        const nextStart = words[i + 1]?.start ?? text.length;
        const active = charIdx >= 0 && charIdx >= w.start && charIdx < nextStart;
        return (
          <React.Fragment key={i}>
            {i > 0 && " "}
            <span
              className={cn(
                "transition-colors duration-75",
                active && "rounded bg-yellow-400 px-0.5 font-semibold text-black"
              )}
            >
              {w.text}
            </span>
          </React.Fragment>
        );
      })}
    </div>
  );
}

// ── Vue d'un bloc ───────────────────────────────────────────

const TEXT_COL = "max-w-3xl mx-auto";

function BlockView({
  block,
  onQuizComplete,
}: {
  block: LessonBlock;
  onQuizComplete?: (score: number, total: number) => void;
}) {
  const style = blockStyleToCss(block.style);

  switch (block.type) {
    case "heading": {
      const Tag = (`h${block.level}` as unknown) as keyof JSX.IntrinsicElements;
      const cls = cn(
        TEXT_COL,
        "font-bold tracking-tight",
        !block.style?.fontSize && block.level === 1 && "text-3xl",
        !block.style?.fontSize && block.level === 2 && "text-2xl",
        !block.style?.fontSize && block.level === 3 && "text-xl"
      );
      return block.html ? (
        <Tag
          style={style}
          className={cls}
          dangerouslySetInnerHTML={{ __html: sanitizeHtml(block.html) }}
        />
      ) : (
        <Tag style={style} className={cls}>
          {block.content}
        </Tag>
      );
    }
    case "text":
      return block.html ? (
        <div
          style={style}
          className={cn(TEXT_COL, "rich-content space-y-4 leading-relaxed text-foreground/90")}
          dangerouslySetInnerHTML={{ __html: sanitizeHtml(block.html) }}
        />
      ) : (
        <div style={style} className={cn(TEXT_COL, "space-y-4 leading-relaxed text-foreground/90")}>
          {block.content.split("\n\n").map((para, i) => (
            <p key={i}>{para}</p>
          ))}
        </div>
      );
    case "image": {
      const imgStyle: React.CSSProperties = {
        textAlign: block.style?.align,
        ...(block.style?.maxWidth ? { maxWidth: block.style.maxWidth, margin: "0 auto" } : {}),
      };
      return (
        <figure className="space-y-2" style={imgStyle}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={block.url} alt={block.caption ?? ""} className="w-full rounded-xl border" />
          {block.caption && (
            <figcaption style={{ color: style.color }} className="text-center text-sm text-muted-foreground">
              {block.caption}
            </figcaption>
          )}
        </figure>
      );
    }
    case "embed": {
      const embedWidth = block.width ?? block.style?.maxWidth;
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
          <iframe
            srcDoc={block.html}
            title={block.title ?? "Contenu intégré"}
            sandbox="allow-scripts allow-same-origin allow-popups allow-forms allow-presentation"
            className="w-full bg-white"
            style={{ height: block.height ?? 400 }}
          />
        </div>
      );
    }
    case "video": {
      const ytId = extractYoutubeId(block.url);
      const src = ytId ? `https://www.youtube.com/embed/${ytId}` : block.url;
      const isFile = !ytId && /\.(mp4|webm|ogg)(\?|$)/i.test(block.url);
      const videoStyle: React.CSSProperties = block.style?.maxWidth
        ? { maxWidth: block.style.maxWidth, margin: "0 auto" }
        : {};
      return (
        <div className="overflow-hidden rounded-xl border bg-black" style={videoStyle}>
          {isFile ? (
            <video controls src={block.url} className="aspect-video w-full" />
          ) : (
            <iframe
              src={src}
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
    case "quiz":
      return (
        <div className={TEXT_COL}>
          <QuizView block={block} onComplete={onQuizComplete} />
        </div>
      );
  }
}

// ── Quiz interactif ─────────────────────────────────────────

function QuizView({
  block,
  onComplete,
}: {
  block: QuizBlock;
  onComplete?: (score: number, total: number) => void;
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
    <div className="glass space-y-5 rounded-xl border-2 border-primary/20 p-6">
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
