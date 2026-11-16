"use client";

import * as React from "react";
import { CoursePlayer } from "@/components/player/course-player";
import { getCourse } from "@/lib/course-store";
import type { Course } from "@/lib/types";

// ============================================================
// Intégration en mode DÉMONSTRATION (aucune base de données).
//
// Sans base il n'y a ni organisme ni domaine déclaré à vérifier : les cours
// vivent dans le navigateur de celui qui essaie la plateforme. Ce composant
// n'est monté que dans ce cas — en production, la page d'intégration décide
// côté serveur et ne passe jamais par ici.
// ============================================================

export function EmbedDemo({ courseId }: { courseId: string }) {
  const [course, setCourse] = React.useState<Course | null | undefined>(undefined);

  React.useEffect(() => {
    setCourse(getCourse(courseId) ?? null);
  }, [courseId]);

  if (course === undefined) return null;
  if (course === null) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6 text-center text-muted-foreground">
        Cours introuvable.
      </div>
    );
  }
  return <CoursePlayer course={course} embedded />;
}
