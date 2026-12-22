"use client";

import {
  getCourse as getLocalCourse,
  loadCourses as loadLocalCourses,
  saveCourse as saveLocalCourse,
} from "./course-store";
import type { Course } from "./types";

// ============================================================
// Accès aux cours — une seule porte d'entrée pour l'interface.
//
// Si une base de données est configurée, tout passe par l'API
// (les cours sont alors partagés entre appareils et utilisateurs).
// Sinon, repli sur le navigateur, pour le mode démonstration.
// ============================================================

let dbMode: boolean | null = null;

async function useDatabase(): Promise<boolean> {
  if (dbMode !== null) return dbMode;
  try {
    const res = await fetch("/api/admin/status", { cache: "no-store" });
    const data = await res.json();
    dbMode = Boolean(data?.database?.configured);
  } catch {
    dbMode = false;
  }
  return dbMode;
}

/** Erreur transportant un message lisible par l'utilisateur. */
export class CourseError extends Error {}

export async function fetchCourses(): Promise<Course[]> {
  return (await fetchMyCourses()).courses;
}

/**
 * Comme `fetchCourses`, mais rend aussi les formations dont la demande
 * d'accès attend encore la validation du formateur : elles ne sont pas
 * ouvrables, et l'étudiant doit le voir plutôt que de buter sur un refus.
 */
export async function fetchMyCourses(): Promise<{
  courses: Course[];
  progressByCourse?: Record<string, number>;
  pendingIds: string[];
  /** Sous-ensemble de `pendingIds` : accès accordé, règlement pas encore constaté. */
  attentePaiementIds: string[];
}> {
  if (!(await useDatabase()))
    return { courses: loadLocalCourses(), pendingIds: [], attentePaiementIds: [] };
  const res = await fetch("/api/courses", { cache: "no-store" });
  // Erreur serveur (5xx) → repli sur localStorage/données démo
  if (res.status >= 500)
    return { courses: loadLocalCourses(), pendingIds: [], attentePaiementIds: [] };
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new CourseError(data.error ?? "Impossible de charger les cours.");
  }
  const data = await res.json();
  return {
    courses: data.courses ?? [],
    progressByCourse: data.progress_by_course,
    pendingIds: data.pending_ids ?? [],
    attentePaiementIds: data.awaiting_payment_ids ?? [],
  };
}

export async function fetchCourse(courseId: string): Promise<Course | null> {
  if (!(await useDatabase())) return getLocalCourse(courseId) ?? null;
  const res = await fetch(`/api/courses/${courseId}`, { cache: "no-store" });
  if (res.status === 404) return null;
  // Erreur serveur (5xx) → repli sur localStorage/données démo
  if (res.status >= 500) return getLocalCourse(courseId) ?? null;
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new CourseError(data.error ?? "Impossible de charger ce cours.");
  }
  const data = await res.json();
  return data.course ?? null;
}

/** Crée un cours et renvoie sa version enregistrée (avec son identifiant définitif). */
export async function createCourse(course: Course, orgId?: string): Promise<Course> {
  if (!(await useDatabase())) {
    saveLocalCourseOrThrow(course);
    return course;
  }
  const res = await fetch("/api/courses", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ course, org_id: orgId }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new CourseError(data.error ?? "Impossible de créer le cours.");
  return data.course as Course;
}

export async function updateCourse(course: Course): Promise<Course> {
  if (!(await useDatabase())) {
    saveLocalCourseOrThrow(course);
    return course;
  }
  const res = await fetch(`/api/courses/${course.id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ course }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new CourseError(data.error ?? "Impossible d'enregistrer le cours.");
  return data.course as Course;
}

export async function deleteCourse(courseId: string): Promise<void> {
  if (!(await useDatabase())) return;
  const res = await fetch(`/api/courses/${courseId}`, { method: "DELETE" });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new CourseError(data.error ?? "Impossible de supprimer le cours.");
  }
}

/**
 * Enregistrement local — remonte l'erreur au lieu de l'avaler.
 * Le quota du navigateur (~5 Mo) est vite atteint dès qu'on importe
 * des images : sans ce message, le cours disparaissait silencieusement.
 */
function saveLocalCourseOrThrow(course: Course): void {
  try {
    saveLocalCourse(course);
  } catch (e) {
    const quota =
      e instanceof DOMException &&
      (e.name === "QuotaExceededError" || e.code === 22 || e.code === 1014);
    throw new CourseError(
      quota
        ? "Espace de stockage du navigateur saturé (limite ~5 Mo). Configurez la base de données pour enregistrer vos cours sans limite, ou allégez les images importées."
        : "Impossible d'enregistrer le cours dans ce navigateur."
    );
  }
}
