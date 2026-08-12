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

/**
 * Un module replié, leçons cachées.
 *
 * Sur une formation de cinq modules et quinze leçons, la liste dépliée
 * occupait deux écrans de téléphone avant le bouton d'inscription : le
 * visiteur faisait défiler un sommaire au lieu de choisir.
 */
function ModuleRepliable({
  index,
  titre,
  ouvertParDefaut,
  teinte,
  children,
  compteur,
}: {
  index: number;
  titre: string;
  ouvertParDefaut: boolean;
  teinte?: string;
  children: React.ReactNode;
  compteur: string;
}) {
  const [ouvert, setOuvert] = React.useState(ouvertParDefaut);

  return (
    <div className="overflow-hidden rounded-lg border">
      <button
        type="button"
        onClick={() => setOuvert((v) => !v)}
        aria-expanded={ouvert}
        className="flex w-full items-center gap-3 p-4 text-left transition-colors hover:bg-muted/50"
      >
        <span
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
          style={{ backgroundColor: teinte ?? "#0f1f3d" }}
        >
          {index + 1}
        </span>
        {/* `min-w-0` + `break-words` : sans eux, un titre long ne se coupait
            pas et écrasait la colonne jusqu'à un mot par ligne sur mobile. */}
        <span className="min-w-0 flex-1 break-words text-sm font-semibold sm:text-base">
          {titre}
        </span>
        <span className="shrink-0 text-[10px] text-muted-foreground">{compteur}</span>
        <svg
          viewBox="0 0 24 24"
          className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
            ouvert ? "rotate-90" : ""
          }`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M9 18l6-6-6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {ouvert && <div className="border-t bg-muted/20 px-4 py-3">{children}</div>}
    </div>
  );
}

export function CourseDocument({
  course,
  brand,
  accent,
  action,
  labels,
  pliable = false,
}: {
  course: DocumentCourse;
  /** Absent : la pastille « Cours généré » du formateur */
  brand?: DocumentBrand | null;
  /** Couleur de la marque, appliquée aux puces et aux numéros de leçon */
  accent?: string;
  /** Bouton affiché en haut à droite */
  action?: React.ReactNode;
  labels?: { generated?: string; objectives?: string; modules?: string; lessons?: string; quiz?: string };
  /** Modules repliés en accordéon — la fiche publique, où la place manque */
  pliable?: boolean;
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
      {/* Sur mobile, le bouton restait sur la même ligne et laissait au titre
          une colonne d'une centaine de pixels : chaque mot tombait sur sa
          propre ligne. Les deux blocs s'empilent désormais sous 640 px. */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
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

          <h2 className="break-words text-xl font-bold leading-snug sm:text-2xl">
            {course.title}
          </h2>
          {course.description && (
            <p className="mt-2 break-words text-sm leading-relaxed text-muted-foreground">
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
        {course.modules.map((mod, mi) => {
          const lecons = (
            <ul className="space-y-1.5">
              {mod.lessons.map((lesson, li) => (
                <li
                  key={li}
                  className="flex items-start gap-2 text-sm text-muted-foreground"
                >
                  <span
                    className="shrink-0 text-xs text-primary"
                    style={teinte ? { color: teinte } : undefined}
                  >
                    {mi + 1}.{li + 1}
                  </span>
                  <span className="min-w-0 flex-1 break-words">{lesson.title}</span>
                  {lesson.quiz > 0 && (
                    <Badge variant="secondary" className="shrink-0 text-[10px]">
                      {lesson.quiz} {l.quiz}
                    </Badge>
                  )}
                </li>
              ))}
            </ul>
          );

          if (!pliable) {
            return (
              <div key={mi} className="rounded-lg border p-4">
                <p className="break-words font-semibold">
                  Module {mi + 1} — {mod.title}
                </p>
                <div className="mt-2">{lecons}</div>
              </div>
            );
          }

          return (
            <ModuleRepliable
              key={mi}
              index={mi}
              titre={mod.title}
              // Le premier module ouvert donne le ton sans dérouler le reste.
              ouvertParDefaut={mi === 0}
              teinte={teinte}
              compteur={`${mod.lessons.length} ${l.lessons}${mod.lessons.length > 1 ? "s" : ""}`}
            >
              {lecons}
            </ModuleRepliable>
          );
        })}
      </div>
    </div>
  );
}
