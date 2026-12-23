"use client";

import * as React from "react";
import Link from "next/link";
import { Clock, GraduationCap, LogIn, Palette, ShieldCheck } from "lucide-react";
import { PageTransition } from "@/components/animations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { clearLocalSession, setActiveOrg, setRole } from "@/lib/role";

const DEMO_ROLES = [
  { role: "SUPER_ADMIN", label: "Super Admin", icon: ShieldCheck, href: "/admin-super", desc: "Propriétaire du site" },
  { role: "PRO_ADMIN", label: "Admin PRO", icon: Palette, href: "/admin-pro", desc: "Client marque blanche" },
  { role: "STUDENT", label: "Étudiant", icon: GraduationCap, href: "/student", desc: "Apprenant" },
] as const;

/** Chemin interne demandé par `?next=`, ou `null` si rien d'exploitable. */
function destinationDemandee(): string | null {
  try {
    const brut = new URLSearchParams(window.location.search).get("next") ?? "";
    // Un seul slash au départ : « //evil.com » serait vu comme une URL absolue.
    return /^\/[^/]/.test(brut) ? brut : null;
  } catch {
    return null;
  }
}

export default function LoginPage() {
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  const [unverified, setUnverified] = React.useState("");
  const [resending, setResending] = React.useState(false);
  const [notice, setNotice] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [dbReady, setDbReady] = React.useState<boolean | null>(null);

  React.useEffect(() => {
    fetch("/api/admin/status", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setDbReady(Boolean(d?.database?.configured)))
      .catch(() => setDbReady(false));
  }, []);

  async function resendVerification() {
    if (!unverified || resending) return;
    setResending(true);
    setNotice("");
    try {
      const response = await fetch("/api/auth/verify-email", {
        method:"PUT", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({email:unverified}),
      });
      const result = await response.json();
      if (response.ok) {
        setUnverified("");
        setError(null);
      }
      setNotice(result.message || result.error || "Connexion interrompue. Réessayez.");
    } catch {
      setNotice("Connexion interrompue. Réessayez.");
    } finally { setResending(false); }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (resending || loading) return;
    setUnverified("");
    setNotice("");
    setError(null);
    setPending(false);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.unverified) setUnverified(email);
        setPending(Boolean(data.pending));
        throw new Error(data.error ?? "Connexion impossible.");
      }
      // Aligne l'affichage local (menu, organisation active) sur le compte réel,
      // après avoir effacé tout ce qui restait du compte précédent.
      clearLocalSession();
      setRole(data.user.role);
      if (data.user.orgId) setActiveOrg(data.user.orgId);
      // `next` vient des emails (« Me connecter à mon espace »). Seuls les
      // chemins internes sont acceptés : une URL absolue permettrait de
      // renvoyer quelqu'un vers un site tiers depuis un lien de confiance.
      // La destination du serveur reste prioritaire si elle diffère du rôle.
      const suite = destinationDemandee();
      // Navigation complète et non `router.push` : les caches de module
      // (session, mode base de données, marque blanche) vivent en mémoire et
      // survivraient à une navigation interne, réaffichant l'ancien compte.
      window.location.assign(suite ?? data.redirect);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur inattendue.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <PageTransition className="w-full max-w-md">
      <div className="glass-strong rounded-2xl p-8">
        <h1 className="text-2xl font-bold tracking-tight">Bon retour 👋</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Connectez-vous à votre espace AI Darasa
        </p>

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              placeholder="vous@entreprise.fr"
              value={email}
              disabled={resending || loading}
              onChange={(e) => {
                setEmail(e.target.value);
                setUnverified("");
                setNotice("");
                setError(null);
              }}
              required
            />
          </div>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="password">Mot de passe</Label>
              <Link href="/forgot-password" className="text-sm font-medium underline underline-offset-4">
                Mot de passe oublié ?
              </Link>
            </div>
            <PasswordInput
              id="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          {error && (
            <div
              className={
                pending
                  ? "flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm"
                  : "text-sm text-destructive"
              }
            >
              {pending && <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />}
              <span>{error}</span>
            </div>
          )}

          {unverified && <Button type="button" variant="outline" className="w-full"
            onClick={resendVerification} disabled={resending}>
            {resending ? "Envoi en cours…" : "Demander un nouveau lien"}
          </Button>}
          {notice && <p role="status" className="text-sm">{notice}</p>}
          <Button type="submit" variant="gradient" className="w-full" disabled={loading || resending}>
            <LogIn className="h-4 w-4" />
            {loading ? "Connexion…" : "Se connecter"}
          </Button>
        </form>

        {dbReady === false && (
          <>
            <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              Mode démonstration
              <span className="h-px flex-1 bg-border" />
            </div>
            <p className="mb-3 text-center text-xs text-muted-foreground">
              Aucune base de données configurée : explorez les trois espaces sans compte.
            </p>
            <div className="grid gap-2">
              {DEMO_ROLES.map((r) => (
                <Link
                  key={r.role}
                  href={r.href}
                  onClick={() => {
                    setRole(r.role);
                    setActiveOrg(r.role === "SUPER_ADMIN" ? "org-darasa" : "org-acme");
                  }}
                  className="group flex items-center gap-3 rounded-lg border p-3 transition-all hover:border-primary/40 hover:bg-primary/5"
                >
                  <r.icon className="h-5 w-5 text-primary" />
                  <span className="flex-1">
                    <span className="block text-sm font-medium">{r.label}</span>
                    <span className="block text-xs text-muted-foreground">{r.desc}</span>
                  </span>
                  <span className="text-xs text-primary opacity-0 transition-opacity group-hover:opacity-100">
                    Entrer →
                  </span>
                </Link>
              ))}
            </div>
          </>
        )}

        <p className="mt-6 text-center text-sm text-muted-foreground">
          Pas de compte ?{" "}
          <Link href="/register" className="font-medium text-primary hover:underline">
            Créer un compte
          </Link>
        </p>
      </div>
    </PageTransition>
  );
}
