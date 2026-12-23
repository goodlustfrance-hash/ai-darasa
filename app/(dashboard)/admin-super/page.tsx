"use client";

import { Pilotage, publication, publications, useRecherche } from "@/components/pilotage";
import { Academie } from "@/components/landing/academie";

import * as React from "react";
import Link from "next/link";
import {
  BookOpen,
  Building2,
  CheckCircle2,
  Database,
  Eye,
  GraduationCap,
  Loader2,
  Mail,
  Pencil,
  Trash2,
  XCircle,
} from "lucide-react";
import { PageTransition, StaggerContainer, StaggerItem } from "@/components/animations";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { countLessons } from "@/lib/demo-data";
import { fetchCourses } from "@/lib/course-service";
import { loadOrgs } from "@/lib/org-store";
import { AreaChart, BarChart, DonutChart } from "@/components/charts";
import { progressBuckets, signupSeries } from "@/lib/people-store";
import type { Person } from "@/lib/people-store";
import { fetchStudents } from "@/lib/student-service";
import type { Course, Organization } from "@/lib/types";
import { formatDate } from "@/lib/utils";

interface Stockage {
  total_bytes: number;
  tables: { name: string; bytes: number; rows: number }[];
  media: { count: number; bytes: number };
  courses: { count: number; content_bytes: number; cover_bytes: number };
}

/** 1 234 567 octets → « 1,2 Mo ». */
function octets(v: number): string {
  if (v < 1024) return `${v} o`;
  if (v < 1024 * 1024) return `${(v / 1024).toFixed(1).replace(".", ",")} Ko`;
  if (v < 1024 * 1024 * 1024) return `${(v / 1048576).toFixed(1).replace(".", ",")} Mo`;
  return `${(v / 1073741824).toFixed(2).replace(".", ",")} Go`;
}

