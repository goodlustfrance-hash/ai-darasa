"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, CheckCircle2, Flame, Layers, Loader2, PlayCircle, Trophy } from "lucide-react";
import { PageTransition, StaggerContainer, StaggerItem } from "@/components/animations";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { CourseCard } from "@/components/course-card";
import { courseProgress } from "@/lib/course-store";
import { fetchMyCourses } from "@/lib/course-service";
import type { Course } from "@/lib/types";
import { cheminFormation } from "@/lib/slug";

interface PublicCourse {
  id: string;
  /** Segment d'adresse lisible ; absent sur les formations anciennes. */
  slug?: string | null;
  /** Slug de l'organisme, recopié à l'aplatissement de la liste. */
  org_slug?: string | null;
  title: string;
  description: string;
  cover_image?: string;
  cover_gradient?: string;
  modules: number;
  lessons: number;
}

interface PublicOrg {
  id: string;
  name: string;
  slug?: string;
  courses: PublicCourse[];
}

export default function StudentPage() {
  const [courses, setCourses] = React.useState<Course[]>([]);
  const [availableOrgs, setAvailableOrgs] = React.useState<PublicOrg[]>([]);
  // Demandes déjà envoyées : la carte le rappelle, sinon l'étudiant repart
  // en boucle vers la fiche sans comprendre pourquoi rien ne bouge.
  const [enrollStatus, setEnrollStatus] = React.useState<
    Record<string, "sent" | "paiement">
  >({});

  React.useEffect(() => {
    fetchMyCourses()
      .then(({ courses: all, pendingIds, attentePaiementIds }) => {
        setCourses(all.filter((c) => c.is_published && c.modules.length > 0));
        // Une demande déjà envoyée doit se voir : sinon l'étudiant la renvoie
        // en boucle sans comprendre pourquoi rien ne bouge.
        setEnrollStatus((prev) => {
          const next = { ...prev };
          for (const id of pendingIds) next[id] = "sent";
          // Accès accordé, règlement pas encore constaté : l'étudiant n'attend
          // pas la même chose, et le lui dire lui évite de relancer un
          // formateur qui a déjà validé.
          for (const id of attentePaiementIds) next[id] = "paiement";
          return next;
        });
      })
      .catch(() => setCourses([]));

    fetch("/api/public/courses")
      .then((r) => r.json())
      .then((d) => setAvailableOrgs(d.orgs ?? []))
      .catch(() => {});
  }, []);

  // Formations disponibles = publiées et non déjà inscrites
  const enrolledIds = new Set(courses.map((c) => c.id));
  // Le slug de l'organisme est recopié sur chaque formation : la liste est
  // aplatie pour l'affichage, et sans lui le lien public ne peut plus être
  // reconstitué une fois l'organisme perdu.
  const available: PublicCourse[] = availableOrgs.flatMap((o) =>
    o.courses
      .filter((c) => !enrolledIds.has(c.id))
      .map((c) => ({ ...c, org_slug: o.slug ?? null }))
  );

  return (
    <PageTransition className="mx-auto max-w-6xl space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Mon espace apprenant</h1>
        <p className="mt-1 text-muted-foreground">
          Continuez votre apprentissage ou découvrez de nouvelles formations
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

      {/* Mes cours */}
      {courses.length > 0 && (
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
      )}

      {/* Catalogue — formations disponibles */}
      {available.length > 0 && (
        <div>
          <h2 className="mb-1 text-xl font-semibold tracking-tight">Formations disponibles</h2>
          <p className="mb-4 text-sm text-muted-foreground">
            Découvrez d&apos;autres formations et demandez votre inscription.
          </p>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {available.map((course) => (
              <div
                key={course.id}
                className="group relative flex flex-col overflow-hidden rounded-2xl border bg-card shadow-sm transition-all hover:-translate-y-1 hover:shadow-xl hover:shadow-primary/10"
              >
                {/* Toute la carte ouvre la fiche. Le lien est posé en calque
                    plutôt qu'autour de la carte : un bouton-lien imbriqué
                    dans un lien n'est pas du HTML valide. */}
                <Link
                  href={cheminFormation({ id: course.id, slug: course.slug, organismeSlug: course.org_slug })}
                  aria-label={course.title}
                  className="absolute inset-0 z-0"
                />
                {/* `object-cover` rognait les visuels : les couvertures sont
                    souvent des infographies larges dont on perdait la moitié.
                    `object-contain` montre l'image entière, le dégradé du cours
                    servant de fond pour les bandes latérales. Le format 16/9
                    remplace la hauteur figée pour laisser plus de place. */}
                <div
                  className={`relative aspect-video overflow-hidden bg-gradient-to-br ${course.cover_gradient ?? "from-violet-500 to-cyan-400"}`}
                >
                  {course.cover_image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={course.cover_image}
                      alt={course.title}
                      className="absolute inset-0 h-full w-full object-contain transition-transform duration-500 group-hover:scale-105"
                    />
                  )}
                </div>
                <div className="flex flex-1 flex-col gap-2 p-4">
                  <h4 className="line-clamp-2 font-semibold leading-snug group-hover:text-primary">
                    {course.title}
                  </h4>
                  <p className="line-clamp-2 flex-1 text-sm text-muted-foreground">
                    {course.description}
                  </p>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Layers className="h-3 w-3" /> {course.modules} module{course.modules !== 1 ? "s" : ""}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <BookOpen className="h-3 w-3" /> {course.lessons} leçon{course.lessons !== 1 ? "s" : ""}
                    </span>
                  </div>
                  {/* La demande partait d'ici, sans que l'étudiant sache
                      seulement ce que contenait la formation ni qui la donne.
                      La carte mène désormais à la fiche descriptive, où tout
                      figure — organisme compris — et d'où la demande se fait. */}
                  {enrollStatus[course.id] ? (
                    <p className="mt-1 flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                      {enrollStatus[course.id] === "paiement"
                        ? "Accès accordé — règlement en cours de vérification"
                        : "En attente de validation"}
                    </p>
                  ) : (
                    <Button variant="outline" size="sm" className="relative z-10 mt-1 w-full" asChild>
                      <Link href={cheminFormation({ id: course.id, slug: course.slug, organismeSlug: course.org_slug })}>
                        Voir la fiche <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </PageTransition>
  );
}
