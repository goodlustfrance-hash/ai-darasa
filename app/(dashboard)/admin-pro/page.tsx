"use client";

import { Pilotage, publication, publications, useRecherche } from "@/components/pilotage";
import { Academie } from "@/components/landing/academie";

import * as React from "react";
import Link from "next/link";
import { BookOpen, Copy, GraduationCap, Plus, Sparkles, Trash2, Layers } from "lucide-react";
import { PageTransition, StaggerContainer, StaggerItem } from "@/components/animations";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { origineCanonique } from "@/lib/origine";
import { CourseCard } from "@/components/course-card";
import { NewCourseDialog } from "@/components/new-course-dialog";
import { fetchCourses } from "@/lib/course-service";
import { countLessons } from "@/lib/demo-data";
import type { Course } from "@/lib/types";
import { adresseApprenant } from "@/lib/adresse-apprenant";
import { cheminFormation } from "@/lib/slug";

export default function AdminProPage() {
  const [courses, setCourses] = React.useState<Course[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [newCourseOpen, setNewCourseOpen] = React.useState(false);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);

  const recherche = useRecherche();
  const visibles = recherche.selection(courses, publication);

  async function deleteCourse(courseId: string) {
    if (!confirm("Supprimer cette formation ? Cette action est irréversible.")) return;
    setDeletingId(courseId);
    try {
      const res = await fetch(`/api/courses/${courseId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Erreur lors de la suppression");
      reload();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Erreur lors de la suppression");
    } finally {
      setDeletingId(null);
    }
  }

  function shareUrl(course: Course) {
    // `www.` retiré : le site répond sur les deux noms, un seul fait foi.
    const origine = origineCanonique();
    const url = adresseApprenant(origine, course);
    const manuel = () => window.prompt("Copier le lien", url);
    if (!navigator.clipboard) return manuel();
    navigator.clipboard.writeText(url).then(() => {
      setCopiedId(course.id);
      setTimeout(() => setCopiedId(null), 2000);
    }).catch(manuel);
  }

  const reload = React.useCallback(() => {
    fetchCourses()
      .then(setCourses)
      .catch((e) => setError(e instanceof Error ? e.message : "Chargement impossible."))
      .finally(() => setLoading(false));
  }, []);

  React.useEffect(() => { reload(); }, [reload]);

  return (
    <PageTransition className="mx-auto max-w-6xl space-y-8">
      <NewCourseDialog
        open={newCourseOpen}
        onClose={() => { setNewCourseOpen(false); reload(); }}
      />

      <div className="campus-pilotage">
        <div className="campus-banniere">
          <Academie sujet="livres" />
          <h1 className="text-3xl font-bold tracking-tight">Tableau de bord</h1>
          <p className="mt-1 text-muted-foreground">
            Gérez les cours et l&apos;expérience de vos étudiants
          </p>
        <div className="campus-actions flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setNewCourseOpen(true)}>
            <Plus className="h-4 w-4" /> Nouvelle formation
          </Button>
          <Button variant="gradient" asChild>
            <Link href="/admin-pro/builder">
              <Sparkles className="h-4 w-4" /> Générer avec l&apos;IA
            </Link>
          </Button>
        </div>
        </div>
      </div>

      <StaggerContainer className="campus-chiffres grid grid-cols-3 gap-2 sm:gap-4">
        {[
          { label: "Cours", value: String(courses.length), icon: BookOpen },
          {
            label: "Publiés",
            value: String(courses.filter((c) => c.is_published).length),
            icon: GraduationCap,
          },
          {
            label: "Leçons au total",
            value: String(courses.reduce((a, c) => a + countLessons(c), 0)),
            icon: Layers,
          },
        ].map((s) => (
          <StaggerItem key={s.label}>
            <Card className="glass border-0">
              <CardContent className="flex items-center gap-4 p-6">
                <span className="rounded-lg bg-primary/10 p-2.5 text-primary">
                  <s.icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-2xl font-bold tracking-tight">{s.value}</p>
                  <p className="text-sm text-muted-foreground">{s.label}</p>
                </div>
              </CardContent>
            </Card>
          </StaggerItem>
        ))}
      </StaggerContainer>

      <Pilotage />

      <div>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-semibold tracking-tight">Vos cours</h2>
        </div>

        {courses.length > 0 && recherche.barre(publications, visibles.length)}
        {error && (
          <Card className="border-destructive/40 bg-destructive/5">
            <CardContent className="space-y-3 p-5">
              <p className="text-sm text-destructive">{error}</p>
              <Button variant="outline" size="sm" asChild>
                <a href="/login">Se connecter</a>
              </Button>
            </CardContent>
          </Card>
        )}

        {!error && loading && (
          <p className="text-sm text-muted-foreground">Chargement des cours…</p>
        )}

        {!error && !loading && courses.length === 0 && (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
              <p className="text-sm text-muted-foreground">
                Aucun cours pour le moment.
              </p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setNewCourseOpen(true)}>
                  <Plus className="h-4 w-4" /> Cours vide
                </Button>
                <Button variant="gradient" size="sm" asChild>
                  <Link href="/admin-pro/builder">
                    <Sparkles className="h-4 w-4" /> Générer avec l&apos;IA
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {visibles.map((course) => (
            <CourseCard
              key={course.id}
              course={course}
              href={`/admin-pro/builder/${course.id}`}
              footer={
                <div className="flex flex-wrap gap-2 pt-1">
                  {course.is_published && <Button
                    variant="outline"
                    size="sm"
                    className="min-w-[7rem] flex-1 gap-1.5 text-xs"
                    onClick={(e) => { e.preventDefault(); shareUrl(course); }}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copiedId === course.id ? "Copié !" : "Partager"}
                  </Button>}
                  <Button variant="outline" size="sm" className="min-w-[7rem] flex-1 gap-1.5 text-xs" asChild>
                    <a href={`/preview/${course.id}?from=/admin-pro`}>Aperçu</a>
                  </Button>
                  {course.is_published && <Button variant="outline" size="sm" className="flex-1 text-xs" asChild>
                    <Link
                      href={cheminFormation({ id: course.id, slug: course.slug, organismeSlug: course.org_slug })}
                      target="_blank"
                      onClick={(e) => e.stopPropagation()}
                    >
                      Aperçu public
                    </Link>
                  </Button>}
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                    disabled={deletingId === course.id}
                    onClick={(e) => { e.preventDefault(); deleteCourse(course.id); }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {deletingId === course.id ? "…" : "Supprimer"}
                  </Button>
                </div>
              }
            />
          ))}
        </div>
      </div>
    </PageTransition>
  );
}
