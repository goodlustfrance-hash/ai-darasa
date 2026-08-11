"use client";

import * as React from "react";
import { Award, GraduationCap, TrendingUp, Users } from "lucide-react";
import { PageTransition, StaggerContainer, StaggerItem } from "@/components/animations";
import { AreaChart, BarChart, DonutChart } from "@/components/charts";
import { PeopleTable } from "@/components/people-table";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { fetchCourses } from "@/lib/course-service";
import {
  averageProgress,
  isActive,
  progressBuckets,
  signupSeries,
} from "@/lib/people-store";
import type { Person } from "@/lib/people-store";
import { fetchStudents } from "@/lib/student-service";
import { getActiveOrg } from "@/lib/role";
import type { Course, Organization } from "@/lib/types";

export default function StudentsPage() {
  const [people, setPeople] = React.useState<Person[]>([]);
  const [courses, setCourses] = React.useState<Course[]>([]);
  // Un Admin PRO n'a qu'une organisation : la sienne. La liste ne servait
  // qu'à retrouver un nom, que le serveur joint désormais lui-même — et elle
  // apportait au passage les organisations de démonstration.
  const [orgs] = React.useState<Organization[]>([]);
  const [orgId, setOrgId] = React.useState<string>("org-acme");
  const [dbMode, setDbMode] = React.useState(false);

  const [loadError, setLoadError] = React.useState<string | null>(null);

  const refresh = React.useCallback(() => {
    fetchStudents()
      .then(setPeople)
      .catch((e) => setLoadError(e instanceof Error ? e.message : "Erreur de chargement."));
  }, []);

  React.useEffect(() => {
    // Détection du mode DB pour savoir si le filtre orgId s'applique côté client
    fetch("/api/admin/status", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setDbMode(Boolean(d?.database?.configured)))
      .catch(() => {});
    refresh();
    fetchCourses().then(setCourses).catch(() => setCourses([]));
    setOrgId(getActiveOrg());
  }, [refresh]);

  // En mode DB, l'API /api/admin/students scope déjà les étudiants à l'org de l'admin.
  // Le filtre localStorage orgId n'est utile qu'en mode démo.
  const myPeople = dbMode ? people : people.filter((p) => p.org_id === orgId);
  const students = myPeople.filter((p) => p.role === "STUDENT");
  const active = students.filter((p) => isActive(p));
  const certified = students.filter((p) => p.enrollments.some((e) => e.completed));
  const avg = students.length
    ? Math.round(students.reduce((a, p) => a + averageProgress(p), 0) / students.length)
    : 0;

  // En mode base, l'API ne renvoie déjà que les cours de l'organisation :
  // refiltrer sur l'identifiant local vidait la liste tant que celui-ci
  // n'était pas encore synchronisé avec la session.
  const myCourses = dbMode ? courses : courses.filter((c) => c.org_id === orgId);

  // Taux de complétion réel par cours
  const perCourse = myCourses.map((c) => {
    const enrolled = students.flatMap((s) => s.enrollments.filter((e) => e.course_id === c.id));
    const rate = enrolled.length
      ? Math.round(enrolled.reduce((a, e) => a + e.progress, 0) / enrolled.length)
      : 0;
    return { label: c.title.slice(0, 34), value: rate };
  });

  const stats = [
    { label: "Étudiants inscrits", value: String(students.length), icon: Users },
    { label: "Actifs (7 jours)", value: String(active.length), icon: TrendingUp },
    { label: "Progression moyenne", value: `${avg} %`, icon: GraduationCap },
    { label: "Ont terminé un cours", value: String(certified.length), icon: Award },
  ];

  return (
    <PageTransition className="mx-auto max-w-6xl space-y-8">
      {loadError && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {loadError}
        </div>
      )}
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Mes étudiants</h1>
        <p className="mt-1 text-muted-foreground">
          Suivi détaillé des comptes de votre organisation et de leur progression
        </p>
      </div>

      <StaggerContainer className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <StaggerItem key={s.label}>
            <Card className="glass border-0">
              <CardContent className="flex items-center gap-4 p-6">
                <span className="rounded-lg bg-primary/10 p-2.5 text-primary">
                  <s.icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-2xl font-bold tracking-tight">{s.value}</p>
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                </div>
              </CardContent>
            </Card>
          </StaggerItem>
        ))}
      </StaggerContainer>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="glass border-0">
          <CardHeader>
            <CardTitle>Croissance des inscriptions</CardTitle>
            <CardDescription>Comptes cumulés sur 12 semaines</CardDescription>
          </CardHeader>
          <CardContent>
            <AreaChart data={signupSeries(myPeople)} />
          </CardContent>
        </Card>

        <Card className="glass border-0">
          <CardHeader>
            <CardTitle>Progression moyenne par cours</CardTitle>
            <CardDescription>Calculée sur les inscriptions réelles</CardDescription>
          </CardHeader>
          <CardContent>
            {perCourse.length > 0 ? (
              <BarChart data={perCourse} horizontal suffix=" %" />
            ) : (
              <p className="text-sm text-muted-foreground">Aucun cours pour le moment.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="glass border-0">
        <CardHeader>
          <CardTitle>Répartition des avancements</CardTitle>
          <CardDescription>Nombre d&apos;étudiants par tranche de progression</CardDescription>
        </CardHeader>
        <CardContent>
          <DonutChart data={progressBuckets(myPeople)} />
        </CardContent>
      </Card>

      <PeopleTable
        people={myPeople}
        courses={courses}
        orgs={orgs}
        defaultOrgId={orgId}
        onRefresh={refresh}
      />
    </PageTransition>
  );
}
