"use client";

import { demoCourses } from "./demo-data";
import type { AIGeneratedCourse, Course, CourseVoiceSettings, LessonBlock } from "./types";
import { enTexte } from "./normaliser-blocs";
import { INTITULES, langueValide } from "./langue-formation";
import type { LangueFormation } from "./langue-formation";
import { versDiapositives } from "./diaporama";
import { contientBalisage, versHtml, versTextePlat } from "./texte-riche";

// ============================================================
// Store local de cours (mode démo) : fusionne les cours de
// démonstration avec les cours créés/édités, persistés en
// localStorage. En production, les données viennent de Neon via lib/course-service.ts.
// ============================================================

const STORAGE_KEY = "ai-darasa-courses";

export function loadCourses(): Course[] {
  if (typeof window === "undefined") return demoCourses;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    const localCourses: Course[] = saved ? JSON.parse(saved) : [];
    // Les éditions locales priment, mais héritent des visuels de démo si absents
    const merged = localCourses.map((c) => {
      const demo = demoCourses.find((d) => d.id === c.id);
      return demo ? { ...c, cover_image: c.cover_image ?? demo.cover_image } : c;
    });
    const localIds = new Set(merged.map((c) => c.id));
    return [...merged, ...demoCourses.filter((c) => !localIds.has(c.id))];
  } catch {
    return demoCourses;
  }
}

export function getCourse(courseId: string): Course | undefined {
  return loadCourses().find((c) => c.id === courseId);
}

/**
 * Enregistrement dans le navigateur (mode démonstration).
 * Laisse remonter les erreurs — notamment le dépassement de quota,
 * qui faisait auparavant disparaître le cours sans le moindre message.
 */
export function saveCourse(course: Course) {
  if (typeof window === "undefined") return;
  const saved = localStorage.getItem(STORAGE_KEY);
  let localCourses: Course[] = [];
  try {
    localCourses = saved ? JSON.parse(saved) : [];
  } catch {
    localCourses = []; // données corrompues : on repart proprement
  }
  const idx = localCourses.findIndex((c) => c.id === course.id);
  if (idx >= 0) localCourses[idx] = course;
  else localCourses.unshift(course);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(localCourses));
}

let counter = 0;
function uid(prefix: string) {
  counter += 1;
  return `${prefix}-${Date.now()}-${counter}-${Math.random().toString(36).slice(2, 6)}`;
}

// Il n'y a plus d'image « de repli » fabriquée à l'affichage.
//
// Sans clé d'images, chaque illustration était une adresse du service gratuit
// Pollinations, que le navigateur de CHAQUE étudiant appelait à CHAQUE
// ouverture de la leçon. Mesuré le 16 novembre 2026 : ce service n'accorde
// plus qu'une image toutes les 45 secondes par adresse IP, et répond sinon
// 402 — ou, dans un navigateur, une affiche « At its limit right now ». Une
// leçon avec une couverture, une illustration et deux diapositives imagées
// en demandait quatre d'un coup : trois arrivaient cassées, chez tous les
// apprenants, sans que le formateur ne voie rien depuis son poste.
//
// Une illustration existe donc si elle a été PRODUITE et rangée ; sinon la
// leçon s'en passe, ce qui vaut mieux qu'un cadre cassé.

type LeconIA = AIGeneratedCourse["modules"][number]["lessons"][number];

/**
 * L'illustration a-t-elle sa place dans cette leçon ?
 *
 * `besoin_image` est le jugement de l'IA. Il est absent des cours générés
 * avant cette règle : on retombe alors sur l'ancien critère — un prompt
 * fourni valait demande — pour ne pas dépouiller un cours déjà produit.
 */
function veutImage(lesson: LeconIA): boolean {
  // Seule une image réellement produite compte : voir la note plus haut.
  return Boolean(lesson.image_url);
}

/** Même raisonnement pour la vidéo. */
function veutVideo(lesson: LeconIA): boolean {
  if (typeof lesson.besoin_video === "boolean") {
    return lesson.besoin_video && Boolean(lesson.video_search);
  }
  return Boolean(lesson.video_search);
}

/** Options d'assemblage d'un cours généré. */
export interface OptionsAssemblage {
  /**
   * Voix off du cours. Renseignée, elle est ACTIVÉE d'emblée : réglages
   * posés sur le cours, lecture proposée sur chaque texte.
   *
   * Un cours généré sortait muet. La voix existait, mais il fallait la
   * découvrir dans l'onglet Apparence puis l'activer bloc par bloc — sur un
   * cours de quinze leçons, une trentaine de clics que personne ne faisait.
   */
  voix?: Pick<CourseVoiceSettings, "lang" | "voice_id"> | null;
  /** Langue de rédaction : elle règle les intitulés posés par l'assemblage. */
  langue?: LangueFormation;
}

