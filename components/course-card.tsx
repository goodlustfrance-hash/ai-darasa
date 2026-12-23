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
  // Charger le document du lecteur avec sa propre politique de microphone.
  const Destination = href.startsWith("/student/player/") ? "a" : Link;
  return (
    <TiltCard>
      <Destination
        href={href}
        className="group block overflow-hidden rounded-3xl border bg-card transition-shadow hover:shadow-lg"
      >
        <div
          className={cn(
            "relative h-40 overflow-hidden bg-gradient-to-br",
            course.cover_gradient ?? "from-[#183b65] to-[#081c38]"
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
              <img src="/images/premium/livres.webp" loading="lazy" alt="" className="absolute inset-0 h-full w-full object-contain" />
            </>
          )}
          <PlayCircle className="absolute bottom-3 right-3 h-8 w-8 text-white opacity-0 transition-all duration-300 group-hover:scale-110 group-hover:opacity-100" />
          {!course.is_published && (
            <Badge variant="warning" className="absolute left-3 top-3 !bg-white !text-[#091e37] shadow-sm">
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
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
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
        </div>
      </Destination>
      {footer && <div className="px-2 pt-2">{footer}</div>}
    </TiltCard>
  );
}
