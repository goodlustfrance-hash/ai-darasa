"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { CoursePlayer } from "@/components/player/course-player";
import { fetchCourse } from "@/lib/course-service";
import type { Course } from "@/lib/types";

// ============================================================
// Page embarquée en iframe sur les sites clients.
// La progression étudiante utilise le même store que la
// plateforme : les données restent synchronisées.
// En production : vérifier document.referrer contre
// organizations.domain avant d'afficher le cours.
// ============================================================

export default function EmbedPage() {
  const params = useParams<{ courseId: string }>();
  const [course, setCourse] = React.useState<Course | null | undefined>(undefined);

  React.useEffect(() => {
    fetchCourse(params.courseId)
      .then((c) => setCourse(c))
      .catch(() => setCourse(null));
  }, [params.courseId]);

  if (course === undefined) return null;

  if (course === null) {
    return (
      <div className="flex min-h-screen items-center justify-center text-muted-foreground">
        Cours introuvable ou non autorisé sur ce domaine.
      </div>
    );
  }

  return <CoursePlayer course={course} embedded />;
}