/** Convertit la sortie JSON de Gemini en entité Course complète (blocs inclus).
 *  `userMedia` : médias fournis par le formateur — placés en priorité dans les
 *  leçons via media_ids ; les médias IA ne comblent que les leçons sans média. */
export function aiCourseToEntity(
  ai: AIGeneratedCourse,
  orgId = "org-acme",
  userMedia: import("./types").UserMedia[] = [],
  options: OptionsAssemblage = {}
): Course {
  const avecVoix = Boolean(options.voix);
  const langue = langueValide(options.langue ?? options.voix?.lang);
  const intitules = INTITULES[langue];
  const mediaById = new Map(userMedia.map((m) => [m.id, m]));
  const courseId = uid("course");
  const gradients = [
    "from-violet-500 via-purple-500 to-cyan-400",
    "from-rose-500 via-pink-500 to-orange-400",
    "from-emerald-500 via-teal-500 to-blue-500",
    "from-amber-500 via-orange-500 to-red-400",
  ];
  // Couverture par défaut pour les cours générés (modifiable dans l'éditeur)
  const covers = [
    "https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=1200&q=60",
    "https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=1200&q=60",
    "https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=1200&q=60",
    "https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&w=1200&q=60",
  ];
  const pick = Math.floor(Math.random() * gradients.length);

  return {
    id: courseId,
    org_id: orgId,
    title: ai.title,
    description: ai.description,
    objectives: ai.objectives,
    cover_gradient: gradients[pick],
    // Couverture générée par IA si Gemini a fourni un prompt, sinon photo par défaut
    // La couverture produite par le routeur prime ; sans clé d'images, le
    // service gratuit prend le relais, et à défaut une photo de la banque.
    cover_image: ai.cover_image_url || covers[pick],
    is_published: false,
    created_at: new Date().toISOString(),
    lang: langue,
    ...(options.voix
      ? {
          voice: {
            enabled: true,
            lang: options.voix.lang,
            voice_id: options.voix.voice_id,
            rate: 1,
            pitch: 1,
            // Jamais de lecture automatique : un cours qui se met à parler
            // tout seul à l'ouverture, au bureau ou dans un train, est la
            // première raison pour laquelle on coupe le son pour de bon.
            autoplay: false,
            engine: "neural" as const,
          },
        }
      : {}),
    modules: ai.modules.map((mod, mi) => {
      const moduleId = uid("mod");
      return {
        id: moduleId,
        course_id: courseId,
        title: mod.title,
        order: mi,
        lessons: mod.lessons.map((lesson, li) => {
          const blocks: LessonBlock[] = [
            { id: uid("blk"), type: "heading", content: lesson.title, level: 1 },
          ];

          // Le diaporama commenté ouvre la leçon : deux minutes de vue
          // d'ensemble, écoutées, avant le détail à lire. Placé après le
          // texte il ne servirait plus qu'à répéter ce qu'on vient de lire.
          if (lesson.diaporama?.length) {
            blocks.push({
              id: uid("blk"),
              type: "diaporama",
              title: intitules.diaporama,
              slides: versDiapositives(lesson.diaporama),
            });
          }

          // 1) Médias du formateur affectés à cette leçon par l'IA
          const assigned = (lesson.media_ids ?? [])
            .map((id) => mediaById.get(id))
            .filter((m): m is NonNullable<typeof m> => Boolean(m));
          const hasUserImage = assigned.some((m) => m.kind === "image");
          const hasUserVideo = assigned.some((m) => m.kind === "video");

          for (const media of assigned) {
            if (media.kind === "image") {
              blocks.push({
                id: uid("blk"),
                type: "image",
                url: media.url,
                caption: media.label,
              });
            }
          }

          // 2) Illustration IA seulement si aucune image du formateur ET si
          // l'IA a jugé qu'elle servait. Une image était ajoutée à CHAQUE
          // leçon : un cours de quinze leçons repartait avec quinze
          // infographies décoratives, dont la plupart n'apprenaient rien.
          if (!hasUserImage && veutImage(lesson)) {
            blocks.push({
              id: uid("blk"),
              type: "image",
              url: lesson.image_url ?? "",
              caption: lesson.image_caption ?? "",
            });
          }

          // Le texte rédigé porte un balisage léger — intertitres, gras,
          // listes. Il est converti en HTML pour l'affichage, et conservé
          // EN CLAIR dans `content` : c'est cette version que lit la voix
          // off, et une synthèse vocale prononcerait les astérisques.
          const brut = enTexte(lesson.text_content);
          blocks.push(
            contientBalisage(brut)
              ? {
                  id: uid("blk"),
                  type: "text",
                  content: versTextePlat(brut),
                  html: versHtml(brut),
                  ...(avecVoix ? { voice: true } : {}),
                }
              : { id: uid("blk"), type: "text", content: brut, ...(avecVoix ? { voice: true } : {}) }
          );

          // 3) Vidéos du formateur, sinon recherche YouTube suggérée par l'IA
          for (const media of assigned) {
            if (media.kind === "video") {
              blocks.push({
                id: uid("blk"),
                type: "video",
                url: media.url,
                title: media.label,
              });
            }
          }
          if (!hasUserVideo && veutVideo(lesson)) {
            // Une vidéo RETROUVÉE, ou un emplacement à compléter.
            //
            // La requête était posée dans un lecteur YouTube en mode
            // « recherche », retiré par YouTube en 2020 : chaque bloc vidéo
            // généré affichait « Cette vidéo n'est pas disponible ». Sans
            // adresse résolue, le bloc reste vide — le lecteur ne l'affiche
            // pas à l'étudiant, l'éditeur le montre au formateur avec la
            // requête à lancer.
            blocks.push({
              id: uid("blk"),
              type: "video",
              url: lesson.video_url ?? "",
              title: lesson.video_url
                ? lesson.video_titre || `${intitules.video} — ${lesson.video_search}`
                : `${intitules.aChoisir} — ${lesson.video_search ?? lesson.title}`,
            });
          }

          // ── Blocs de mise en valeur ────────────────────────────
          //
          // Ils suivent le texte : on lit d'abord la leçon, puis on retrouve
          // ses chiffres, on déroule ses fiches, on retient sa formule. Les
          // placer avant reviendrait à donner la conclusion en premier.
          //
          // Chacun n'apparaît que si le rédacteur l'a jugé utile — le prompt
          // demande explicitement de laisser vide quand la matière ne s'y
          // prête pas.
          if (lesson.chiffres?.length) {
            blocks.push({
              id: uid("blk"),
              type: "kpi",
              columns: lesson.chiffres.length >= 4 ? 4 : lesson.chiffres.length === 3 ? 3 : 2,
              items: lesson.chiffres.map((c) => ({
                id: uid("kpi"),
                icon: c.icone,
                value: c.valeur,
                suffix: c.unite,
                label: c.libelle,
              })),
            });
          }

          if (lesson.accordeon?.length) {
            blocks.push({
              id: uid("blk"),
              type: "accordion",
              exclusif: true,
              items: lesson.accordeon.map((v) => ({
                id: uid("vol"),
                title: v.titre,
                // Le contenu d'un volet passe par le même convertisseur que
                // la leçon : il peut donc porter du gras, une liste ou un
                // lien, comme le reste du texte rédigé.
                content: versHtml(enTexte(v.contenu)),
              })),
            });
          }

          if (lesson.citation?.texte) {
            blocks.push({
              id: uid("blk"),
              type: "quote",
              content: lesson.citation.texte,
              author: lesson.citation.auteur,
              role: lesson.citation.role,
            });
          }

          if (lesson.exercise) {
            blocks.push({ id: uid("blk"), type: "heading", content: intitules.exercice, level: 3 });
            const exo = enTexte(lesson.exercise);
            // `exercice: true` : l'apprenant écrit sa réponse sous ce texte et
            // l'envoie au formateur — voir lib/exercices.ts.
            blocks.push(
              contientBalisage(exo)
              ? {
                  id: uid("blk"),
                  type: "text",
                  content: versTextePlat(exo),
                  html: versHtml(exo),
                  exercice: true,
                  ...(avecVoix ? { voice: true } : {}),
                }
              : {
                  id: uid("blk"),
                  type: "text",
                  content: exo,
                  exercice: true,
                  ...(avecVoix ? { voice: true } : {}),
                }
            );
          }
          if (lesson.quiz?.length) {
            blocks.push({
              id: uid("blk"),
              type: "quiz",
              title: intitules.quiz,
              questions: lesson.quiz.map((q) => ({
                id: uid("q"),
                question: q.question,
                options: q.options,
                correct_index: q.correct_index,
                explanation: q.explanation,
                ...(q.a_verifier ? { a_verifier: true } : {}),
              })),
            });
          }
          // Les questions du support restées sans leçon : un quiz à part,
          // nommé pour ce qu'il est.
          if (lesson.quiz_support?.length) {
            blocks.push({
              id: uid("blk"),
              type: "quiz",
              title: intitules.quizSupport,
              questions: lesson.quiz_support.map((q) => ({
                id: uid("q"),
                question: q.question,
                options: q.options,
                correct_index: q.correct_index,
                explanation: q.explanation,
                ...(q.a_verifier ? { a_verifier: true } : {}),
              })),
            });
          }
          return {
            id: uid("les"),
            module_id: moduleId,
            title: lesson.title,
            text_content: lesson.text_content,
            audio_url: null,
            subtitles_vtt_fr: null,
            subtitles_vtt_en: null,
            blocks,
            order: li,
          };
        }),
      };
    }),
  };
}

