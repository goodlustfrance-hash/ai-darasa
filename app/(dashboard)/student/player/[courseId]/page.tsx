"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { CoursePlayer } from "@/components/player/course-player";
import { Button } from "@/components/ui/button";
import { getCourse } from "@/lib/course-store";
import type { Course } from "@/lib/types";

export default function PlayerPage() {
  const params = useParams<{ courseId: string }>();
  const [course, setCourse] = React.useState<Course | null | undefined>(undefined);

  React.useEffect(() => {
    setCourse(getCourse(params.courseId) ?? null);
  }, [params.courseId]);

  if (course === undefined) return null;

  if (course === null) {
    return (
      <div className="mx-auto max-w-3xl py-20 text-center">
        <p className="text-muted-foreground">Cours introuvable.</p>
        <Button variant="outline" className="mt-4" asChild>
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
