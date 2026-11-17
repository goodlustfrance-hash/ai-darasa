"use client";

import * as React from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Award, Check, CheckCircle2, ChevronDown, ChevronRight, Loader2, LogIn, Search, Trash2, UserPlus, X, XCircle } from "lucide-react";
import { useBranding } from "@/components/branding-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { averageProgress, deletePerson, isActive, newPerson, savePerson } from "@/lib/people-store";
import type { Person } from "@/lib/people-store";
import { generateCertificatePdf } from "@/lib/certificate";
import { libelleNiveau } from "@/lib/types";
import type { Course, Organization, UserRole } from "@/lib/types";
import { cn, formatDate } from "@/lib/utils";

// ============================================================
// Table des comptes avec progression détaillée par cours.
// Utilisée par le Super Admin (tous) et l'Admin PRO (son org).
// ============================================================

const ROLE_LABEL: Record<UserRole, string> = {
  SUPER_ADMIN: "Super Admin",
  PRO_ADMIN: "Admin PRO",
  STUDENT: "Étudiant",
};

/**
 * Activité réelle du compte.
 *
 * On se fonde sur la dernière connexion et sur la dernière activité dans un
 * cours. Sans connexion enregistrée, on le dit plutôt que de laisser croire
 * à une présence : l'ancien badge se calait sur la date de création du
 * compte et affichait « Actif » pour quelqu'un qui n'était jamais venu.
 */
function derniereVisite(p: Person): { actif: boolean; label: string } {
  const dates: number[] = [];
  if (p.last_login_at) dates.push(new Date(p.last_login_at).getTime());
  for (const e of p.enrollments) {
    if (e.last_active) dates.push(new Date(e.last_active).getTime());
  }
  const valides = dates.filter((d) => Number.isFinite(d));

  if (!p.last_login_at && valides.length === 0) {
    return { actif: false, label: "Jamais connecté" };
  }
  if (valides.length === 0) return { actif: false, label: "Inactif" };

  const jours = Math.floor((Date.now() - Math.max(...valides)) / 86400_000);
  if (jours <= 0) return { actif: true, label: "Vu aujourd'hui" };
  if (jours === 1) return { actif: true, label: "Vu hier" };
  if (jours <= 7) return { actif: true, label: `Vu il y a ${jours} j` };
  if (jours <= 30) return { actif: false, label: `Vu il y a ${jours} j` };
  return { actif: false, label: `Inactif depuis ${Math.floor(jours / 30)} mois` };
}