// ---- Progression étudiant (mode démo) ----

const PROGRESS_KEY = "ai-darasa-progress";

export interface LocalProgress {
  [courseId: string]: {
    completedLessonIds: string[];
    /** Temps passé dans le lecteur, en secondes, cumulé sur toutes les séances. */
    secondes?: number;
    /** Date du jour où la formation a été achevée (ISO), posée une seule fois. */
    termineLe?: string;
    /**
     * L'étudiant a choisi « Recommencer » sur cet appareil : ce que le serveur
     * garde de son premier parcours ne doit plus y être recopié.
     */
    recommence?: boolean;
  };
}

export function loadProgress(): LocalProgress {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? "{}");
  } catch {
    return {};
  }
}

export function markLessonComplete(courseId: string, lessonId: string) {
  const progress = loadProgress();
  const entry = progress[courseId] ?? { completedLessonIds: [] };
  if (!entry.completedLessonIds.includes(lessonId)) {
    entry.completedLessonIds.push(lessonId);
  }
  progress[courseId] = entry;
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {}
}

/**
 * Ajoute du temps de lecture à une formation.
 *
 * Le lecteur n'appelle cette fonction que lorsque l'onglet est visible : un
 * onglet laissé ouvert toute la nuit annoncerait sinon « 9 h 12 » de travail
 * à un étudiant qui dormait.
 */
