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
          Votre formateur doit vous donner accès à cette formation.
        </p>
        <Button variant="outline" className="mt-6" asChild>
          <Link href="/student"><ArrowLeft className="h-4 w-4" /> Mes cours</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="-m-6 md:-m-10">
      <CoursePlayer course={course} backHref="/student" />
    </div>
  );
}
