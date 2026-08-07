"use client";

import * as React from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  ChevronRight,
  Circle,
  Download,
  FileText,
  FolderDown,
  Maximize2,
  Minimize2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { AudioPlayer } from "@/components/player/audio-player";
import { LessonContent } from "@/components/player/lesson-content";
import { useBranding } from "@/components/branding-provider";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { generateCertificatePdf } from "@/lib/certificate";
import { themeToCss } from "@/lib/block-style";
import {
  DEFAULT_VOICE_SETTINGS,
  blockSpeechText,
  createSpeechEngine,
  speechSupported,
} from "@/lib/speech";
import {
  courseProgress,
  loadProgress,
  markLessonComplete,
} from "@/lib/course-store";
import type { Course } from "@/lib/types";
import { cn } from "@/lib/utils";

// ============================================================
// Lecteur de cours immersif — utilisé par l'app ET par l'embed.
// Focus Mode : masque la navigation pour une lecture plein écran.
// ============================================================

export function CoursePlayer({
  course,
  embedded = false,
  backHref = "/student",
}: {
  course: Course;
  embedded?: boolean;
  backHref?: string;
}) {
  const { branding } = useBranding();
  const allLessons = React.useMemo(
    () => course.modules.flatMap((m) => m.lessons),
    [course]
  );
  const [lessonId, setLessonId] = React.useState(allLessons[0]?.id ?? null);
  const [focusMode, setFocusMode] = React.useState(false);
  const [completedIds, setCompletedIds] = React.useState<string[]>([]);
  const [progress, setProgress] = React.useState(0);

  // --- Voix off : l'étudiant ne peut qu'activer ou couper le son ---
  const voiceSettings = course.voice ?? DEFAULT_VOICE_SETTINGS;
  const [soundOn, setSoundOn] = React.useState(false);
  const [speakingBlockId, setSpeakingBlockId] = React.useState<string | null>(null);
  const speechRef = React.useRef<ReturnType<typeof createSpeechEngine> | null>(null);

  React.useEffect(() => {
    setCompletedIds(loadProgress()[course.id]?.completedLessonIds ?? []);
    setProgress(courseProgress(course));
  }, [course]);

  const lesson = allLessons.find((l) => l.id === lessonId) ?? null;

  // Blocs sur lesquels le créateur a activé la voix
  const voiceBlocks = React.useMemo(
    () => (lesson?.blocks ?? []).filter((b) => b.voice && blockSpeechText(b)),
    [lesson]
  );

  const stopSpeech = React.useCallback(() => {
    speechRef.current?.stop();
    setSpeakingBlockId(null);
  }, []);

  const startSpeech = React.useCallback(() => {
    if (voiceBlocks.length === 0) return;
    speechRef.current = createSpeechEngine(voiceSettings);
    const texts = voiceBlocks.map((b) => blockSpeechText(b)!);
    speechRef.current.speak(texts, (i) =>
      setSpeakingBlockId(i >= 0 ? voiceBlocks[i].id : null)
    );
  }, [voiceBlocks, voiceSettings]);

  // Relance la lecture au changement de leçon si le son est actif
  React.useEffect(() => {
    stopSpeech();
    if (soundOn && voiceSettings.enabled && voiceBlocks.length > 0) startSpeech();
    return stopSpeech;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId, soundOn]);

  // Coupe la voix en quittant la page
  React.useEffect(() => stopSpeech, [stopSpeech]);

  // Le moteur neural passe par le serveur : la synthèse locale n'est
  // requise que pour le moteur « navigateur ».
  const voiceAvailable =
    voiceSettings.enabled &&
    voiceBlocks.length > 0 &&
    ((voiceSettings.engine ?? "neural") === "neural" || speechSupported());
  const lessonIndex = allLessons.findIndex((l) => l.id === lessonId);
  const isLast = lessonIndex === allLessons.length - 1;
  const courseComplete = progress >= 100;

  function completeAndNext() {
    if (!lesson) return;
    markLessonComplete(course.id, lesson.id);
    setCompletedIds(loadProgress()[course.id]?.completedLessonIds ?? []);
    setProgress(courseProgress(course));
    if (!isLast) setLessonId(allLessons[lessonIndex + 1].id);
  }

  const themeStyle = themeToCss(course.theme);
  const hasCustomBg =
    course.theme?.background_type && course.theme.background_type !== "none";

  return (
    <div className="relative flex min-h-screen flex-col" style={themeStyle}>
      {/* Voile de lisibilité au-dessus d'une image de fond */}
      {course.theme?.background_type === "image" && (
        <div
          className="pointer-events-none fixed inset-0 z-0 bg-background"
          style={{ opacity: course.theme.overlay_opacity ?? 0.8 }}
        />
      )}
      <div className={cn("relative z-10 flex min-h-screen flex-col", hasCustomBg && "")}>
      {/* Barre supérieure */}
      <header className="glass sticky top-0 z-40 border-b">
        <div className="flex h-14 items-center gap-3 px-4">
          {!embedded && (
            <Button variant="ghost" size="icon" asChild aria-label="Retour">
              <Link href={backHref}>
                <ArrowLeft className="h-4 w-4" />
              </Link>
            </Button>
          )}
          <span className="truncate text-sm font-semibold">{course.title}</span>
          <div className="ml-auto flex w-40 items-center gap-2 sm:w-56">
            <Progress value={progress} className="h-1.5" />
            <span className="whitespace-nowrap text-xs font-medium text-primary">
              {progress}%
            </span>
          </div>
          {voiceAvailable && (
            <Button
              variant={soundOn ? "default" : "ghost"}
              size="icon"
              onClick={() => setSoundOn((v) => !v)}
              aria-label={soundOn ? "Couper la voix off" : "Activer la voix off"}
              title={soundOn ? "Couper la voix off" : "Activer la voix off"}
            >
              {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setFocusMode(!focusMode)}
            aria-label={focusMode ? "Quitter le mode focus" : "Mode focus"}
          >
            {focusMode ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </Button>
        </div>
      </header>

      <div className="flex flex-1">
        {/* Plan du cours */}
        <AnimatePresence initial={false}>
          {!focusMode && (
            <motion.aside
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 300, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className="scrollbar-thin sticky top-14 hidden h-[calc(100vh-3.5rem)] shrink-0 overflow-y-auto border-r lg:block"
              style={{
                background: course.theme?.sidebar_bg,
                fontSize: course.theme?.sidebar_font_size,
              }}
            >
              <div className="space-y-4 p-4">
                {course.modules.map((mod, mi) => (
                  <div key={mod.id}>
                    <p
                      className="mb-1.5 px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                      style={{
                        color: course.theme?.sidebar_title_color,
                        fontSize: course.theme?.sidebar_font_size
                          ? course.theme.sidebar_font_size * 0.8
                          : undefined,
                      }}
                    >
                      Module {mi + 1} · {mod.title}
                    </p>
                    <div className="space-y-0.5">
                      {mod.lessons.map((l) => {
                        const done = completedIds.includes(l.id);
                        const active = l.id === lessonId;
                        return (
                          <button
                            key={l.id}
                            type="button"
                            onClick={() => setLessonId(l.id)}
                            style={{
                              color: active
                                ? course.theme?.sidebar_active_color
                                : course.theme?.sidebar_text_color,
                              fontSize: course.theme?.sidebar_font_size,
                            }}
                            className={cn(
                              "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors",
                              active
                                ? "bg-primary/10 font-medium text-primary"
                                : "text-muted-foreground hover:bg-secondary"
                            )}
                          >
                            {done ? (
                              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                            ) : (
                              <Circle className="h-4 w-4 shrink-0 opacity-40" />
                            )}
                            <span className="truncate">{l.title}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </motion.aside>
          )}
        </AnimatePresence>

        {/* Contenu de la leçon */}
        <main className="flex-1">
          <div className={cn("mx-auto px-6 py-10", focusMode ? "max-w-2xl" : "max-w-3xl")}>
            <AnimatePresence mode="wait">
              {lesson ? (
                <motion.article
                  key={lesson.id}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                  className="space-y-6"
                >
                  {(lesson.audio_url || lesson.subtitles_vtt_fr) && lesson.audio_url && (
                    <AudioPlayer
                      src={lesson.audio_url}
                      vttFr={lesson.subtitles_vtt_fr}
                      vttEn={lesson.subtitles_vtt_en}
                    />
                  )}

                  <LessonContent
                    blocks={lesson.blocks}
                    speakingBlockId={soundOn ? speakingBlockId : null}
                  />

                  {/* Supports de cours téléchargeables */}
                  {(lesson.attachments?.length ?? 0) > 0 && (
                    <div className="glass rounded-xl border p-5">
                      <p className="mb-3 flex items-center gap-2 text-sm font-semibold">
                        <FolderDown className="h-4 w-4 text-primary" />
                        Supports de cours
                      </p>
                      <ul className="space-y-2">
                        {lesson.attachments!.map((att) => (
                          <li key={att.id}>
                            <a
                              href={att.url}
                              download={att.name}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="group flex items-center gap-3 rounded-lg border p-3 text-sm transition-all hover:border-primary/40 hover:bg-primary/5"
                            >
                              <FileText className="h-4 w-4 shrink-0 text-primary" />
                              <span className="min-w-0 flex-1 truncate font-medium">
                                {att.name}
                              </span>
                              {att.size != null && (
                                <span className="shrink-0 text-xs text-muted-foreground">
                                  {(att.size / 1024).toFixed(0)} Ko
                                </span>
                              )}
                              <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-primary opacity-70 transition-opacity group-hover:opacity-100">
                                <Download className="h-3.5 w-3.5" /> Télécharger
                              </span>
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-3 border-t pt-6">
                    <Button variant="gradient" size="lg" onClick={completeAndNext}>
                      <CheckCircle2 className="h-4 w-4" />
                      {isLast ? "Terminer le cours" : "Valider et continuer"}
                      {!isLast && <ChevronRight className="h-4 w-4" />}
                    </Button>
                    {completedIds.includes(lesson.id) && (
                      <span className="text-sm text-emerald-500">Leçon validée ✓</span>
                    )}
                  </div>
                </motion.article>
              ) : (
                <p className="text-muted-foreground">Ce cours ne contient pas encore de leçon.</p>
              )}
            </AnimatePresence>

            {/* Certificat en fin de parcours */}
            <AnimatePresence>
              {courseComplete && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: 20 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                  className="glass mt-10 space-y-4 rounded-2xl border-2 border-primary/30 p-8 text-center"
                >
                  <motion.div
                    animate={{ rotate: [0, -8, 8, 0] }}
                    transition={{ duration: 1.2, delay: 0.4 }}
                    className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-[hsl(var(--brand-primary))] to-[hsl(var(--brand-secondary))] text-white shadow-xl shadow-primary/30"
                  >
                    <Award className="h-8 w-8" />
                  </motion.div>
                  <h2 className="text-2xl font-bold">Félicitations ! 🎉</h2>
                  <p className="mx-auto max-w-md text-muted-foreground">
                    Vous avez complété <span className="font-medium text-foreground">{course.title}</span>.
                    Votre certificat de réussite est prêt.
                  </p>
                  <Button
                    variant="gradient"
                    size="lg"
                    onClick={() =>
                      generateCertificatePdf({
                        studentName: "Sam Lefèvre",
                        courseTitle: course.title,
                        orgName: branding.name,
                        primaryColor: branding.primaryColor,
                      })
                    }
                  >
                    <Award className="h-4 w-4" /> Télécharger mon certificat PDF
                  </Button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </main>
        </div>
      </div>
    </div>
  );
}
