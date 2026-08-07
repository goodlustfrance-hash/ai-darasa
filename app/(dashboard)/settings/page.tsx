"use client";

import * as React from "react";
import { Check, Eye, EyeOff, KeyRound, Loader2, ShieldCheck, User } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRole } from "@/lib/role";

const ROLE_LABEL: Record<string, string> = {
  SUPER_ADMIN: "Super Admin",
  PRO_ADMIN: "Admin PRO",
  STUDENT: "Étudiant",
};

export default function SettingsPage() {
  const role = useRole();

  // Change password
  const [current, setCurrent] = React.useState("");
  const [newPwd, setNewPwd] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [showCurrent, setShowCurrent] = React.useState(false);
  const [showNew, setShowNew] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [success, setSuccess] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(false);

    if (newPwd !== confirm) {
      setError("Les mots de passe ne correspondent pas.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current_password: current, new_password: newPwd }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Erreur lors du changement.");
      setSuccess(true);
      setCurrent("");
      setNewPwd("");
      setConfirm("");
      setTimeout(() => setSuccess(false), 4000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur inattendue.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Paramètres</h1>
        <p className="text-sm text-muted-foreground">Gérez votre compte et votre sécurité.</p>
      </div>

      {/* Profil */}
      <Card className="glass border-0">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-5 w-5 text-primary" /> Mon profil
          </CardTitle>
          <CardDescription>Informations sur votre compte.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center gap-3 rounded-lg border p-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/15 text-sm font-bold text-primary">
              {role?.charAt(0) ?? "?"}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium">Rôle</p>
              <p className="text-xs text-muted-foreground">
                {ROLE_LABEL[role ?? ""] ?? role ?? "—"}
              </p>
            </div>
            <Badge variant="secondary">{ROLE_LABEL[role ?? ""] ?? role}</Badge>
          </div>
        </CardContent>
      </Card>

      {/* Changement de mot de passe */}
      <Card className="glass border-0">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-primary" /> Changer de mot de passe
          </CardTitle>
          <CardDescription>
            Votre mot de passe doit contenir au moins 10 caractères, une majuscule, une minuscule
            et un chiffre.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleChangePassword} className="space-y-4">
            <p className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs text-muted-foreground">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
              Votre mot de passe est stocké sous forme de hash bcrypt — nous ne le connaissons
              jamais en clair.
            </p>

            <div className="space-y-1.5">
              <Label htmlFor="current">Mot de passe actuel</Label>
              <div className="flex gap-2">
                <Input
                  id="current"
                  type={showCurrent ? "text" : "password"}
                  value={current}
                  onChange={(e) => setCurrent(e.target.value)}
                  autoComplete="current-password"
                  required
                  className="flex-1"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => setShowCurrent((v) => !v)}
                  aria-label={showCurrent ? "Masquer" : "Afficher"}
                >
                  {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new">Nouveau mot de passe</Label>
              <div className="flex gap-2">
                <Input
                  id="new"
                  type={showNew ? "text" : "password"}
                  value={newPwd}
                  onChange={(e) => setNewPwd(e.target.value)}
                  autoComplete="new-password"
                  required
                  className="flex-1"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => setShowNew((v) => !v)}
                  aria-label={showNew ? "Masquer" : "Afficher"}
                >
                  {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="confirm">Confirmer le nouveau mot de passe</Label>
              <Input
                id="confirm"
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                autoComplete="new-password"
                required
              />
            </div>

            {error && <p className="text-sm text-destructive">{error}</p>}
            {success && (
              <p className="flex items-center gap-1.5 text-sm text-emerald-500">
                <Check className="h-4 w-4" /> Mot de passe modifié avec succès.
              </p>
            )}

            <Button
              type="submit"
              variant="gradient"
              disabled={saving || !current || !newPwd || !confirm}
              className="w-full sm:w-auto"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
              {saving ? "Enregistrement…" : "Changer le mot de passe"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
