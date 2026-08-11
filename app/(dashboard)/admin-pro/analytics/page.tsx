"use client";

import * as React from "react";
import Link from "next/link";
import { Award, BookOpen, Clock, GraduationCap, Target, Users } from "lucide-react";
import { PageTransition, StaggerContainer, StaggerItem } from "@/components/animations";
import { AreaChart, BarChart, DonutChart } from "@/components/charts";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { countLessons } from "@/lib/demo-data";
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
import type { Course } from "@/lib/types";

const DAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

export default function AnalyticsPage() {
  const [people, setPeople] = React.useState<Person[]>([]);
  const [courses, setCourses] = React.useState<Course[]>([]);
  const [orgId, setOrgId] = React.useState("org-acme");

  React.useEffect(() => {
    fetchStudents().then(setPeople).catch(() => setPeople([]));
    fetchCourses().then(setCourses).catch(() => setCourses([]));
    setOrgId(getActiveOrg());
  }, []);

  const myPeople = people.filter((p) => p.org_id === orgId);
  const students = myPeople.filter((p) => p.role === "STUDENT");
  const myCourses = courses.filter((c) => c.org_id === orgId);

  const active = students.filter((p) => isActive(p));
  const allEnrollments = students.flatMap((s) => s.enrollments);
  const completedCount = allEnrollments.filter((e) => e.completed).length;
  const quizScores = allEnrollments
    .map((e) => e.quiz_score)
    .filter((s): s is number => s != null);
  const avgQuiz = quizScores.length
    ? Math.round(quizScores.reduce((a, s) => a + s, 0) / quizScores.length)
    : 0;
  const avgProgress = students.length
    ? Math.round(students.reduce((a, p) => a + averageProgress(p), 0) / students.length)
    : 0;

  // Activité des 7 derniers jours, déduite des dates de dernière connexion
  const weekly = DAYS.map((label, i) => {
    const target = new Date();
    target.setDate(target.getDate() - (6 - i));
    const value = allEnrollments.filter((e) => {
      if (!e.last_active) return false; // cours jamais ouvert
      return new Date(e.last_active).toDateString() === target.toDateString();
    }).length;
    return { label, value };
  });

  const completion = myCourses.map((c) => {
    const enrolled = allEnrollments.filter((e) => e.course_id === c.id);
    const rate = enrolled.length
      ? Math.round(enrolled.reduce((a, e) => a + e.progress, 0) / enrolled.length)
      : 0;
    return { course: c, rate, learners: enrolled.length };
  });

  const kpis = [
    { label: "Étudiants actifs (7 j)", value: String(active.length), icon: Users },
    { label: "Inscriptions aux cours", value: String(allEnrollments.length), icon: BookOpen },
    { label: "Score moyen aux quiz", value: `${avgQuiz} %`, icon: Target },
    { label: "Cours terminés", value: String(completedCount), icon: Award },
  ];

  return (
    <PageTransition className="mx-auto max-w-6xl space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Analytics</h1>
        <p className="mt-1 text-muted-foreground">
          Données réelles de vos {students.length} étudiants sur {myCourses.length} cours
        </p>
      </div>

      <StaggerContainer className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((k) => (
          <StaggerItem key={k.label}>
            <Card className="glass border-0">
              <CardContent className="flex items-center gap-4 p-6">
                <span className="rounded-lg bg-primary/10 p-2.5 text-primary">
                  <k.icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-2xl font-bold tracking-tight">{k.value}</p>
                  <p className="text-xs text-muted-foreground">{k.label}</p>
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
            <CardTitle>Activité des 7 derniers jours</CardTitle>
            <CardDescription>Sessions d&apos;apprentissage par jour</CardDescription>
          </CardHeader>
          <CardContent>
            <BarChart data={weekly} height={190} />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="glass border-0">
          <CardHeader>
            <CardTitle>Progression par cours</CardTitle>
            <CardDescription>Moyenne calculée sur les inscrits réels</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {completion.length === 0 && (
              <p className="text-sm text-muted-foreground">Aucun cours pour le moment.</p>
            )}
            {completion.map(({ course, rate, learners }) => (
              <div key={course.id} className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <Link
                    href={`/admin-pro/builder/${course.id}`}
                    className="font-medium hover:text-primary"
                  >
                    {course.title}
                  </Link>
                  <span className="flex items-center gap-2">
                    <Badge variant="secondary">{learners} inscrits</Badge>
                    <span className="tabular-nums text-primary">{rate} %</span>
                  </span>
                </div>
                <Progress value={rate} />
                <p className="text-xs text-muted-foreground">
                  {course.modules.length} modules · {countLessons(course)} leçons
                </p>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="glass border-0">
          <CardHeader>
            <CardTitle>Répartition des avancements</CardTitle>
            <CardDescription>Nombre d&apos;étudiants par tranche</CardDescription>
          </CardHeader>
          <CardContent>
            <DonutChart data={progressBuckets(myPeople)} />
            <p className="mt-4 text-xs text-muted-foreground">
              Progression moyenne de la promotion :{" "}
              <span className="font-semibold text-primary">{avgProgress} %</span>
            </p>
          </CardContent>
        </Card>
      </div>
    </PageTransition>
  );
}
