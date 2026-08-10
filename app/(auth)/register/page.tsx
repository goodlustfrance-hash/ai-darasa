"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2, GraduationCap, ShieldCheck, UserPlus } from "lucide-react";
import { PageTransition } from "@/components/animations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type AccountType = "PRO_ADMIN" | "STUDENT";

interface PublicOrg {
  name: string;
  slug: string;
}

const CHAMP =
  "flex h-10 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background";

export default function RegisterPage() {
  const [accountType, setAccountType] = React.useState<AccountType>("STUDENT");
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [orgSlug, setOrgSlug] = React.useState("");
  const [orgName, setOrgName] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  // Organisation et formation transmises par le catalogue
  // (/register?org=slug&course=id), plus la liste publique des organisations.
  const [orgs, setOrgs] = React.useState<PublicOrg[]>([]);
  const [courseId, setCourseId] = React.useState("");
  const [courseTitle, setCourseTitle] = React.useState("");
  const [saisieLibre, setSaisieLibre] = React.useState(false);

  React.useEffect(() => {
    // `useSearchParams` imposerait une frontière Suspense au build : on lit
    // directement l'URL, ce composant étant de toute façon côté client.
    const params = new URLSearchParams(window.location.search);
    const org = (params.get("org") ?? "").trim().toLowerCase();
    const cours = (params.get("course") ?? "").trim();
    if (org) setOrgSlug(org);
    if (cours) setCourseId(cours);

    fetch("/api/public/organizations")
      .then((r) => r.json())
      .then((d: { organizations?: PublicOrg[] }) => {
        const liste = d.organizations ?? [];
        setOrgs(liste);
        // Code transmis mais absent de la liste : on garde la saisie libre
        // plutôt qu'un menu déroulant qui semblerait vide.
        if (org && !liste.some((o) => o.slug === org)) setSaisieLibre(true);
      })
      .catch(() => {});

    if (cours) {
      fetch("/api/public/courses")
        .then((r) => r.json())
        .then((d: { orgs?: { courses?: { id: string; title: string }[] }[] }) => {
          for (const o of d.orgs ?? []) {
            const trouve = (o.courses ?? []).find((c) => c.id === cours);
            if (trouve) {
              setCourseTitle(trouve.title);
              return;
            }
          }
        })
        .catch(() => {});
    }
  }, []);

  const orgChoisie = orgs.find((o) => o.slug === orgSlug);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          password,
          account_type: accountType,
          org_slug: orgSlug,
          organization_name: orgName,
          course_id: accountType === "STUDENT" ? courseId : "",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Inscription impossible.");
      setSuccess(data.message);
      setName("");
      setEmail("");
      setPassword("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur inattendue.");
    } finally {
      setLoading(false);
    }
  }

  if (success) {
    return (
      <PageTransition className="w-full max-w-md">
        <div className="glass-strong space-y-4 rounded-2xl p-8 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500">
            <CheckCircle2 className="h-7 w-7" />
          </span>
          <h1 className="text-xl font-bold">Demande enregistrée</h1>
          <p className="text-sm text-muted-foreground">{success}</p>
          <Button variant="outline" className="w-full" asChild>
            <Link href="/login">Retour à la connexion</Link>
          </Button>
        </div>
      </PageTransition>
    );
  }

  return (
    <PageTransition className="w-full max-w-md">
      <div className="glass-strong rounded-2xl p-8">
        <h1 className="text-2xl font-bold tracking-tight">Créer un compte</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Chaque demande est validée avant le premier accès
        </p>

        {/* Type de compte */}
        <div className="mt-6 grid grid-cols-2 gap-2">
          {(
            [
              { key: "STUDENT", label: "Étudiant", icon: GraduationCap, hint: "Rejoindre une formation" },
              { key: "PRO_ADMIN", label: "Organisation", icon: ShieldCheck, hint: "Créer mes formations" },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setAccountType(t.key)}
              className={cn(
                "rounded-lg border p-3 text-left transition-colors",
                accountType === t.key
                  ? "border-primary bg-primary/10"
                  : "hover:bg-secondary"
              )}
            >
              <t.icon
                className={cn(
                  "mb-1 h-5 w-5",
                  accountType === t.key ? "text-primary" : "text-muted-foreground"
                )}
              />
              <span className="block text-sm font-medium">{t.label}</span>
              <span className="block text-[11px] text-muted-foreground">{t.hint}</span>
            </button>
          ))}
        </div>

        <form onSubmit={onSubmit} className="mt-5 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">Nom complet</Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Awa Diallo"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="vous@entreprise.fr"
              required
            />
          </div>

          {accountType === "STUDENT" ? (
            <div className="space-y-2">
              <Label htmlFor="org">Votre organisme de formation</Label>

              {/* Le code était réclamé à des personnes qui ne l'avaient pas
                  encore : on propose la liste des organismes actifs, et le
                  code se remplit tout seul. La saisie libre reste possible
                  pour un code transmis directement par un formateur. */}
              {orgs.length > 0 && !saisieLibre ? (
                <>
                  <select
                    id="org"
                    value={orgSlug}
                    onChange={(e) => setOrgSlug(e.target.value)}
                    className={CHAMP}
                    required
                  >
                    <option value="">Choisissez votre organisme…</option>
                    {orgs.map((o) => (
                      <option key={o.slug} value={o.slug}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-muted-foreground">
                    {orgSlug ? (
                      <>
                        Code d&apos;inscription :{" "}
                        <code className="rounded bg-secondary px-1 py-0.5 font-mono">{orgSlug}</code>
                        {" — "}il vous sera rappelé par email.
                      </>
                    ) : (
                      <>
                        Votre compte sera validé par le formateur de cet organisme.{" "}
                        <button
                          type="button"
                          onClick={() => setSaisieLibre(true)}
                          className="font-medium text-primary hover:underline"
                        >
                          J&apos;ai un code
                        </button>
                      </>
                    )}
                  </p>
                </>
              ) : (
                <>
                  <Input
                    id="org"
                    value={orgSlug}
                    onChange={(e) => setOrgSlug(e.target.value.trim().toLowerCase())}
                    placeholder="acme-formation"
                    required
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Code fourni par votre formateur.
                    {orgs.length > 0 && (
                      <>
                        {" "}
                        <button
                          type="button"
                          onClick={() => setSaisieLibre(false)}
                          className="font-medium text-primary hover:underline"
                        >
                          Choisir dans la liste
                        </button>
                      </>
                    )}
                  </p>
                </>
              )}

              {courseTitle && (
                <p className="rounded-lg border border-primary/30 bg-primary/5 p-2.5 text-[11px] leading-relaxed">
                  Formation demandée : <span className="font-semibold">{courseTitle}</span>
                  {orgChoisie && <> — {orgChoisie.name}</>}
                  <br />
                  Votre demande d&apos;accès partira automatiquement avec votre inscription.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="orgname">Nom de votre organisation</Label>
              <Input
                id="orgname"
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="Acme Formation"
                required
              />
              <p className="text-[11px] text-muted-foreground">
                Votre compte et votre organisation seront validés par le Super Admin.
              </p>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="password">Mot de passe</Label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="10 caractères minimum"
              required
            />
            <p className="text-[11px] text-muted-foreground">
              Au moins 10 caractères, une majuscule, une minuscule et un chiffre.
            </p>
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}

          <Button type="submit" variant="gradient" className="w-full" disabled={loading}>
            <UserPlus className="h-4 w-4" />
            {loading ? "Envoi…" : "Envoyer ma demande"}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          Déjà un compte ?{" "}
          <Link href="/login" className="font-medium text-primary hover:underline">
            Se connecter
          </Link>
        </p>
      </div>
    </PageTransition>
  );
}
