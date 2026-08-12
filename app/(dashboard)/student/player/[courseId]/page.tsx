"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { CoursePlayer } from "@/components/player/course-player";
import { Button } from "@/components/ui/button";
import { fetchCourse } from "@/lib/course-service";
import type { Course } from "@/lib/types";

export default function PlayerPage() {
  const params = useParams<{ courseId: string }>();
  const [course, setCourse] = React.useState<Course | null | undefined>(undefined);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    fetchCourse(params.courseId)
      .then((c) => setCourse(c))
      .catch((e) => {
        setError(e instanceof Error ? e.message : "Chargement impossible.");
        setCourse(null);
      });
  }, [params.courseId]);

  if (course === undefined) return null;

  if (course === null) {
    return (
      <div className="mx-auto max-w-lg py-20 text-center">
        <p className="text-lg font-medium">{error ?? "Cours introuvable."}</p>
        <p className="mt-2 text-sm text-muted-foreground">
          {/* Le message du serveur dit déjà ce qui manque. Répéter « votre
              formateur doit vous donner accès » sur une formation payante
              laisserait croire à un oubli, alors qu'il attend un règlement. */}
          {error && /payante/i.test(error)
            ? "Votre organisme ouvre l'accès dès qu'il a constaté votre paiement."
            : "Votre formateur doit vous donner accès à cette formation."}
        </p>
        <Button variant="outline" className="mt-6" asChild>
          <Link href="/student"><ArrowLeft className="h-4 w-4" /> Mes cours</Link>
        </Button>
      </div>
    );
  }

  return <CoursePlayer course={course} backHref="/student" />;
}