export function ajouterTempsPasse(courseId: string, secondes: number) {
  if (typeof window === "undefined" || secondes <= 0) return;
  const progress = loadProgress();
  const entry = progress[courseId] ?? { completedLessonIds: [] };
  entry.secondes = (entry.secondes ?? 0) + secondes;
  progress[courseId] = entry;
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {}
}

/** Temps cumulé sur une formation, en secondes. */
export function tempsPasse(courseId: string): number {
  return loadProgress()[courseId]?.secondes ?? 0;
}

/**
 * Date d'achèvement, posée au premier passage à 100 % et jamais réécrite.
 *
 * Recalculer la date à chaque ouverture ferait vieillir le certificat à
 * chaque relecture du cours.
 */
export function dateDeFin(courseId: string): string {
  const progress = loadProgress();
  const entry = progress[courseId] ?? { completedLessonIds: [] };
  if (!entry.termineLe) {
    entry.termineLe = new Date().toISOString();
    progress[courseId] = entry;
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
    } catch {}
  }
  return entry.termineLe;
}

/** Efface l'avancement d'une formation — bouton « Recommencer ». */
export function reinitialiserProgression(courseId: string) {
  if (typeof window === "undefined") return;
  const progress = loadProgress();
  // Une entrée vide et marquée, plutôt que rien : sans la marque, la
  // prochaine ouverture recopierait depuis le serveur le parcours qu'on
  // vient justement de remettre à zéro.
  progress[courseId] = { completedLessonIds: [], recommence: true };
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {}
}

/**
 * Ajoute à l'avancement local les leçons que le serveur sait terminées.
 *
 * Une union, jamais un remplacement : une leçon validée hors connexion, que
 * le serveur n'a pas encore reçue, ne doit pas disparaître. Seules les leçons
 * qui existent encore dans la formation sont retenues — le formateur a pu en
 * retirer depuis. Rend `true` si quelque chose a changé.
 */
export function fusionnerLeconsTerminees(
  courseId: string,
  duServeur: string[],
  leconsDuCours: string[]
): boolean {
  if (typeof window === "undefined") return false;
  const progress = loadProgress();
  const entry = progress[courseId] ?? { completedLessonIds: [] };
  if (entry.recommence) return false;

  const connues = new Set(leconsDuCours);
  const deja = new Set(entry.completedLessonIds);
  const ajout = duServeur.filter((id) => connues.has(id) && !deja.has(id));
  if (ajout.length === 0) return false;

  entry.completedLessonIds = [...entry.completedLessonIds, ...ajout];
  progress[courseId] = entry;
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {}
  return true;
}

export function courseProgress(course: Course): number {
  const progress = loadProgress();
  const total = course.modules.reduce((acc, m) => acc + m.lessons.length, 0);
  if (total === 0) return 0;
  const done = progress[course.id]?.completedLessonIds.length ?? 0;
  return Math.min(100, Math.round((done / total) * 100));
}