export function PeopleTable({
  people,
  courses,
  orgs,
  showOrg = false,
  defaultOrgId = null,
  allowRoleChange = false,
  dbMode = false,
  allowImpersonate = false,
  onRefresh,
}: {
  people: Person[];
  courses: Course[];
  orgs: Organization[];
  showOrg?: boolean;
  defaultOrgId?: string | null;
  allowRoleChange?: boolean;
  /** Base configurée : création et suppression passent par l'API */
  dbMode?: boolean;
  /** Le Super Admin peut ouvrir le compte pour voir ce que la personne voit */
  allowImpersonate?: boolean;
  onRefresh: () => void;
}) {
  const { branding } = useBranding();
  const [query, setQuery] = React.useState("");
  const [expanded, setExpanded] = React.useState<string | null>(null);
  /** Diplôme en cours de fabrication — « compte:formation ». */
  const [diplome, setDiplome] = React.useState<string | null>(null);

  /**
   * Le diplôme d'un apprenant qui a terminé, à son nom.
   *
   * L'apprenant télécharge le sien depuis son espace ; le formateur, lui,
   * n'avait aucun moyen de le remettre en main propre ou de le joindre à un
   * courriel — il lui fallait demander le fichier à celui qu'il diplômait.
   * La date est celle de la dernière activité dans la formation : pour une
   * formation terminée, c'est le jour où elle l'a été.
   */
  async function telechargerDiplome(p: Person, course: Course, termineLe: string | null) {
    const cle = `${p.id}:${course.id}`;
    if (diplome) return;
    setDiplome(cle);
    try {
      await generateCertificatePdf({
        studentName: p.name || p.email,
        courseTitle: course.title,
        orgName: branding.name,
        primaryColor: branding.primaryColor,
        logoUrl: branding.logoUrl,
        level: libelleNiveau(course.level),
        date: termineLe ? new Date(termineLe) : new Date(),
      });
    } catch {
      setErreur("Le diplôme n'a pas pu être fabriqué. Réessayez.");
    } finally {
      setDiplome(null);
    }
  }
  const [editing, setEditing] = React.useState<Person | null>(null);
  const [isNew, setIsNew] = React.useState(false);
  // Enregistrement en base : sans lui, « Créer » et « Supprimer » n'agissaient
  // que sur le navigateur — le compte réapparaissait au rafraîchissement.
  const [busy, setBusy] = React.useState(false);
  const [erreur, setErreur] = React.useState<string | null>(null);
  // Mot de passe d'un compte fraîchement créé : lisible une seule fois.
  const [motDePasse, setMotDePasse] = React.useState<{ email: string; valeur: string } | null>(null);
  // enrollmentId → "idle"|"loading"|"approved"|"rejected"
  const [enrollAction, setEnrollAction] = React.useState<Record<string, "idle" | "loading" | "approved" | "rejected">>({});
  // userId → "idle"|"loading"|"activated"
  const [activateAction, setActivateAction] = React.useState<Record<string, "idle" | "loading" | "activated">>({});
  // Compte en cours d'ouverture par le Super Admin
  const [ouverture, setOuverture] = React.useState<string | null>(null);

  /**
   * Ouvre le compte d'un formateur ou d'un étudiant.
   *
   * Répondre à « pourquoi ne voit-il pas sa formation ? » demandait jusqu'ici
   * de croire l'intéressé sur parole : rien ne permettait de regarder son
   * écran. La session du Super Admin est mise de côté, pas fermée.
   */
  async function ouvrirCompte(p: Person) {
    if (
      !confirm(
        `Ouvrir le compte de ${p.name || p.email} ?\n\nVous verrez exactement ses écrans. Un bandeau vous permettra de revenir au vôtre.`
      )
    ) {
      return;
    }
    setOuverture(p.id);
    setErreur(null);
    try {
      const res = await fetch("/api/admin/super/impersonate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: p.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Ouverture impossible.");
      // Rechargement complet : les écrans mémorisent le rôle côté navigateur.
      window.location.href = data.redirect ?? "/";
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Erreur inattendue.");
      setOuverture(null);
    }
  }

  async function approveEnrollment(enrollmentId: string, action: "APPROVED" | "REVOKED") {
    setEnrollAction((prev) => ({ ...prev, [enrollmentId]: "loading" }));
    try {
      const res = await fetch(`/api/enrollments/${enrollmentId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: action }),
      });
      if (res.ok) {
        setEnrollAction((prev) => ({ ...prev, [enrollmentId]: action === "APPROVED" ? "approved" : "rejected" }));
        onRefresh();
      } else {
        setEnrollAction((prev) => ({ ...prev, [enrollmentId]: "idle" }));
      }
    } catch {
      setEnrollAction((prev) => ({ ...prev, [enrollmentId]: "idle" }));
    }
  }

  async function activateUser(userId: string) {
    setActivateAction((prev) => ({ ...prev, [userId]: "loading" }));
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "ACTIVE" }),
      });
      if (res.ok) {
        setActivateAction((prev) => ({ ...prev, [userId]: "activated" }));
        onRefresh();
      } else {
        setActivateAction((prev) => ({ ...prev, [userId]: "idle" }));
      }
    } catch {
      setActivateAction((prev) => ({ ...prev, [userId]: "idle" }));
    }
  }

  const filtered = people.filter((p) => {
    const q = query.toLowerCase();
    return (
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.email.toLowerCase().includes(q) ||
      ROLE_LABEL[p.role].toLowerCase().includes(q)
    );
  });

  async function commit() {
    if (!editing || !editing.name.trim() || !editing.email.trim()) return;
    const compte = { ...editing, name: editing.name.trim(), email: editing.email.trim() };

    // Hors base — mode démonstration — on retombe sur le magasin local.
    if (!dbMode) {
      savePerson(compte);
      setEditing(null);
      onRefresh();
      return;
    }

    setBusy(true);
    setErreur(null);
    setMotDePasse(null);
    try {
      const res = await fetch(
        isNew ? "/api/admin/super/users" : `/api/admin/users/${compte.id}`,
        {
          method: isNew ? "POST" : "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: compte.name,
            email: compte.email,
            role: compte.role,
            org_id: compte.org_id ?? "",
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Enregistrement impossible.");
      // Le mot de passe généré n'est lisible qu'ici : la base n'en garde
      // qu'une empreinte, et il ne pourra plus être retrouvé.
      if (isNew && data.password) {
        setMotDePasse({ email: compte.email, valeur: data.password });
      }
      setEditing(null);
      onRefresh();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Erreur inattendue.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(p: Person) {
    if (!confirm(`Supprimer définitivement le compte de ${p.name} ?\nSes inscriptions et certificats partiront avec lui.`)) return;

    if (!dbMode) {
      deletePerson(p.id);
      onRefresh();
      return;
    }

    setBusy(true);
    setErreur(null);
    try {
      const res = await fetch(`/api/admin/users/${p.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Suppression impossible.");
      onRefresh();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Erreur inattendue.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-0 flex-1 basis-48">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un nom, un email…"
            className="pl-9"
          />
        </div>
        <Button
          variant="gradient"
          className="shrink-0"
          onClick={() => {
            setEditing(newPerson(defaultOrgId));
            setIsNew(true);
          }}
        >
          <UserPlus className="h-4 w-4" /> Nouveau compte
        </Button>
      </div>

      <AnimatePresence>
        {editing && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
          >
            <Card className="glass border-primary/30">
              <CardContent className="space-y-4 p-5">
                <p className="font-semibold">
                  {isNew ? "Nouveau compte" : `Modifier « ${editing.name} »`}
                </p>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="space-y-1.5">
                    <Label>Nom complet *</Label>
                    <Input
                      autoFocus
                      value={editing.name}
                      onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                      placeholder="Camille Dubois"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Email *</Label>
                    <Input
                      type="email"
                      value={editing.email}
                      onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                      placeholder="camille@entreprise.fr"
                    />
                  </div>
                  {allowRoleChange && (
                    <div className="space-y-1.5">
                      <Label>Rôle</Label>
                      <select
                        value={editing.role}
                        onChange={(e) =>
                          setEditing({ ...editing, role: e.target.value as UserRole })
                        }
                        className="h-10 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                      >
                        <option value="STUDENT">Étudiant</option>
                        <option value="PRO_ADMIN">Admin PRO</option>
                        <option value="SUPER_ADMIN">Super Admin</option>
                      </select>
                    </div>
                  )}
                  {showOrg && (
                    <div className="space-y-1.5">
                      <Label>Organisation</Label>
                      <select
                        value={editing.org_id ?? ""}
                        onChange={(e) =>
                          setEditing({ ...editing, org_id: e.target.value || null })
                        }
                        className="h-10 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                      >
                        <option value="">Aucune (plateforme)</option>
                        {orgs.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="gradient"
                    onClick={commit}
                    disabled={busy || !editing.name.trim() || !editing.email.trim()}
                  >
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                    {isNew ? "Créer" : "Enregistrer"}
                  </Button>
                  <Button variant="outline" onClick={() => setEditing(null)} disabled={busy}>
                    <X className="h-4 w-4" /> Annuler
                  </Button>
                  {isNew && dbMode && (
                    <span className="text-xs text-muted-foreground">
                      Le compte est créé actif, avec un mot de passe engendré pour vous.
                    </span>
                  )}
                </div>

                {erreur && (
                  <p className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                    {erreur}
                  </p>
                )}
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Le mot de passe engendré ne se relit jamais : la base n'en garde
          qu'une empreinte. Il reste affiché jusqu'à ce qu'on le referme. */}
      {motDePasse && (
        <Card className="border-emerald-400/40 bg-emerald-500/5">
          <CardContent className="flex flex-wrap items-center gap-3 p-4 text-sm">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
            <span className="min-w-0">
              Compte créé pour <strong>{motDePasse.email}</strong>. Mot de passe :{" "}
              <code className="rounded bg-background px-1.5 py-0.5 font-mono">{motDePasse.valeur}</code>
              <span className="block text-xs text-muted-foreground">
                Notez-le maintenant — il ne sera plus affiché.
              </span>
            </span>
            <Button
              variant="ghost"
              size="sm"
              className="ml-auto"
              onClick={() => setMotDePasse(null)}
            >
              <X className="h-4 w-4" /> Fermer
            </Button>
          </CardContent>
        </Card>
      )}

      {erreur && !editing && (
        <p className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {erreur}
        </p>
      )}

      <Card className="glass border-0">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-sm">
            <thead>
              <tr className="border-b text-left text-xs uppercase tracking-wider text-muted-foreground">
                <th className="p-4 font-medium">Compte</th>
                {showOrg && <th className="p-4 font-medium">Organisation</th>}
                <th className="p-4 font-medium">Rôle</th>
                <th className="p-4 font-medium">Cours suivis</th>
                <th className="p-4 font-medium">Progression</th>
                <th className="p-4 font-medium">Activité</th>
                <th className="p-4 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => {
                const avg = averageProgress(p);
                const org = orgs.find((o) => o.id === p.org_id);
                const open = expanded === p.id;
                return (
                  <React.Fragment key={p.id}>
                    <tr
                      className="cursor-pointer border-b transition-colors last:border-0 hover:bg-secondary/40"
                      onClick={() => setExpanded(open ? null : p.id)}
                    >
                      <td className="p-4">
                        <div className="flex items-center gap-3">
                          {p.enrollments.length > 0 ? (
                            open ? (
                              <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                            ) : (
                              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                            )
                          ) : (
                            <span className="w-4" />
                          )}
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                            {p.name.slice(0, 2).toUpperCase()}
                          </span>
                          <span className="min-w-0 max-w-[160px]">
                            <span className="block truncate font-medium">{p.name}</span>
                            <span className="block truncate text-xs text-muted-foreground">
                              {p.email}
                            </span>
                            {/* Venu d'un autre organisme : il suit une de nos
                                formations, son compte est ailleurs. */}
                            {p.externe && (
                              <span
                                className="mt-0.5 block truncate text-[11px] text-amber-600 dark:text-amber-400"
                                title={`Compte rattaché à ${p.org_name ?? "un autre organisme"}`}
                              >
                                Autre organisme{p.org_name ? ` · ${p.org_name}` : ""}
                              </span>
                            )}
                          </span>
                        </div>
                      </td>
                      {showOrg && (
                        <td className="p-4 text-muted-foreground">
                          {p.org_name ?? org?.name ?? "—"}
                        </td>
                      )}
                      <td className="p-4">
                        <Badge
                          variant={
                            p.role === "SUPER_ADMIN"
                              ? "default"
                              : p.role === "PRO_ADMIN"
                                ? "secondary"
                                : "outline"
                          }
                        >
                          {ROLE_LABEL[p.role]}
                        </Badge>
                      </td>
                      <td className="p-4 tabular-nums">{p.enrollments.length}</td>
                      <td className="p-4">
                        {p.enrollments.length > 0 ? (
                          <div className="flex items-center gap-2">
                            <Progress value={avg} className="h-1.5 w-24" />
                            <span className="text-xs tabular-nums text-primary">{avg} %</span>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="p-4">
                        {/* L'activité s'affiche pour TOUS les rôles.
                            Elle était réservée aux étudiants : un Admin PRO
                            ne montrait que la date de création de son compte
                            — « depuis le 11 août » — alors qu'il s'était
                            connecté le matin même. Sa dernière connexion était
                            pourtant enregistrée à chaque ouverture de session,
                            et transmise par l'API. Elle n'était jamais lue. */}
                        <div className="flex flex-col gap-1.5">
                          {p.role === "STUDENT" && p.account_status === "PENDING" ? (
                            <>
                              <Badge variant="warning">Compte en attente</Badge>
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-6 px-2 text-xs text-emerald-600 border-emerald-500/40 hover:bg-emerald-500/10"
                                disabled={activateAction[p.id] === "loading" || activateAction[p.id] === "activated"}
                                onClick={(e) => { e.stopPropagation(); activateUser(p.id); }}
                              >
                                {activateAction[p.id] === "loading"
                                  ? <Loader2 className="h-3 w-3 animate-spin" />
                                  : <CheckCircle2 className="h-3 w-3" />}
                                {activateAction[p.id] === "activated" ? "Activé ✓" : "Activer le compte"}
                              </Button>
                            </>
                          ) : (
                            // « Actif (7 j) » se lisait comme une durée
                            // d'activité, alors qu'il signifiait seulement
                            // « vu ces sept derniers jours » — et se fondait
                            // sur la date de création faute de connexion.
                            <Badge variant={derniereVisite(p).actif ? "success" : "secondary"}>
                              {derniereVisite(p).label}
                            </Badge>
                          )}
                          <span className="text-[11px] text-muted-foreground">
                            inscrit le {formatDate(p.created_at)}
                          </span>
                        </div>
                      </td>
                      <td className="p-4">
                        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                          {allowImpersonate && p.account_status !== "PENDING" && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 gap-1 px-2 text-xs"
                              title="Voir la plateforme avec ses yeux"
                              disabled={ouverture === p.id}
                              onClick={() => ouvrirCompte(p)}
                            >
                              {ouverture === p.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <LogIn className="h-3 w-3" />
                              )}
                              Ouvrir
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={() => {
                              setEditing({ ...p });
                              setIsNew(false);
                            }}
                          >
                            Modifier
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            aria-label="Supprimer"
                            onClick={() => remove(p)}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-destructive" />
                          </Button>
                        </div>
                      </td>
                    </tr>

                    {/* Détail des progressions par cours */}
                    {open && p.enrollments.length > 0 && (
                      <tr className="border-b bg-secondary/20">
                        <td colSpan={showOrg ? 7 : 6} className="p-4">
                          <div className="space-y-2 pl-11">
                            {p.enrollments.map((e) => {
                              const course = courses.find((c) => c.id === e.course_id);
                              return (
                                <div
                                  key={e.course_id}
                                  className="flex flex-wrap items-center gap-3 rounded-lg border bg-background/60 p-3"
                                >
                                  <span className="min-w-0 flex-1">
                                    <Link
                                      href={`/preview/${e.course_id}`}
                                      className="block truncate text-sm font-medium hover:text-primary"
                                    >
                                      {course?.title ?? "Cours supprimé"}
                                    </Link>
                                    <span className="text-xs text-muted-foreground">
                                      {e.last_active
                                        ? `Dernière activité : ${formatDate(e.last_active)}`
                                        : "Cours pas encore ouvert"}
                                      {/* Le détail plutôt que le seul pourcentage :
                                          « 50 % » ne dit pas sur combien de questions,
                                          et c'est le nombre de fautes qui indique où
                                          l'étudiant a besoin d'aide. */}
                                      {e.quiz_total
                                        ? ` · QCM : ${e.quiz_correct ?? 0} juste${(e.quiz_correct ?? 0) > 1 ? "s" : ""}, ${
                                            e.quiz_total - (e.quiz_correct ?? 0)
                                          } fausse${e.quiz_total - (e.quiz_correct ?? 0) > 1 ? "s" : ""} sur ${e.quiz_total}`
                                        : e.quiz_score != null
                                          ? ` · Quiz : ${e.quiz_score} %`
                                          : ""}
                                    </span>
                                  </span>
                                  <div className="flex items-center gap-2">
                                    <Progress value={e.progress} className="h-1.5 w-32" />
                                    <span
                                      className={cn(
                                        "w-10 text-right text-xs font-medium tabular-nums",
                                        e.completed ? "text-emerald-500" : "text-primary"
                                      )}
                                    >
                                      {e.progress} %
                                    </span>
                                  </div>
                                  <Badge
                                    variant={
                                      e.status === "PENDING"
                                        ? "warning"
                                        : e.status === "REVOKED"
                                          ? "destructive"
                                          : e.completed
                                            ? "success"
                                            : "secondary"
                                    }
                                  >
                                    {e.status === "PENDING"
                                      ? "En attente"
                                      : e.status === "REVOKED"
                                        ? "Refusé"
                                        : e.completed
                                          ? "Terminé"
                                          : "En cours"}
                                  </Badge>

                                  {/* Formation terminée : le formateur remet le diplôme */}
                                  {e.completed && e.status !== "PENDING" && e.status !== "REVOKED" && course && (
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="h-7 px-2 text-xs"
                                      disabled={diplome !== null}
                                      onClick={(ev) => {
                                        ev.stopPropagation();
                                        telechargerDiplome(p, course, e.last_active ?? null);
                                      }}
                                    >
                                      {diplome === `${p.id}:${course.id}` ? (
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                      ) : (
                                        <Award className="h-3 w-3" />
                                      )}
                                      Diplôme
                                    </Button>
                                  )}

                                  {/* Boutons d'approbation pour les inscriptions PENDING */}
                                  {e.status === "PENDING" && e.id && (() => {
                                    const st = enrollAction[e.id] ?? "idle";
                                    if (st === "approved") return <span className="text-xs text-emerald-500">Approuvé ✓</span>;
                                    if (st === "rejected") return <span className="text-xs text-muted-foreground">Refusé</span>;
                                    return (
                                      <div className="flex gap-1">
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          className="h-6 px-2 text-xs text-emerald-600 hover:bg-emerald-500/10"
                                          disabled={st === "loading"}
                                          onClick={(ev) => { ev.stopPropagation(); approveEnrollment(e.id!, "APPROVED"); }}
                                        >
                                          {st === "loading" ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle2 className="h-3 w-3" />}
                                          Approuver
                                        </Button>
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          className="h-6 px-2 text-xs text-destructive hover:bg-destructive/10"
                                          disabled={st === "loading"}
                                          onClick={(ev) => { ev.stopPropagation(); approveEnrollment(e.id!, "REVOKED"); }}
                                        >
                                          <XCircle className="h-3 w-3" /> Refuser
                                        </Button>
                                      </div>
                                    );
                                  })()}
                                </div>
                              );
                            })}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={showOrg ? 7 : 6} className="p-8 text-center text-muted-foreground">
                    Aucun compte trouvé.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
