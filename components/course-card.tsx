"use client";

import Link from "next/link";
import { BookOpen, Gauge, Layers, PlayCircle } from "lucide-react";
import { TiltCard } from "@/components/animations";
import { Badge } from "@/components/ui/badge";
import { libelleNiveau } from "@/lib/types";
import { Progress } from "@/components/ui/progress";
import { countLessons } from "@/lib/demo-data";
import type { Course } from "@/lib/types";
import { cn } from "@/lib/utils";

export function CourseCard({
  course,
  href,
  progress,
  footer,
}: {
  course: Course;
  href: string;
  progress?: number;
  footer?: React.ReactNode;
}) {
  return (
    <TiltCard>
      <Link
        href={href}
        className="group block overflow-hidden rounded-xl border bg-card shadow-sm transition-shadow hover:shadow-xl hover:shadow-primary/10"
      >
        <div
          className={cn(
            "relative h-40 overflow-hidden bg-gradient-to-br",
            course.cover_gradient ?? "from-violet-500 to-cyan-400"
          )}
        >
          {course.cover_image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={course.cover_image}
              alt=""
              className="absolute inset-0 h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
            />
          )}
          {!course.cover_image && (
            <>
              <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(255,255,255,0.15),transparent_60%)]" />
            </>
          )}
          <PlayCircle className="absolute bottom-3 right-3 h-8 w-8 text-white/70 opacity-0 transition-all duration-300 group-hover:scale-110 group-hover:opacity-100" />
          {!course.is_published && (
            <Badge variant="warning" className="absolute left-3 top-3 backdrop-blur">
              Brouillon
            </Badge>
          )}
        </div>
        <div className="space-y-3 p-5">
          <h3 className="line-clamp-2 font-semibold leading-snug tracking-tight group-hover:text-primary">
            {course.title}
          </h3>
          <p className="line-clamp-2 text-sm text-muted-foreground">
            {course.description}
          </p>
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Layers className="h-3.5 w-3.5" /> {course.modules.length} modules
            </span>
            <span className="inline-flex items-center gap-1">
              <BookOpen className="h-3.5 w-3.5" /> {countLessons(course)} leçons
            </span>
            {/* Le niveau se lit AVANT de cliquer : c'est là qu'il évite une
                inscription qui finira en abandon. */}
            {libelleNiveau(course.level) && (
              <span className="inline-flex items-center gap-1">
                <Gauge className="h-3.5 w-3.5" /> {libelleNiveau(course.level)}
              </span>
            )}
          </div>
          {typeof progress === "number" && (
            <div className="space-y-1.5 pt-1">
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Progression</span>
                <span className="font-medium text-primary">{progress}%</span>
              </div>
              <Progress value={progress} />
            </div>
          )}
          {footer}
        </div>
      </Link>
    </TiltCard>
  );
}