export default function SuperAdminPage() {
  const [orgs, setOrgs] = React.useState<Organization[]>([]);
  const [courses, setCourses] = React.useState<Course[]>([]);
  const [people, setPeople] = React.useState<Person[]>([]);
  const [stockage, setStockage] = React.useState<Stockage | null>(null);
  /** null = jamais lancé, « en cours », sinon le compte rendu affiché. */
  const [menage, setMenage] = React.useState<string | null>(null);

  async function faireLeMenage() {
    setMenage("en cours");
    try {
      const res = await fetch("/api/admin/super/storage", { method: "POST" });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? "Ménage impossible.");
      setMenage(
        d.supprimes > 0
          ? `${d.supprimes} fichier${d.supprimes > 1 ? "s" : ""} orphelin${d.supprimes > 1 ? "s" : ""} supprimé${d.supprimes > 1 ? "s" : ""}, ${octets(d.octets)} libéré${d.octets > 1 ? "s" : ""}.${d.compacte ? " Espace rendu à l'hébergeur." : " La table n'a pas pu être compactée : l'espace sera réutilisé sur place."}`
          : `Aucun fichier orphelin. Les ${d.restants} fichier${d.restants > 1 ? "s" : ""} en base (${octets(d.octets_restants)}) sont tous utilisés — le ménage se fait aussi tout seul à chaque analyse de support.`
      );
      // Le tableau doit refléter la base après le ménage, pas avant.
      const frais = await fetch("/api/admin/super/storage", { cache: "no-store" });
      if (frais.ok) setStockage(await frais.json());
    } catch (e) {
      setMenage(e instanceof Error ? e.message : "Ménage impossible.");
    }
  }
  const [emailTo, setEmailTo] = React.useState("");
  const [emailStatus, setEmailStatus] = React.useState<null | { ok: boolean; message: string }>(null);
  const [emailLoading, setEmailLoading] = React.useState(false);

  async function testEmail() {
    setEmailLoading(true);
    setEmailStatus(null);
    try {
      const res = await fetch("/api/admin/test-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: emailTo }),
      });
      const data = await res.json();
      setEmailStatus({
        ok: data.ok,
        message: data.ok ? `Email envoyé à ${emailTo || "contact@aidarasa.com"} avec succès.` : (data.error ?? "Erreur inconnue"),
      });
    } catch {
      setEmailStatus({ ok: false, message: "Erreur réseau lors du test." });
    } finally {
      setEmailLoading(false);
    }
  }

  React.useEffect(() => {
    // Les organisations viennent de la BASE, non du navigateur. Le
    // localStorage gardait « Acme Formation » et « NovaTech Academy », deux
    // organisations de démonstration qui n'existent nulle part ailleurs et
    // faussaient tous les graphiques.
    setOrgs(loadOrgs());
    fetch("/api/admin/super/orgs", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { orgs?: Organization[] } | null) => {
        if (d?.orgs) setOrgs(d.orgs);
      })
      .catch(() => {});

    fetchCourses().then(setCourses).catch(() => setCourses([]));
    fetchStudents().then(setPeople).catch(() => setPeople([]));

    fetch("/api/admin/super/storage", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Stockage | null) => setStockage(d))
      .catch(() => {});
  }, []);

  const recherche = useRecherche();
  const visibles = recherche.selection(courses, publication, c => orgs.find(o => o.id === c.org_id)?.name ?? "");
  const totalLessons = courses.reduce((acc, c) => acc + countLessons(c), 0);
  const published = courses.filter((c) => c.is_published).length;

  const stats = [
    { label: "Clients PRO", value: String(orgs.length), sub: "organisations actives", icon: Building2, href: "/admin-super/clients" },
    { label: "Comptes", value: String(people.length), sub: `${people.filter((p) => p.role === "STUDENT").length} étudiants`, icon: GraduationCap, href: "/admin-super/users" },
    { label: "Cours sur la plateforme", value: String(courses.length), sub: `${published} publiés`, icon: BookOpen, href: "#courses" },
    { label: "Leçons au total", value: String(totalLessons), sub: "tous clients confondus", icon: BookOpen, href: "#courses" },
  ];

  return (
    <PageTransition className="mx-auto max-w-6xl space-y-8">
      <div className="campus-banniere">
        <Academie sujet="academie" />
        <h1 className="text-3xl font-bold tracking-tight">Vue globale</h1>
        <p className="mt-1 text-muted-foreground">
          Supervision de l&apos;ensemble de la plateforme — accès complet à tous les
          clients et tous les cours
        </p>
      </div>

      <StaggerContainer className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <StaggerItem key={s.label}>
            <Link href={s.href} className="block">
              <Card className="glass border-0 transition-all hover:-translate-y-0.5 hover:shadow-lg hover:shadow-primary/10">
                <CardContent className="p-6">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-sm text-muted-foreground">{s.label}</p>
                      <p className="mt-1 text-3xl font-bold tracking-tight">{s.value}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{s.sub}</p>
                    </div>
                    <span className="rounded-lg bg-primary/10 p-2.5 text-primary">
                      <s.icon className="h-5 w-5" />
                    </span>
                  </div>
                </CardContent>
              </Card>
            </Link>
          </StaggerItem>
        ))}
      </StaggerContainer>

      <Pilotage personnes={people} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="glass border-0">
          <CardHeader>
            <CardTitle>Clients PRO</CardTitle>
            <CardDescription>
              <Link href="/admin-super/clients" className="text-primary hover:underline">
                Gérer les organisations →
              </Link>
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {orgs.map((org) => {
              const orgCourses = courses.filter((c) => c.org_id === org.id).length;
              return (
                <div key={org.id} className="flex flex-wrap items-center gap-3 rounded-lg border p-3">
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-sm font-bold text-white"
                    style={{
                      background: `linear-gradient(135deg, ${org.primary_color}, ${org.secondary_color})`,
                    }}
                  >
                    {org.name.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{org.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {orgCourses} cours · {org.domain ?? "sans domaine"} · depuis le{" "}
                      {formatDate(org.created_at)}
                    </p>
                  </div>
                  <Badge variant={org.domain ? "success" : "secondary"} className="shrink-0">
                    {org.domain ? "Actif" : "Interne"}
                  </Badge>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card className="glass border-0" id="courses" style={{scrollMarginTop: 90}}>
          <CardHeader>
            <CardTitle>Tous les cours de la plateforme</CardTitle>
            <CardDescription>
              Recherchez par titre ou par organisme.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {courses.length > 0 && recherche.barre(publications, visibles.length)}
            {visibles.map((course) => {
              const org = orgs.find((o) => o.id === course.org_id);
              return (
                <div key={course.id} className="space-y-2 rounded-lg border p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="min-w-0 flex-1 truncate font-medium leading-tight">{course.title}</p>
                    <Badge variant={course.is_published ? "success" : "warning"} className="shrink-0">
                      {course.is_published ? "Publié" : "Brouillon"}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="min-w-0 text-xs text-muted-foreground">
                      {org?.name ?? "Client supprimé"} · {course.modules.length} modules ·{" "}
                      {countLessons(course)} leçons
                    </p>
                    <div className="flex shrink-0 gap-1">
                      <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" asChild>
                        <Link href={`/admin-pro/builder/${course.id}`}>
                          <Pencil className="h-3 w-3" /> Éditer
                        </Link>
                      </Button>
                      <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" asChild>
                        {/* Aperçu formateur : ne bascule pas sur l'espace étudiant */}
                        <a href={`/preview/${course.id}?from=/admin-super`}>
                          <Eye className="h-3 w-3" /> Voir
                        </a>
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Courbes détaillées */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="glass border-0">
          <CardHeader>
            <CardTitle>Croissance de la plateforme</CardTitle>
            <CardDescription>Comptes cumulés sur 12 semaines</CardDescription>
          </CardHeader>
          <CardContent>
            <AreaChart data={signupSeries(people)} />
          </CardContent>
        </Card>

        <Card className="glass border-0">
          <CardHeader>
            <CardTitle>Comptes par organisation</CardTitle>
            <CardDescription>Répartition entre vos clients PRO</CardDescription>
          </CardHeader>
          <CardContent>
            <DonutChart
              data={orgs.map((o) => ({
                label: o.name,
                value: people.filter((p) => p.org_id === o.id).length,
                color: o.primary_color,
              }))}
            />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="glass border-0">
          <CardHeader>
            <CardTitle>Cours par organisation</CardTitle>
            <CardDescription>Volume de contenu produit par client</CardDescription>
          </CardHeader>
          <CardContent>
            <BarChart
              data={orgs.map((o) => ({
                label: o.name,
                value: courses.filter((c) => c.org_id === o.id).length,
              }))}
              horizontal
            />
          </CardContent>
        </Card>

        <Card className="glass border-0">
          <CardHeader>
            <CardTitle>Avancement global des étudiants</CardTitle>
            <CardDescription>Toutes organisations confondues</CardDescription>
          </CardHeader>
          <CardContent>
            <DonutChart data={progressBuckets(people)} />
          </CardContent>
        </Card>
      </div>

      <Card className="glass border-0">
        <CardHeader>
          <CardTitle>Stockage de la base</CardTitle>
          <CardDescription>
            {stockage ? (
              <>
                <strong>{octets(stockage.total_bytes)}</strong> occupés —{" "}
                {stockage.media.count} fichier{stockage.media.count > 1 ? "s" : ""} importé
                {stockage.media.count > 1 ? "s" : ""} ({octets(stockage.media.bytes)}) et{" "}
                {stockage.courses.count} formation{stockage.courses.count > 1 ? "s" : ""} (
                {octets(stockage.courses.content_bytes + stockage.courses.cover_bytes)}).
              </>
            ) : (
              "Lecture de la base…"
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {stockage && (
            <>
              <div className="space-y-1.5">
                {stockage.tables
                  .filter((t) => t.bytes > 0)
                  .map((t) => (
                    <div key={t.name} className="flex items-center gap-3 text-xs">
                      <span className="w-40 shrink-0 truncate font-mono text-muted-foreground">
                        {t.name}
                      </span>
                      <Progress
                        value={Math.round((t.bytes / Math.max(1, stockage.total_bytes)) * 100)}
                        className="h-2 flex-1"
                      />
                      <span className="w-20 shrink-0 text-right tabular-nums">
                        {octets(t.bytes)}
                      </span>
                    </div>
                  ))}
              </div>
              {/* Entretien.
                  Les formations supprimées AVANT que le ménage automatique
                  n'existe ont laissé leurs fichiers en base. Ce bouton les
                  retrouve : ils ne sont plus cités par aucune formation,
                  aucun logo, aucun réglage. */}
              <div className="flex flex-wrap items-center gap-3 rounded-lg border p-3">
                <div className="min-w-0 grow basis-full sm:basis-0">
                  <p className="text-xs font-medium">Fichiers orphelins</p>
                  <p className="text-xs text-muted-foreground">
                    Les fichiers d&apos;une formation sont désormais effacés avec elle. Ceux
                    des suppressions passées sont encore là — ce ménage les retire et rend
                    l&apos;espace à l&apos;hébergeur.
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={faireLeMenage} disabled={menage === "en cours"}>
                  {menage === "en cours" ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Ménage…
                    </>
                  ) : (
                    <>
                      <Trash2 className="h-3.5 w-3.5" /> Libérer l&apos;espace
                    </>
                  )}
                </Button>
              </div>
              {menage && menage !== "en cours" && (
                <p className="rounded-lg border border-emerald-400/40 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                  {menage}
                </p>
              )}

              {/* La question « comment augmenter » revient sans cesse : la
                  réponse ne se trouve pas dans l'application. */}
              <p className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
                La place disponible dépend de votre offre d&apos;hébergement, pas de la
                plateforme : elle s&apos;augmente chez votre hébergeur de base de données.
                Les fichiers importés (images, PDF, vidéos) pèsent le plus lourd — chacun
                est limité à 20 Mo à l&apos;envoi.
              </p>
            </>
          )}
        </CardContent>
      </Card>

      {/* ── Diagnostics système ─────────────────────────────────────────── */}
      <Card className="glass border-0">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5 text-primary" />
            Diagnostics SMTP
          </CardTitle>
          <CardDescription>
            Vérifiez que les emails transactionnels (inscriptions, validations) fonctionnent.
            Si les emails n&apos;arrivent pas, assurez-vous que les variables SMTP sont bien configurées
            dans <code className="rounded bg-muted px-1 text-xs">Vercel → Settings → Environment Variables</code>.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex gap-2">
            <Input
              type="email"
              value={emailTo}
              onChange={(e) => setEmailTo(e.target.value)}
              placeholder="Adresse de test (laissez vide pour contact@aidarasa.com)"
              className="flex-1"
            />
            <Button
              onClick={testEmail}
              disabled={emailLoading}
              size="sm"
              className="shrink-0"
            >
              {emailLoading ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Mail className="mr-1 h-4 w-4" />}
              Envoyer un test
            </Button>
          </div>
          {emailStatus && (
            <div className={`flex items-start gap-2 rounded-lg px-3 py-2 text-sm ${emailStatus.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}>
              {emailStatus.ok
                ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />
                : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />}
              <span>{emailStatus.message}</span>
            </div>
          )}
        </CardContent>
      </Card>
    </PageTransition>
  );
}
