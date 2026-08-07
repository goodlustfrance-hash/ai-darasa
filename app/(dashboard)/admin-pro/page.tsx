"use client";

import Link from "next/link";
import { BookOpen, GraduationCap, Plus, Sparkles, Users } from "lucide-react";
import { PageTransition, StaggerContainer, StaggerItem } from "@/components/animations";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CourseCard } from "@/components/course-card";
import { demoCourses } from "@/lib/demo-data";

const STATS = [
  { label: "Cours actifs", value: "2", icon: BookOpen },
  { label: "Étudiants", value: "148", icon: Users },
  { label: "Taux de complétion", value: "73 %", icon: GraduationCap },
];

export default function AdminProPage() {
  const courses = demoCourses.filter((c) => c.org_id === "org-acme");

  return (
    <PageTransition className="mx-auto max-w-6xl space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Tableau de bord</h1>
          <p className="mt-1 text-muted-foreground">
            Gérez les cours et l&apos;expérience de vos étudiants
          </p>
        </div>
        <Button variant="gradient" asChild>
          <Link href="/admin-pro/builder">
            <Sparkles className="h-4 w-4" /> Générer un cours IA
          </Link>
        </Button>
      </div>

      <StaggerContainer className="grid gap-4 sm:grid-cols-3">
        {STATS.map((s) => (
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

      <div>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-semibold tracking-tight">Vos cours</h2>
          <Button variant="outline" size="sm" asChild>
            <Link href="/admin-pro/builder">
              <Plus className="h-4 w-4" /> Nouveau cours
            </Link>
          </Button>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((course) => (
            <CourseCard
              key={course.id}
              course={course}
              href={`/admin-pro/builder/${course.id}`}
            />
          ))}
        </div>
      </div>
    </PageTransition>
  );
}
