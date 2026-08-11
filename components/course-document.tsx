"use client";

import * as React from "react";
import { Badge } from "@/components/ui/badge";
import type { Course } from "@/lib/types";

// ============================================================
// Le « document » d'une formation : résumé, objectifs pédagogiques,
// modules et leçons.
//
// Un seul composant pour les deux usages — l'aperçu que voit le formateur
// juste après la génération, et la fiche publique que consulte le visiteur
// avant de s'inscrire. C'était la demande : exactement le même document.
// Deux rendus séparés auraient divergé au premier changement.
//
// Seule la pastille change : « Cours généré » côté formateur, le logo ou le
// nom de l'organisation côté visiteur.
// ============================================================

export interface DocumentLesson {
  title: string;
  /** Nombre de questions de quiz rattachées à la leçon */
  quiz: number;
}

export interface DocumentCourse {
  title: string;
  description: string;
  objectives: string[];
  modules: { title: string; lessons: DocumentLesson[] }[];
}

export interface DocumentBrand {
  name: string;
  logoUrl?: string | null;
}

/** Forme produite par le générateur, avant enregistrement. */
interface CoursGenere {
  title: string;
  description: string;
  objectives?: string[];
  modules: { title: string; lessons: { title: string; quiz?: unknown[] }[] }[];
}

export function documentDepuisGeneration(c: CoursGenere): DocumentCourse {
  return {
    title: c.title,
    description: c.description,
    objectives: c.objectives ?? [],
    modules: c.modules.map((m) => ({
      title: m.title,
      lessons: m.lessons.map((l) => ({ title: l.title, quiz: l.quiz?.length ?? 0 })),
    })),
  };
}

/**
 * Forme publique : le serveur n'envoie que le sommaire et des compteurs,
 * jamais le contenu des leçons.
 */
export function documentDepuisSommaire(c: {
  title: string;
  description: string;
  objectives?: string[];
  modules: { title: string; lessons: { title: string; quiz_count?: number }[] }[];
}): DocumentCourse {
  return {
    title: c.title,
    description: c.description,
    objectives: c.objectives ?? [],
    modules: (c.modules ?? []).map((m) => ({
      title: m.title,
      lessons: (m.lessons ?? []).map((l) => ({ title: l.title, quiz: l.quiz_count ?? 0 })),
    })),
  };
}

/** Forme enregistrée : les quiz sont devenus des blocs de leçon. */
export function documentDepuisCours(c: Course): DocumentCourse {
  return {
    title: c.title,
    description: c.description,
    objectives: c.objectives ?? [],
    modules: (c.modules ?? []).map((m) => ({
      title: m.title,
      lessons: (m.lessons ?? []).map((l) => ({
        title: l.title,
        quiz: (l.blocks ?? []).filter((b) => b.type === "quiz").length,
      })),
    })),
  };
}

export function CourseDocument({
  course,
  brand,
  accent,
  action,
  labels,
}: {
  course: DocumentCourse;
  /** Absent : la pastille « Cours généré » du formateur */
  brand?: DocumentBrand | null;
  /** Couleur de la marque, appliquée aux puces et aux numéros de leçon */
  accent?: string;
  /** Bouton affiché en haut à droite */
  action?: React.ReactNode;
  labels?: { generated?: string; objectives?: string; modules?: string; lessons?: string; quiz?: string };
}) {
  const l = {
    generated: labels?.generated ?? "Cours généré ✨",
    objectives: labels?.objectives ?? "Objectifs pédagogiques",
    modules: labels?.modules ?? "module",
    lessons: labels?.lessons ?? "leçon",
    quiz: labels?.quiz ?? "quiz",
  };
  const teinte = accent || undefined;
  const totalLecons = course.modules.reduce((a, m) => a + m.lessons.length, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          {brand ? (
            // La formation appartient à l'organisation : c'est sa marque, et
            // non un badge technique, que le visiteur doit voir en premier.
            <div className="mb-3 flex items-center gap-2.5">
              {brand.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={brand.logoUrl}
                  alt={brand.name}
                  className="h-10 w-auto max-w-[160px] object-contain"
                />
              ) : (
                <span
                  className="rounded-full px-3 py-1 text-sm font-semibold text-white"
                  style={{ backgroundColor: teinte ?? "#0f1f3d" }}
                >
                  {brand.name}
                </span>
              )}
            </div>
          ) : (
            <Badge className="mb-2">{l.generated}</Badge>
          )}

          <h2 className="text-2xl font-bold leading-snug">{course.title}</h2>
          {course.description && (
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {course.description}
            </p>
          )}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>

      {course.objectives.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            {l.objectives}
          </h3>
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {course.objectives.map((obj, i) => (
              <li key={i} className="flex items-start gap-2 text-sm">
                <span
                  className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
                  style={teinte ? { backgroundColor: teinte } : undefined}
                />
                {obj}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-3">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          {course.modules.length} {l.modules}
          {course.modules.length > 1 ? "s" : ""} · {totalLecons} {l.lessons}
          {totalLecons > 1 ? "s" : ""}
        </h3>
        {course.modules.map((mod, mi) => (
          <div key={mi} className="rounded-lg border p-4">
            <p className="font-semibold">
              Module {mi + 1} — {mod.title}
            </p>
            <ul className="mt-2 space-y-1">
              {mod.lessons.map((lesson, li) => (
                <li key={li} className="flex items-center gap-2 text-sm text-muted-foreground">
                  <span className="text-xs text-primary" style={teinte ? { color: teinte } : undefined}>
                    {mi + 1}.{li + 1}
                  </span>
                  {lesson.title}
                  {lesson.quiz > 0 && (
                    <Badge variant="secondary" className="ml-auto shrink-0 text-[10px]">
                      {lesson.quiz} {l.quiz}
                    </Badge>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
