"use client";

import { demoCourses } from "./demo-data";
import type { AIGeneratedCourse, Course, LessonBlock } from "./types";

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

/**
 * Image générée par IA (service gratuit Pollinations, sans clé API)
 * à partir du prompt anglais fourni par Gemini.
 */
function aiImageUrl(prompt: string, width = 1280, height = 720): string {
  return `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=${width}&height=${height}&nologo=true`;
}

/** Lecteur YouTube intégré affichant les résultats d'une recherche. */
function youtubeSearchEmbed(query: string): string {
  return `https://www.youtube.com/embed?listType=search&list=${encodeURIComponent(query)}`;
}

/** Convertit la sortie JSON de Gemini en entité Course complète (blocs inclus).
 *  `userMedia` : médias fournis par le formateur — placés en priorité dans les
 *  leçons via media_ids ; les médias IA ne comblent que les leçons sans média. */
export function aiCourseToEntity(
  ai: AIGeneratedCourse,
  orgId = "org-acme",
  userMedia: import("./types").UserMedia[] = []
): Course {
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
    cover_image: ai.cover_image_prompt
      ? aiImageUrl(ai.cover_image_prompt, 1200, 640)
      : covers[pick],
    is_published: false,
    created_at: new Date().toISOString(),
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

          // 2) Illustration IA seulement si aucune image du formateur
          if (!hasUserImage && lesson.image_prompt) {
            blocks.push({
              id: uid("blk"),
              type: "image",
              url: aiImageUrl(lesson.image_prompt),
              caption: lesson.image_caption ?? "",
            });
          }

          blocks.push({ id: uid("blk"), type: "text", content: lesson.text_content });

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
          if (!hasUserVideo && lesson.video_search) {
            blocks.push({
              id: uid("blk"),
              type: "video",
              url: youtubeSearchEmbed(lesson.video_search),
              title: `Vidéo — ${lesson.video_search}`,
            });
          }

          if (lesson.exercise) {
            blocks.push({ id: uid("blk"), type: "heading", content: "Exercice pratique", level: 3 });
            blocks.push({ id: uid("blk"), type: "text", content: lesson.exercise });
          }
          if (lesson.quiz?.length) {
            blocks.push({
              id: uid("blk"),
              type: "quiz",
              title: "Vérifiez vos acquis",
              questions: lesson.quiz.map((q) => ({
                id: uid("q"),
                question: q.question,
                options: q.options,
                correct_index: q.correct_index,
                explanation: q.explanation,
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
  [courseId: string]: { completedLessonIds: string[] };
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

export function courseProgress(course: Course): number {
  const progress = loadProgress();
  const total = course.modules.reduce((acc, m) => acc + m.lessons.length, 0);
  if (total === 0) return 0;
  const done = progress[course.id]?.completedLessonIds.length ?? 0;
  return Math.min(100, Math.round((done / total) * 100));
}
