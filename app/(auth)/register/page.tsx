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
              <Label htmlFor="org">Code de votre organisation</Label>
              <Input
                id="org"
                value={orgSlug}
                onChange={(e) => setOrgSlug(e.target.value)}
                placeholder="acme-formation"
                required
              />
              <p className="text-[11px] text-muted-foreground">
                Fourni par votre formateur. Votre compte sera validé par lui.
              </p>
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
