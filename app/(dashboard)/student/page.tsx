"use client";

import * as React from "react";
import Link from "next/link";
import { Flame, PlayCircle, Trophy } from "lucide-react";
import { PageTransition, StaggerContainer, StaggerItem } from "@/components/animations";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { CourseCard } from "@/components/course-card";
import { courseProgress } from "@/lib/course-store";
import { fetchCourses } from "@/lib/course-service";
import type { Course } from "@/lib/types";

export default function StudentPage() {
  const [courses, setCourses] = React.useState<Course[]>([]);

  React.useEffect(() => {
    fetchCourses().then((all) => setCourses(all.filter((c) => c.is_published && c.modules.length > 0))).catch(() => setCourses([]));
  }, []);

  return (
    <PageTransition className="mx-auto max-w-6xl space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Bonjour Sam 👋</h1>
        <p className="mt-1 text-muted-foreground">
          Reprenez là où vous vous êtes arrêté
        </p>
      </div>

      {/* Bannière "Reprendre" avec visuel */}
      {courses[0] && (
        <Link
          href={`/student/player/${courses[0].id}`}
          className="group relative block overflow-hidden rounded-2xl border shadow-lg transition-shadow hover:shadow-2xl hover:shadow-primary/15"
        >
          {courses[0].cover_image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={courses[0].cover_image}
              alt=""
              className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/55 to-black/20" />
          <div className="relative flex flex-col gap-3 p-8 md:p-10">
            <span className="flex w-fit items-center gap-1.5 rounded-full border border-white/20 bg-white/15 px-3 py-1 text-xs font-semibold text-white backdrop-blur">
              <PlayCircle className="h-3.5 w-3.5" /> Continuer l&apos;apprentissage
            </span>
            <h2 className="max-w-lg text-2xl font-bold text-white md:text-3xl">
              {courses[0].title}
            </h2>
            <div className="flex max-w-sm items-center gap-3">
              <Progress value={courseProgress(courses[0])} className="h-1.5 bg-white/20" />
              <span className="whitespace-nowrap text-sm font-medium text-white">
                {courseProgress(courses[0])} %
              </span>
            </div>
          </div>
        </Link>
      )}

      <StaggerContainer className="grid gap-4 sm:grid-cols-2">
        <StaggerItem>
          <Card className="glass border-0">
            <CardContent className="flex items-center gap-4 p-6">
              <span className="rounded-lg bg-orange-500/10 p-2.5 text-orange-500">
                <Flame className="h-5 w-5" />
              </span>
              <div>
                <p className="text-2xl font-bold tracking-tight">7 jours</p>
                <p className="text-sm text-muted-foreground">Série d&apos;apprentissage</p>
              </div>
            </CardContent>
          </Card>
        </StaggerItem>
        <StaggerItem>
          <Card className="glass border-0">
            <CardContent className="flex items-center gap-4 p-6">
              <span className="rounded-lg bg-primary/10 p-2.5 text-primary">
                <Trophy className="h-5 w-5" />
              </span>
              <div>
                <p className="text-2xl font-bold tracking-tight">1 certificat</p>
                <p className="text-sm text-muted-foreground">Obtenu ce mois-ci</p>
              </div>
            </CardContent>
          </Card>
        </StaggerItem>
      </StaggerContainer>

      <div>
        <h2 className="mb-4 text-xl font-semibold tracking-tight">Mes cours</h2>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((course) => (
            <CourseCard
              key={course.id}
              course={course}
              href={`/student/player/${course.id}`}
              progress={courseProgress(course)}
            />
          ))}
        </div>
      </div>
    </PageTransition>
  );
}
