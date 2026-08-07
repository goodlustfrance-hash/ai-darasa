"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowLeft, Eye } from "lucide-react";
import { CoursePlayer } from "@/components/player/course-player";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { fetchCourse } from "@/lib/course-service";
import type { Course } from "@/lib/types";

// ============================================================
// Aperçu formateur : affiche le cours exactement comme le verra
// l'étudiant, SANS quitter l'espace d'administration ni basculer
// sur un compte étudiant. Un bandeau permet de revenir à l'éditeur.
// ============================================================

export default function PreviewPage() {
  const params = useParams<{ courseId: string }>();
  const search = useSearchParams();
  const from = search.get("from") ?? "/admin-pro";
  const [course, setCourse] = React.useState<Course | null | undefined>(undefined);

  React.useEffect(() => {
    fetchCourse(params.courseId)
      .then((c) => setCourse(c))
      .catch(() => setCourse(null));
  }, [params.courseId]);

  if (course === undefined) return null;

  if (course === null) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4">
        <p className="text-muted-foreground">Cours introuvable.</p>
        <Button variant="outline" asChild>
          <Link href={from}>
            <ArrowLeft className="h-4 w-4" /> Retour
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      {/* Bandeau d'aperçu formateur */}
      <div className="sticky top-0 z-50 flex flex-wrap items-center gap-3 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 backdrop-blur">
        <Badge variant="warning" className="gap-1.5">
          <Eye className="h-3.5 w-3.5" /> Mode aperçu
        </Badge>
        <span className="text-sm text-muted-foreground">
          Vous voyez le cours tel que le verront vos étudiants. Aucune progression
          n&apos;est enregistrée sur leur compte.
        </span>
        <Button variant="outline" size="sm" asChild>
          <Link href={`/admin-pro/builder/${course.id}`}>
            <ArrowLeft className="h-4 w-4" /> Revenir à l&apos;éditeur
          </Link>
        </Button>
        <Button variant="ghost" size="sm" className="ml-auto" asChild>
          <Link href={from}>Tableau de bord</Link>
        </Button>
      </div>

      <CoursePlayer course={course} embedded backHref={from} />
    </div>
  );
}
