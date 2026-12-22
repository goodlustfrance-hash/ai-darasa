"use client";

import Link from "next/link";
import { Academie } from "@/components/landing/academie";

import * as React from "react";
import { Award, Download, Lock } from "lucide-react";
import { PageTransition, StaggerContainer, StaggerItem } from "@/components/animations";
import { useBranding } from "@/components/branding-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { generateCertificatePdf } from "@/lib/certificate";
import { courseProgress, dateDeFin } from "@/lib/course-store";
import { fetchMyCourses } from "@/lib/course-service";
import { fetchSessionUser } from "@/lib/role";
import { libelleNiveau } from "@/lib/types";
import type { Course } from "@/lib/types";

export default function CertificatesPage() {
  const { branding } = useBranding();
  const [progressById, setProgressById] = React.useState<Record<string, number>>({});
  const [loaded, setLoaded] = React.useState(false);
  const [courses, setCourses] = React.useState<Course[]>([]);
  /**
   * Titulaire du certificat.
   *
   * Le nom était écrit en dur dans le code : chaque étudiant téléchargeait
   * un diplôme au nom d'un compte de démonstration.
   */
  const [nomEtudiant, setNomEtudiant] = React.useState("");

  React.useEffect(() => {
    fetchMyCourses().then(({ courses, progressByCourse }) => {
      setProgressById(progressByCourse ?? {});
      setCourses(courses.filter(c => c.is_published && c.modules.length > 0));
      setLoaded(true);
    }).catch(() => setCourses([]));
    fetchSessionUser().then((u) => setNomEtudiant(u?.name || u?.email || ""));
  }, []);

  return (
    <PageTransition className="mx-auto max-w-4xl space-y-8">
      <div className="campus-banniere">
        <Academie sujet="diplome" />
        <h1 className="text-3xl font-bold tracking-tight">Mes certificats</h1>
        <p className="mt-1 text-muted-foreground">
          Terminez un cours à 100 % pour débloquer son certificat de réussite
        </p>
      </div>

      {loaded && !courses.length && (
        <Button asChild><Link href="/student">Mes cours</Link></Button>
      )}
      <StaggerContainer className="space-y-4">
        {courses.map((course) => {
          const progress = progressById[course.id] ?? courseProgress(course);
          const unlocked = progress >= 100;
          return (
            <StaggerItem key={course.id}>
              <Card className="glass border-0">
                <CardContent className="flex flex-wrap items-center gap-4 p-6">
                  <span
                    className={`flex h-12 w-12 items-center justify-center rounded-xl ${
                      unlocked
                        ? "bg-gradient-to-br from-[hsl(var(--brand-primary))] to-[hsl(var(--brand-secondary))] text-white shadow-lg shadow-primary/30"
                        : "bg-secondary text-muted-foreground"
                    }`}
                  >
                    {unlocked ? <Award className="h-6 w-6" /> : <Lock className="h-5 w-5" />}
                  </span>
                  <div className="min-w-0 grow basis-full sm:basis-0">
                    <p className="font-semibold leading-tight">{course.title}</p>
                    <div className="mt-2 flex items-center gap-3">
                      <Progress value={progress} className="h-1.5 max-w-[200px]" />
                      <span className="text-xs text-muted-foreground">{progress} %</span>
                    </div>
                  </div>
                  {unlocked ? (
                    <Button
                      variant="gradient"
                      onClick={() =>
                        generateCertificatePdf({
                          studentName: nomEtudiant,
                          courseTitle: course.title,
                          orgName: branding.name,
                          primaryColor: branding.primaryColor,
                          logoUrl: branding.logoUrl,
                          level: libelleNiveau(course.level),
                          date: new Date(dateDeFin(course.id)),
                        })
                      }
                    >
                      <Download className="h-4 w-4" /> Télécharger le PDF
                    </Button>
                  ) : (
                    <Badge variant="secondary">En cours</Badge>
                  )}
                </CardContent>
              </Card>
            </StaggerItem>
          );
        })}
      </StaggerContainer>
    </PageTransition>
  );
}
