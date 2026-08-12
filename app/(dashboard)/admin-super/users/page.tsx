"use client";

import * as React from "react";
import { GraduationCap, ShieldCheck, TrendingUp, Users } from "lucide-react";
import { PageTransition, StaggerContainer, StaggerItem } from "@/components/animations";
import { AreaChart, DonutChart } from "@/components/charts";
import { PeopleTable } from "@/components/people-table";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { fetchCourses } from "@/lib/course-service";
import { fetchOrgs } from "@/lib/org-service";
import {
  averageProgress,
  isActive,
  progressBuckets,
  signupSeries,
} from "@/lib/people-store";
import type { Person } from "@/lib/people-store";
import { fetchStudents } from "@/lib/student-service";
import type { Course, Organization } from "@/lib/types";

export default function AllUsersPage() {
  const [people, setPeople] = React.useState<Person[]>([]);
  const [courses, setCourses] = React.useState<Course[]>([]);
  const [orgs, setOrgs] = React.useState<Organization[]>([]);
  const [dbMode, setDbMode] = React.useState(false);

  const refresh = React.useCallback(() => {
    fetchStudents().then(setPeople).catch(() => setPeople([]));
  }, []);

  React.useEffect(() => {
    refresh();
    fetchCourses().then(setCourses).catch(() => setCourses([]));
    // Les organisations viennent de la base : la liste locale servait encore
    // « Acme Formation » et « NovaTech Academy », qui n'ont jamais existé.
    fetchOrgs().then(setOrgs).catch(() => setOrgs([]));
    fetch("/api/admin/status", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setDbMode(Boolean(d?.database?.configured)))
      .catch(() => {});
  }, [refresh]);

  const students = people.filter((p) => p.role === "STUDENT");
  const active = students.filter((p) => isActive(p));
  const avgAll = students.length
    ? Math.round(students.reduce((a, p) => a + averageProgress(p), 0) / students.length)
    : 0;

  const stats = [
    { label: "Comptes au total", value: String(people.length), icon: Users },
    { label: "Étudiants", value: String(students.length), icon: GraduationCap },
    { label: "Actifs (7 jours)", value: String(active.length), icon: TrendingUp },
    { label: "Progression moyenne", value: `${avgAll} %`, icon: ShieldCheck },
  ];

  const perOrg = orgs.map((o) => ({
    label: o.name,
    value: people.filter((p) => p.org_id === o.id).length,
    color: o.primary_color,
  }));

  return (
    <PageTransition className="mx-auto max-w-6xl space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Comptes &amp; progressions</h1>
        <p className="mt-1 text-muted-foreground">
          Accès complet à tous les comptes de la plateforme, toutes organisations confondues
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
            <CardTitle>Croissance des comptes</CardTitle>
            <CardDescription>Inscriptions cumulées sur 12 semaines</CardDescription>
          </CardHeader>
          <CardContent>
            <AreaChart data={signupSeries(people)} />
          </CardContent>
        </Card>

        <Card className="glass border-0">
          <CardHeader>
            <CardTitle>Répartition par organisation</CardTitle>
            <CardDescription>Comptes rattachés à chaque client PRO</CardDescription>
          </CardHeader>
          <CardContent>
            <DonutChart data={perOrg} />
          </CardContent>
        </Card>
      </div>

      <Card className="glass border-0">
        <CardHeader>
          <CardTitle>Avancement des étudiants</CardTitle>
          <CardDescription>Répartition par tranche de progression</CardDescription>
        </CardHeader>
        <CardContent>
          <DonutChart data={progressBuckets(people)} />
        </CardContent>
      </Card>

      <PeopleTable
        people={people}
        courses={courses}
        orgs={orgs}
        showOrg
        allowRoleChange
        allowImpersonate={dbMode}
        dbMode={dbMode}
        onRefresh={refresh}
      />
    </PageTransition>
  );
}
