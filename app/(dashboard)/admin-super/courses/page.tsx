"use client";
import { Corbeille } from "@/components/corbeille";

import { SupportCours } from "@/components/support-cours";

import * as React from "react";
import { BookOpen, Building2, GraduationCap, RefreshCw, Trash2 } from "lucide-react";
import { PageTransition, StaggerContainer, StaggerItem } from "@/components/animations";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

interface CourseRow {
  id: string;
  title: string;
  description: string;
  coverImage: string | null;
  coverGradient: string | null;
  isPublished: boolean;
  createdAt: string;
  orgId: string;
  orgName: string | null;
  orgSlug: string | null;
}

interface OrgOption {
  id: string;
  name: string;
}

export default function SuperCoursesPage() {
  const [courses, setCourses] = React.useState<CourseRow[]>([]);
  const [orgs, setOrgs] = React.useState<OrgOption[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const [reassigning, setReassigning] = React.useState<string | null>(null);
  const [dbMode, setDbMode] = React.useState(false);

  const load = React.useCallback(() => {
    setLoading(true);
    setError(null);
    fetch("/api/admin/status", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        const isDb = Boolean(d?.database?.configured);
        setDbMode(isDb);
        if (!isDb) {
          setLoading(false);
          return;
        }
        return fetch("/api/admin/super/courses", { cache: "no-store" })
          .then((r) => r.json())
          .then((d) => {
            setCourses(d.courses ?? []);
            setOrgs(d.orgs ?? []);
          });
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Erreur de chargement"))
      .finally(() => setLoading(false));
  }, []);

  React.useEffect(() => { load(); }, [load]);

  async function deleteCourse(id: string, title: string) {
    if (!confirm(`Déplacer cette formation dans la corbeille pour 30 jours ?`)) return;
    setDeletingId(id);
    try {
      const res = await fetch(`/api/admin/super/courses?id=${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Erreur lors de la suppression");
      setCourses((prev) => prev.filter((c) => c.id !== id));
    } catch (e) {
      alert(e instanceof Error ? e.message : "Erreur");
    } finally {
      setDeletingId(null);
    }
  }

  async function reassignCourse(courseId: string, orgId: string) {
    setReassigning(courseId);
    try {
      const res = await fetch("/api/admin/super/courses", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId, orgId }),
      });
      if (!res.ok) throw new Error("Erreur lors de la réassignation");
      setCourses((prev) =>
        prev.map((c) =>
          c.id === courseId
            ? { ...c, orgId, orgName: orgs.find((o) => o.id === orgId)?.name ?? c.orgName }
            : c
        )
      );
    } catch (e) {
      alert(e instanceof Error ? e.message : "Erreur");
    } finally {
      setReassigning(null);
    }
  }

  return (
    <PageTransition className="mx-auto max-w-6xl space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Toutes les formations</h1>
          <p className="mt-1 text-muted-foreground">
            Gérez, supprimez ou réassignez les formations de toutes les organisations
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load}>
          <RefreshCw className="h-4 w-4" /> Actualiser
        </Button>
      </div>

      {dbMode && <Corbeille count={courses.length} />}
      {!dbMode && !loading && (
        <Card className="border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30">
          <CardContent className="p-5 text-sm text-amber-800 dark:text-amber-300">
            Mode démo — les formations sont gérées en localStorage par organisation.
            Configurez une base de données pour accéder à la gestion centralisée.
          </CardContent>
        </Card>
      )}

      {error && (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="p-5 text-sm text-destructive">{error}</CardContent>
        </Card>
      )}

      {loading && (
        <p className="text-sm text-muted-foreground">Chargement des formations…</p>
      )}

      {dbMode && !loading && courses.length === 0 && !error && (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
            <BookOpen className="h-10 w-10 text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground">Aucune formation pour le moment.</p>
          </CardContent>
        </Card>
      )}

      {dbMode && !loading && courses.length > 0 && (
        <StaggerContainer className="grid gap-4">
          {courses.map((course) => (
            <StaggerItem key={course.id}>
              <Card className="glass border-0">
                <CardContent className="flex flex-wrap items-center gap-4 p-4">
                  {/* Vignette */}
                  <div
                    className="h-16 w-24 shrink-0 overflow-hidden rounded-lg"
                    style={{
                      background: course.coverImage
                        ? undefined
                        : `var(--gradient-${course.coverGradient?.replace(/\s+/g, "-") ?? "default"}, #6366f1)`,
                      backgroundColor: course.coverImage ? "#f3f4f6" : undefined,
                    }}
                  >
                    {course.coverImage ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={course.coverImage}
                        alt=""
                        className="h-full w-full object-cover object-top"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center">
                        <GraduationCap className="h-6 w-6 text-white/70" />
                      </div>
                    )}
                  </div>

                  {/* Infos */}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{course.title}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <Badge variant={course.isPublished ? "default" : "secondary"} className="text-[10px]">
                        {course.isPublished ? "Publié" : "Brouillon"}
                      </Badge>
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Building2 className="h-3 w-3" />
                        {course.orgName ?? course.orgId}
                      </span>
                    </div>
                  </div>

                  {/* Réassigner */}
                  <div className="flex flex-wrap items-center gap-2">
                    <SupportCours cours={course.id} organisme={course.orgName ?? undefined}/>
                    <select
                      value={course.orgId}
                      disabled={reassigning === course.id}
                      onChange={(e) => reassignCourse(course.id, e.target.value)}
                      className="h-8 w-full min-w-0 rounded-md border border-input bg-background px-2 text-xs focus:outline-none focus:ring-2 focus:ring-ring sm:w-48"
                    >
                      {orgs.map((org) => (
                        <option key={org.id} value={org.id}>{org.name}</option>
                      ))}
                    </select>

                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
                      disabled={deletingId === course.id}
                      onClick={() => deleteCourse(course.id, course.title)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {deletingId === course.id ? "…" : "Supprimer"}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </StaggerItem>
          ))}
        </StaggerContainer>
      )}
    </PageTransition>
  );
}
