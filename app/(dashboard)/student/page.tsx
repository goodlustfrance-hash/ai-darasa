"use client";

import { useRecherche } from "@/components/pilotage";
import { Academie } from "@/components/landing/academie";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, CheckCircle2, Layers, Loader2, PlayCircle, Trophy } from "lucide-react";
import { PageTransition } from "@/components/animations";
import { Button } from "@/components/ui/button";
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
  const [progress, setProgress] = React.useState<Record<string, number>>({});
  const progression = (course: Course) => progress[course.id] ?? courseProgress(course);
  const [availableOrgs, setAvailableOrgs] = React.useState<PublicOrg[]>([]);
  // Demandes déjà envoyées : la carte le rappelle, sinon l'étudiant repart
  // en boucle vers la fiche sans comprendre pourquoi rien ne bouge.
  const [enrollStatus, setEnrollStatus] = React.useState<
    Record<string, "sent" | "paiement">
  >({});

  React.useEffect(() => {
    fetchMyCourses()
      .then(({ courses: all, progressByCourse, pendingIds, attentePaiementIds }) => {
        setProgress(progressByCourse ?? {});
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

  const recherche = useRecherche();
  const catalogue = useRecherche();
  const categorie = (c: Course) => progression(c) >= 100 ? 3 : progression(c) > 0 ? 1 : 2;
  const reprise = courses.find(c => progression(c) < 100) ?? courses[0];
  const visibles = recherche.selection(courses, categorie);
  const offres = catalogue.selection(available, c => enrollStatus[c.id] ? 1 : 2);

  return (
    <PageTransition className="mx-auto max-w-6xl space-y-8">
      <div className="campus-banniere">
        <Academie sujet="toque" />
        <h1 className="text-3xl font-bold tracking-tight">Mon espace apprenant</h1>
        <p className="mt-1 text-muted-foreground">
          Continuez votre apprentissage ou découvrez de nouvelles formations
        </p>
      </div>

      <div className="campus-progressions">
      {reprise && (
        <a
          href={`/student/player/${reprise.id}`}
          className="campus-reprise group relative flex items-center overflow-hidden rounded-xl bg-[#0c2237] transition-shadow hover:shadow-lg"
        >
          {(
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={reprise.cover_image || "/images/premium/ecoute.webp"}
              alt=""
              className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-[#0c2237] via-[#0c2237]/80 to-transparent" />
          <div className="relative flex flex-col gap-3 p-5 md:p-10">
            <span className="flex w-fit items-center gap-1.5 rounded-full border border-white/20 bg-white/15 px-3 py-1 text-xs font-semibold text-white backdrop-blur">
              <PlayCircle className="h-3.5 w-3.5" /> {progression(reprise) >= 100 ? "Revoir le cours" : "Continuer l’apprentissage"}
            </span>
            <h2 className="max-w-lg font-bold text-2xl leading-tight text-white md:text-4xl">
              {reprise.title}
            </h2>
            <div className="flex max-w-sm items-center gap-3">
              <Progress value={progression(reprise)} className="h-1.5 bg-white/20" />
              <span className="whitespace-nowrap text-sm font-medium text-white">
                {progression(reprise)} %
              </span>
            </div>
          </div>
        </a>
      )}

      <div className="campus-chiffres grid grid-cols-2 gap-3">
        <a href={courses.length ? "#mes-cours" : available.length ? "#formations-disponibles" : "/formations"} className="glass flex items-center gap-3 p-4 hover:ring-1 hover:ring-primary">
          <BookOpen aria-hidden className="text-primary" />
          <div><strong className="text-2xl">{courses.length}</strong><p className="text-sm">Mes cours</p></div>
        </a>
        <Link href="/student/certificates" className="glass flex items-center gap-3 p-4 hover:ring-1 hover:ring-primary">
          <Trophy aria-hidden className="text-orange-500" />
          <div><strong className="text-2xl">{courses.filter(c => progression(c) >= 100).length}</strong><p className="text-sm">Mes certificats</p></div>
        </Link>
      </div>

      </div>

      {/* Mes cours */}
      {courses.length > 0 && (
        <div>
          <h2 id="mes-cours" className="mb-4 scroll-mt-24 text-xl font-semibold tracking-tight">Mes cours</h2>
          {recherche.barre(["Tous", "En cours", "À commencer", "Terminés"], visibles.length)}
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {visibles.map((course) => (
              <CourseCard
                key={course.id}
                course={course}
                href={`/student/player/${course.id}`}
                progress={progression(course)}
              />
            ))}
          </div>
        </div>
      )}

      {/* Catalogue — formations disponibles */}
      {available.length > 0 && (
        <div>
          <h2 id="formations-disponibles" className="mb-1 scroll-mt-24 text-xl font-semibold tracking-tight">Formations disponibles</h2>
          <p className="mb-4 text-sm text-muted-foreground">
            Découvrez d&apos;autres formations et demandez votre inscription.
          </p>
          {catalogue.barre(["Tous", "Mes demandes", "À découvrir"], offres.length)}
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {offres.map((course) => (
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
                  className={`pointer-events-none relative aspect-video overflow-hidden bg-gradient-to-br ${course.cover_gradient ?? "from-[#16375a] to-[#081b32]"}`}
                >
                  {(
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={course.cover_image || '/images/premium/livres.webp'}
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
