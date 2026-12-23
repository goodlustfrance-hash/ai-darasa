"use client";

import { useMenuMobile } from "@/components/navigation-mobile";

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
  List,
  Maximize2,
  Minimize2,
  Trophy,
  X,
} from "lucide-react";
import { AudioPlayer } from "@/components/player/audio-player";
import { CourseComplete } from "@/components/player/course-complete";
import { LessonContent } from "@/components/player/lesson-content";
import { Formateur } from "@/components/player/formateur";
import { useBranding } from "@/components/branding-provider";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { generateCertificatePdf } from "@/lib/certificate";
import { themeToCss } from "@/lib/block-style";
import {
  DEFAULT_VOICE_SETTINGS,
  blockSpeechText,
  createSpeechEngine,
  prendreLaParole,
} from "@/lib/speech";
import type { SpeechController } from "@/lib/speech";
import {
  ajouterTempsPasse,
  courseProgress,
  dateDeFin,
  fusionnerLeconsTerminees,
  loadProgress,
  markLessonComplete,
  reinitialiserProgression,
  tempsPasse,
} from "@/lib/course-store";
import { exercicesDuCours } from "@/lib/exercices";
import type { EnvoiExercice } from "@/lib/exercices";
import { chargerMesEnvois, envoyerReponse } from "@/lib/exercices-client";
import type { RoleExercice } from "@/lib/exercices-client";
import { fetchSessionUser } from "@/lib/role";
import { libelleNiveau } from "@/lib/types";
import type { Course } from "@/lib/types";
import { cn } from "@/lib/utils";
import { choisirReprise } from "@/lib/reprise";
import { useReprise } from "./use-reprise";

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
  const [lessonId, setLessonId] = React.useState<string | null>(null);
  const [charge, setCharge] = React.useState(false);
  const { article, positionInitiale, noter } = useReprise(course.id, lessonId);
  function ouvrirLecon(id: string) {
    setShowOutline(false);
    window.scrollTo({ top: 0, behavior: "instant" });
    setLessonId(id);
    noter({ lecon: id });
  }
  const [focusMode, setFocusMode] = React.useState(false);
  const [showOutline, setShowOutline] = React.useState(false);
  useMenuMobile(showOutline && !focusMode, setShowOutline, 1024);
  const [completedIds, setCompletedIds] = React.useState<string[]>([]);
  /**
   * Résultats de quiz de la session, cumulés sur toute la formation.
   *
   * Par quiz et non par question : refaire un quiz remplace son résultat au
   * lieu de s'ajouter au précédent, sans quoi s'entraîner ferait gonfler
   * indéfiniment le nombre de réponses.
   */
  const [resultatsQuiz, setResultatsQuiz] = React.useState<Record<string, { justes: number; total: number }>>({});
  const [progress, setProgress] = React.useState(0);
  /** Écran de fin : ouvert à la validation de la dernière leçon. */
  const [finAffichee, setFinAffichee] = React.useState(false);
  const [secondes, setSecondes] = React.useState(0);

  /**
   * Nom porté par le certificat.
   *
   * Il était écrit en dur — « Sam Lefèvre », un nom de démonstration. Tout le
   * monde téléchargeait donc le diplôme de quelqu'un d'autre.
   */
  const [nomEtudiant, setNomEtudiant] = React.useState("");
  React.useEffect(() => {
    fetchSessionUser().then((u) => setNomEtudiant(u?.name || u?.email || ""));
  }, []);

  /**
   * Les réponses aux exercices de la formation.
   *
   * Chargées une fois pour tout le cours : passer d'une leçon à l'autre ne
   * doit pas faire clignoter une réponse déjà rendue. « anonyme » tant qu'on
   * ne sait pas — et pour de bon dans une intégration sans connexion —, ce
   * qui laisse les exercices à l'état de simples textes.
   */
  const [exos, setExos] = React.useState<{ role: RoleExercice; envois: EnvoiExercice[] }>({
    role: "anonyme",
    envois: [],
  });
  React.useEffect(() => {
    let actif = true;
    chargerMesEnvois(course.id)
      .then((r) => actif && setExos(r))
      .catch(() => {});
    return () => {
      actif = false;
    };
  }, [course.id]);

  const envoyerExercice = React.useCallback(
    async (blockId: string, reponse: string) => {
      const exercice = exercicesDuCours(course).find((x) => x.blockId === blockId);
      if (!exercice) throw new Error("Cet exercice n'existe plus dans la leçon. Rechargez la page.");
      const envoi = await envoyerReponse(
        {
          courseId: course.id,
          blockId,
          lessonId: exercice.lessonId,
          lecon: exercice.lessonTitle,
          consigne: exercice.consigne,
          formation: course.title,
        },
        reponse
      );
      // Une réponse modifiée garde son identifiant : elle remplace l'ancienne
      // au lieu de s'y ajouter.
      setExos((prec) => ({
        ...prec,
        envois: [...prec.envois.filter((e) => e.id !== envoi.id), envoi].sort(
          (a, b) => a.tentative - b.tentative
        ),
      }));
    },
    [course]
  );

  // ── Détection responsive : sidebar plan de cours visible sur lg+ ──
  const [isLg, setIsLg] = React.useState(false);
  React.useEffect(() => {
    const update = () => setIsLg(window.innerWidth >= 1024);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const voiceSettings = course.voice ?? DEFAULT_VOICE_SETTINGS;

  // ── Lecture par bloc — voix configurée dans le builder ──
  const [activeBlockId, setActiveBlockId] = React.useState<string | null>(null);
  const engineRef = React.useRef<SpeechController | null>(null);

  const stopBlockAudio = React.useCallback(() => {
    engineRef.current?.stop();
    engineRef.current = null;
    setActiveBlockId(null);
  }, []);

  // Fermer le plan au changement de leçon
  React.useEffect(() => { setShowOutline(false); }, [lessonId]);

  // Arrêt au changement de leçon ou démontage
  React.useEffect(() => { stopBlockAudio(); }, [lessonId, stopBlockAudio]);
  React.useEffect(() => stopBlockAudio, [stopBlockAudio]);

  function playBlock(blockId: string, text: string) {
    if (activeBlockId === blockId) {
      stopBlockAudio();
      return;
    }
    stopBlockAudio();

    const engine = createSpeechEngine(voiceSettings);
    engineRef.current = engine;
    setActiveBlockId(blockId);
    // Un diaporama en cours de lecture se tait, et réciproquement : deux
    // voix superposées ne s'écoutent ni l'une ni l'autre.
    prendreLaParole({
      stop: () => engine.stop(),
      interrompu: () => {
        if (engineRef.current === engine) engineRef.current = null;
        setActiveBlockId((actuel) => (actuel === blockId ? null : actuel));
      },
    });

    engine.speak([text], (idx) => {
      if (idx < 0) setActiveBlockId(null);
    });
  }

  React.useEffect(() => {
    setCompletedIds(loadProgress()[course.id]?.completedLessonIds ?? []);
    setProgress(courseProgress(course));
    setSecondes(tempsPasse(course.id));
  }, [course]);

  /**
   * Reprise sur un autre appareil.
   *
   * L'avancement vit dans le navigateur ; le serveur en garde la copie que le
   * lecteur lui remonte. Un apprenant qui ouvre le lien de son formateur sur
   * son téléphone puis continue sur un ordinateur repartait de zéro sur le
   * second. On relit donc la copie, et on ajoute ce qui manque ici. Sans
   * session, sans inscription ou sans réseau : rien ne change, et rien ne
   * casse.
   */
  React.useEffect(() => {
    let actif = true;
    const controle = new AbortController();
    const limite = window.setTimeout(() => controle.abort(), 5000);
    fetch(`/api/enrollments/progression?course_id=${encodeURIComponent(course.id)}`, {
      cache: "no-store",
      signal: controle.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((d: { lecons_terminees?: unknown; reprise?: unknown } | null) => {
        if (!actif) return;
        const duServeur = Array.isArray(d?.lecons_terminees)
          ? d.lecons_terminees.filter((v): v is string => typeof v === "string") : [];
        const lecons = course.modules.flatMap((m) => m.lessons.map((l) => l.id));
        fusionnerLeconsTerminees(course.id, duServeur, lecons);
        const local = loadProgress()[course.id];
        const faites = local?.completedLessonIds ?? duServeur;
        const reprise = choisirReprise(lecons, faites, d?.reprise);
        positionInitiale.current = reprise;
        setLessonId(reprise?.lecon ?? null);
        setCompletedIds(faites);
        setProgress(courseProgress(course));
        setCharge(true);
      })
      .finally(() => window.clearTimeout(limite));
    return () => {
      actif = false;
      controle.abort();
      window.clearTimeout(limite);
    };
  }, [course, positionInitiale]);

  /**
   * Temps passé sur la formation.
   *
   * Compté seulement quand l'onglet est au premier plan : un onglet laissé
   * ouvert pendant la nuit annoncerait sinon huit heures de travail. Le pas
   * de quinze secondes suffit — l'écran de fin affiche des minutes.
   */
  React.useEffect(() => {
    const PAS = 15;
    const minuteur = window.setInterval(() => {
      if (document.hidden) return;
      ajouterTempsPasse(course.id, PAS);
      setSecondes((s) => s + PAS);
    }, PAS * 1000);
    return () => window.clearInterval(minuteur);
  }, [course.id]);

  const lesson = allLessons.find((l) => l.id === lessonId) ?? null;

  const lessonIndex = allLessons.findIndex((l) => l.id === lessonId);
  const isLast = lessonIndex === allLessons.length - 1;
  const courseComplete = progress >= 100;

  /**
   * Remonte l'avancement au serveur.
   *
   * Sans cela, la progression ne quittait jamais le navigateur de
   * l'étudiant : le formateur lisait « 0 % » sur une formation terminée. Un
   * échec est sans conséquence — l'avancement local reste juste, et le
   * prochain envoi rattrapera.
   */
  const envoyerProgression = React.useCallback(
    (avancement: number, terminees: string[], quiz: Record<string, { justes: number; total: number }>) => {
      const cumul = Object.values(quiz).reduce(
        (a, r) => ({ justes: a.justes + r.justes, total: a.total + r.total }),
        { justes: 0, total: 0 }
      );
      fetch("/api/enrollments/progression", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          course_id: course.id,
          progression: avancement,
          lecons_terminees: terminees,
          ...(cumul.total > 0 ? { quiz_justes: cumul.justes, quiz_total: cumul.total } : {}),
        }),
        keepalive: true,
      }).catch(() => {});
    },
    [course.id]
  );

  function completeAndNext() {
    if (!lesson) return;
    markLessonComplete(course.id, lesson.id);
    const terminees = loadProgress()[course.id]?.completedLessonIds ?? [];
    const avancement = courseProgress(course);
    setCompletedIds(terminees);
    setProgress(avancement);
    envoyerProgression(avancement, terminees, resultatsQuiz);
    if (avancement >= 100) {
      dateDeFin(course.id); // fige la date d'achèvement au premier passage
      setFinAffichee(true);
      return;
    }
    if (!isLast) ouvrirLecon(allLessons[lessonIndex + 1].id);
  }

  /** Cumul des QCM de la formation, pour l'écran de fin. */
  const bilanQuiz = React.useMemo(
    () =>
      Object.values(resultatsQuiz).reduce(
        (a, r) => ({ justes: a.justes + r.justes, total: a.total + r.total }),
        { justes: 0, total: 0 }
      ),
    [resultatsQuiz]
  );

  function telechargerCertificat() {
    return generateCertificatePdf({
      studentName: nomEtudiant,
      courseTitle: course.title,
      orgName: branding.name,
      primaryColor: branding.primaryColor,
      logoUrl: branding.logoUrl,
      level: libelleNiveau(course.level),
      date: new Date(dateDeFin(course.id)),
    });
  }

  /**
   * Recommencer : l'avancement local repart de zéro, celui du serveur non.
   *
   * Le formateur a constaté que la formation avait été menée à son terme ;
   * refaire le parcours pour réviser ne doit pas effacer ce constat.
   */
  function recommencer() {
    reinitialiserProgression(course.id);
    setCompletedIds([]);
    setProgress(0);
    setSecondes(0);
    setResultatsQuiz({});
    setFinAffichee(false);
    if (allLessons[0]) ouvrirLecon(allLessons[0].id);
  }

  /** Un quiz vient d'être validé. */
  function enregistrerQuiz(blocId: string, justes: number, total: number) {
    setResultatsQuiz((prec) => {
      const suivant = { ...prec, [blocId]: { justes, total } };
      envoyerProgression(courseProgress(course), completedIds, suivant);
      return suivant;
    });
  }

  // Vérifie si au moins un bloc de la leçon a la voix activée
  const hasVoiceBlocks = React.useMemo(
    () => (lesson?.blocks ?? []).some((b) => b.voice && blockSpeechText(b)),
    [lesson]
  );

  if (!charge) return <div aria-busy="true" className="min-h-screen" />;
  const themeStyle = themeToCss(course.theme);
  const hasCustomBg = course.theme?.background_type && course.theme.background_type !== "none";

  return (
    <div className="campus-lecteur relative flex min-h-screen flex-col" style={themeStyle}>
      {course.theme?.background_type === "image" && (
        <div
          className="pointer-events-none fixed inset-0 z-0 bg-background"
          style={{ opacity: course.theme.overlay_opacity ?? 0.8 }}
        />
      )}
      <div className={cn("relative z-10 flex min-h-screen flex-col", hasCustomBg && "")}>

        {/* Barre supérieure */}
        <header data-barre-lecteur className="glass sticky top-0 z-40 border-b">
          <div className="flex h-14 items-center gap-1 px-3 sm:gap-3 sm:px-4">
            {!embedded && (
              <Button variant="ghost" size="icon" asChild aria-label="Retour" className="shrink-0">
                <Link href={backHref}>
                  <ArrowLeft className="h-4 w-4" />
                </Link>
              </Button>
            )}
            {/* Bouton plan du cours — mobile uniquement */}
            {!focusMode && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setShowOutline((v) => !v)}
                aria-expanded={showOutline} aria-label="Plan du cours"
                className="shrink-0 lg:hidden"
              >
                {showOutline ? <X className="h-4 w-4" /> : <List className="h-4 w-4" />}
              </Button>
            )}
            <span className="min-w-0 flex-1 truncate text-sm font-semibold"><span className="max-[480px]:sr-only">{course.title}</span></span>
            {lesson && <Formateur key={course.id + "/" + lesson.id} course={course} lesson={lesson}
              contact={exos.role === "apprenant"} />}
            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
              <div className="flex w-16 min-[380px]:w-20 items-center gap-1 sm:w-40">
                <Progress value={progress} className="h-1.5" />
                <span className="whitespace-nowrap text-xs font-medium text-primary">{progress}%</span>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setFocusMode(!focusMode)}
                aria-label={focusMode ? "Quitter le mode focus" : "Mode focus"}
                className="shrink-0"
              >
                {focusMode ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </Button>
            </div>
          </div>
        </header>

        {/* ── Tiroir plan du cours — mobile uniquement ── */}
        <AnimatePresence>
          {showOutline && !focusMode && !isLg && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-30 bg-black/50 lg:hidden"
                onClick={() => setShowOutline(false)}
              />
              <motion.div
                initial={{ x: "-100%" }}
                animate={{ x: 0 }}
                exit={{ x: "-100%" }}
                transition={{ type: "spring", stiffness: 350, damping: 35 }}
                className="scrollbar-thin fixed left-0 top-14 z-40 h-[calc(100dvh-3.5rem)] w-72 overflow-y-auto overscroll-contain border-r bg-background/95 p-4 backdrop-blur-md lg:hidden"
              >
                <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Plan du cours
                </p>
                <div className="space-y-4">
                  {course.modules.map((mod, mi) => (
                    <div key={mod.id}>
                      <p className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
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
                              onClick={() => ouvrirLecon(l.id)}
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
              </motion.div>
            </>
          )}
        </AnimatePresence>

        <div className="flex flex-1 overflow-hidden">
          {/* Plan du cours — uniquement sur écrans lg+ en JS (pas de CSS hidden) */}
          <AnimatePresence initial={false}>
            {!focusMode && isLg && (
              <motion.aside
                initial={{ width: 0, opacity: 0 }}
                animate={{ width: 280, opacity: 1 }}
                exit={{ width: 0, opacity: 0 }}
                transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                className="campus-modules scrollbar-thin sticky top-14 h-[calc(100vh-3.5rem)] shrink-0 overflow-x-hidden overflow-y-auto border-r"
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
                              aria-current={active ? "step" : undefined}
                              onClick={() => ouvrirLecon(l.id)}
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
          <main className="min-w-0 flex-1 overflow-x-hidden">
            <div className="px-4 py-8 sm:px-6 sm:py-10">
              <AnimatePresence mode="wait">
                {lesson ? (
                  <motion.article
                    ref={article}
                    key={lesson.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -12 }}
                    transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                    className="space-y-6"
                  >
                    {lesson.audio_url && (
                      <AudioPlayer
                        src={lesson.audio_url}
                        vttFr={lesson.subtitles_vtt_fr}
                        vttEn={lesson.subtitles_vtt_en}
                      />
                    )}

                    <LessonContent
                      blocks={lesson.blocks}
                      voix={voiceSettings}
                      activeBlockId={activeBlockId}
                      onPlayBlock={hasVoiceBlocks ? playBlock : undefined}
                      onQuizComplete={enregistrerQuiz}
                      exercices={
                        exos.role === "anonyme"
                          ? undefined
                          : { role: exos.role, envois: exos.envois, envoyer: envoyerExercice }
                      }
                    />

                    {/* Supports téléchargeables */}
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
                                <span className="min-w-0 flex-1 truncate font-medium">{att.name}</span>
                                {att.size != null && (
                                  <span className="shrink-0 text-xs text-muted-foreground">
                                    {(att.size / 1024).toFixed(0)} Ko
                                  </span>
                                )}
                                <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-primary opacity-70 group-hover:opacity-100">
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
                      Vous avez complété{" "}
                      <span className="font-medium text-foreground">{course.title}</span>.
                    </p>
                    <div className="flex flex-wrap justify-center gap-2">
                      <Button variant="gradient" size="lg" onClick={telechargerCertificat}>
                        <Award className="h-4 w-4" /> Télécharger mon certificat PDF
                      </Button>
                      <Button variant="outline" size="lg" onClick={() => setFinAffichee(true)}>
                        <Trophy className="h-4 w-4" /> Revoir mes résultats
                      </Button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </main>
        </div>
      </div>

      {/* Écran de fin — plein cadre, par-dessus le lecteur */}
      <AnimatePresence>
        {finAffichee && (
          <CourseComplete
            titreFormation={course.title}
            leconsFaites={completedIds.length}
            leconsTotal={allLessons.length}
            secondes={secondes}
            termineLe={new Date(dateDeFin(course.id))}
            quiz={bilanQuiz.total > 0 ? bilanQuiz : null}
            accueilHref={backHref}
            onFermer={() => setFinAffichee(false)}
            onRecommencer={recommencer}
            onCertificat={telechargerCertificat}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
