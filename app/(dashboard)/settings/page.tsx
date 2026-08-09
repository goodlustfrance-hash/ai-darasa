"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldCheck,
  Trash2,
  User,
  Save,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRole } from "@/lib/role";

const ROLE_LABEL: Record<string, string> = {
  SUPER_ADMIN: "Super Admin",
  PRO_ADMIN:   "Admin PRO",
  STUDENT:     "Étudiant",
};

export default function SettingsPage() {
  const role   = useRole();
  const router = useRouter();

  // ── Profil ────────────────────────────────────────────────────────────────
  const [profileName,  setProfileName]  = React.useState("");
  const [profileEmail, setProfileEmail] = React.useState("");
  const [profileSaving,  setProfileSaving]  = React.useState(false);
  const [profileSuccess, setProfileSuccess] = React.useState(false);
  const [profileError,   setProfileError]   = React.useState<string | null>(null);

  React.useEffect(() => {
    fetch("/api/auth/me").then(r => r.json()).then(d => {
      if (d.user) {
        setProfileName(d.user.name ?? "");
        setProfileEmail(d.user.email ?? "");
      }
    }).catch(() => {});
  }, []);

  async function handleUpdateProfile(e: React.FormEvent) {
    e.preventDefault();
    setProfileError(null);
    setProfileSuccess(false);
    setProfileSaving(true);
    try {
      const res = await fetch("/api/auth/update-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: profileName, email: profileEmail }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Erreur lors de la mise à jour.");
      setProfileSuccess(true);
      setTimeout(() => setProfileSuccess(false), 4000);
    } catch (e) {
      setProfileError(e instanceof Error ? e.message : "Erreur inattendue.");
    } finally {
      setProfileSaving(false);
    }
  }

  // ── Changement de mot de passe ────────────────────────────────────────────
  const [current,     setCurrent]     = React.useState("");
  const [newPwd,      setNewPwd]      = React.useState("");
  const [confirm,     setConfirm]     = React.useState("");
  const [showCurrent, setShowCurrent] = React.useState(false);
  const [showNew,     setShowNew]     = React.useState(false);
  const [pwdSaving,   setPwdSaving]   = React.useState(false);
  const [pwdSuccess,  setPwdSuccess]  = React.useState(false);
  const [pwdError,    setPwdError]    = React.useState<string | null>(null);

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwdError(null);
    setPwdSuccess(false);
    if (newPwd !== confirm) { setPwdError("Les mots de passe ne correspondent pas."); return; }
    setPwdSaving(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current_password: current, new_password: newPwd }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Erreur lors du changement.");
      setPwdSuccess(true);
      setCurrent(""); setNewPwd(""); setConfirm("");
      setTimeout(() => setPwdSuccess(false), 4000);
    } catch (e) {
      setPwdError(e instanceof Error ? e.message : "Erreur inattendue.");
    } finally {
      setPwdSaving(false);
    }
  }

  // ── Suppression de compte ─────────────────────────────────────────────────
  const [deleteConfirmOpen, setDeleteConfirmOpen] = React.useState(false);
  const [deletePassword,    setDeletePassword]    = React.useState("");
  const [deleteTyped,       setDeleteTyped]       = React.useState("");
  const [deleteLoading,     setDeleteLoading]     = React.useState(false);
  const [deleteError,       setDeleteError]       = React.useState<string | null>(null);
  const DELETE_PHRASE = "SUPPRIMER MON COMPTE";

  async function handleDeleteAccount() {
    if (deleteTyped !== DELETE_PHRASE) {
      setDeleteError(`Tapez exactement : ${DELETE_PHRASE}`);
      return;
    }
    setDeleteError(null);
    setDeleteLoading(true);
    try {
      const res = await fetch("/api/auth/delete-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: deletePassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Erreur lors de la suppression.");
      router.push("/login?deleted=1");
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : "Erreur inattendue.");
    } finally {
      setDeleteLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Paramètres</h1>
        <p className="text-sm text-muted-foreground">Gérez votre compte et votre sécurité.</p>
      </div>

      {/* ── Profil ─────────────────────────────────────────────────────────── */}
      <Card className="glass border-0">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-5 w-5 text-primary" /> Mon profil
          </CardTitle>
          <CardDescription>Modifiez votre nom et votre adresse email.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-3 rounded-lg border p-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-bold text-primary">
              {(profileName || role)?.charAt(0)?.toUpperCase() ?? "?"}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{profileName || "—"}</p>
              <p className="truncate text-xs text-muted-foreground">{profileEmail || "—"}</p>
            </div>
            <Badge variant="secondary">{ROLE_LABEL[role ?? ""] ?? role}</Badge>
          </div>

          <form onSubmit={handleUpdateProfile} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="pname">Nom complet</Label>
              <Input
                id="pname"
                value={profileName}
                onChange={e => setProfileName(e.target.value)}
                placeholder="Votre nom"
                maxLength={120}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pemail">Adresse email</Label>
              <Input
                id="pemail"
                type="email"
                value={profileEmail}
                onChange={e => setProfileEmail(e.target.value)}
                placeholder="votre@email.com"
                required
              />
            </div>
            {profileError   && <p className="text-sm text-destructive">{profileError}</p>}
            {profileSuccess && (
              <p className="flex items-center gap-1.5 text-sm text-emerald-500">
                <Check className="h-4 w-4" /> Profil mis à jour avec succès.
              </p>
            )}
            <Button type="submit" variant="gradient" disabled={profileSaving} className="gap-2">
              {profileSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {profileSaving ? "Enregistrement…" : "Enregistrer les modifications"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* ── Changement de mot de passe ─────────────────────────────────────── */}
      <Card className="glass border-0">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-primary" /> Changer de mot de passe
          </CardTitle>
          <CardDescription>
            Votre mot de passe doit contenir au moins 10 caractères, une majuscule, une minuscule et un chiffre.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleChangePassword} className="space-y-4">
            <p className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs text-muted-foreground">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
              Votre mot de passe est stocké sous forme de hash bcrypt — nous ne le connaissons jamais en clair.
            </p>
            <div className="space-y-1.5">
              <Label htmlFor="current">Mot de passe actuel</Label>
              <div className="flex gap-2">
                <Input id="current" type={showCurrent ? "text" : "password"} value={current}
                  onChange={e => setCurrent(e.target.value)} autoComplete="current-password" required className="flex-1" />
                <Button type="button" variant="outline" size="icon" onClick={() => setShowCurrent(v => !v)}>
                  {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new">Nouveau mot de passe</Label>
              <div className="flex gap-2">
                <Input id="new" type={showNew ? "text" : "password"} value={newPwd}
                  onChange={e => setNewPwd(e.target.value)} autoComplete="new-password" required className="flex-1" />
                <Button type="button" variant="outline" size="icon" onClick={() => setShowNew(v => !v)}>
                  {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirm">Confirmer le nouveau mot de passe</Label>
              <Input id="confirm" type="password" value={confirm}
                onChange={e => setConfirm(e.target.value)} autoComplete="new-password" required />
            </div>
            {pwdError   && <p className="text-sm text-destructive">{pwdError}</p>}
            {pwdSuccess && (
              <p className="flex items-center gap-1.5 text-sm text-emerald-500">
                <Check className="h-4 w-4" /> Mot de passe modifié avec succès.
              </p>
            )}
            <Button type="submit" variant="gradient" disabled={pwdSaving || !current || !newPwd || !confirm} className="gap-2">
              {pwdSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
              {pwdSaving ? "Enregistrement…" : "Changer le mot de passe"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* ── Zone Danger ────────────────────────────────────────────────────── */}
      {role !== "SUPER_ADMIN" && (
        <Card className="border border-red-200 bg-red-50/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-red-700">
              <AlertTriangle className="h-5 w-5" /> Zone danger
            </CardTitle>
            <CardDescription className="text-red-600/80">
              La suppression de votre compte est irréversible. Toutes vos données seront anonymisées.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!deleteConfirmOpen ? (
              <Button
                variant="outline"
                className="border-red-300 text-red-700 hover:bg-red-100 hover:border-red-400 gap-2"
                onClick={() => setDeleteConfirmOpen(true)}
              >
                <Trash2 className="h-4 w-4" /> Supprimer mon compte
              </Button>
            ) : (
              <div className="space-y-4 rounded-xl border border-red-200 bg-white p-4">
                <p className="text-sm font-semibold text-red-800">
                  Confirmez la suppression de votre compte
                </p>
                <p className="text-xs text-gray-600">
                  Cette action est <strong>irréversible</strong>. Vous serez déconnecté et vos données anonymisées.
                </p>

                <div className="space-y-1.5">
                  <Label className="text-xs text-gray-600">Votre mot de passe actuel</Label>
                  <Input
                    type="password"
                    value={deletePassword}
                    onChange={e => setDeletePassword(e.target.value)}
                    placeholder="••••••••••"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs text-gray-600">
                    Tapez exactement <code className="rounded bg-red-100 px-1 font-bold text-red-700">{DELETE_PHRASE}</code> pour confirmer
                  </Label>
                  <Input
                    value={deleteTyped}
                    onChange={e => { setDeleteTyped(e.target.value); setDeleteError(null); }}
                    placeholder={DELETE_PHRASE}
                    className="font-mono"
                  />
                </div>

                {deleteError && <p className="text-sm text-red-600">{deleteError}</p>}

                <div className="flex gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => { setDeleteConfirmOpen(false); setDeletePassword(""); setDeleteTyped(""); setDeleteError(null); }}
                  >
                    Annuler
                  </Button>
                  <Button
                    size="sm"
                    className="bg-red-600 text-white hover:bg-red-700 gap-2"
                    disabled={deleteLoading || deleteTyped !== DELETE_PHRASE || !deletePassword}
                    onClick={handleDeleteAccount}
                  >
                    {deleteLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                    {deleteLoading ? "Suppression…" : "Supprimer définitivement"}
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
