"use client";

import * as React from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, ChevronRight, Search, Trash2, UserPlus, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { averageProgress, deletePerson, isActive, newPerson, savePerson } from "@/lib/people-store";
import type { Person } from "@/lib/people-store";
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

export function PeopleTable({
  people,
  courses,
  orgs,
  showOrg = false,
  defaultOrgId = null,
  allowRoleChange = false,
  onRefresh,
}: {
  people: Person[];
  courses: Course[];
  orgs: Organization[];
  showOrg?: boolean;
  defaultOrgId?: string | null;
  allowRoleChange?: boolean;
  onRefresh: () => void;
}) {
  const [query, setQuery] = React.useState("");
  const [expanded, setExpanded] = React.useState<string | null>(null);
  const [editing, setEditing] = React.useState<Person | null>(null);
  const [isNew, setIsNew] = React.useState(false);

  const filtered = people.filter((p) => {
    const q = query.toLowerCase();
    return (
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.email.toLowerCase().includes(q) ||
      ROLE_LABEL[p.role].toLowerCase().includes(q)
    );
  });

  function commit() {
    if (!editing || !editing.name.trim() || !editing.email.trim()) return;
    savePerson({ ...editing, name: editing.name.trim(), email: editing.email.trim() });
    setEditing(null);
    onRefresh();
  }

  function remove(p: Person) {
    if (!confirm(`Supprimer le compte de ${p.name} ?`)) return;
    deletePerson(p.id);
    onRefresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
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
                <div className="flex gap-2">
                  <Button
                    variant="gradient"
                    onClick={commit}
                    disabled={!editing.name.trim() || !editing.email.trim()}
                  >
                    <Check className="h-4 w-4" /> {isNew ? "Créer" : "Enregistrer"}
                  </Button>
                  <Button variant="outline" onClick={() => setEditing(null)}>
                    <X className="h-4 w-4" /> Annuler
                  </Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      <Card className="glass border-0">
        <CardContent className="p-0">
          <table className="w-full text-sm">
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
                          <span className="min-w-0">
                            <span className="block truncate font-medium">{p.name}</span>
                            <span className="block truncate text-xs text-muted-foreground">
                              {p.email}
                            </span>
                          </span>
                        </div>
                      </td>
                      {showOrg && (
                        <td className="p-4 text-muted-foreground">{org?.name ?? "—"}</td>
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
                        {p.role === "STUDENT" ? (
                          <Badge variant={isActive(p) ? "success" : "secondary"}>
                            {isActive(p) ? "Actif (7 j)" : "Inactif"}
                          </Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            depuis {formatDate(p.created_at)}
                          </span>
                        )}
                      </td>
                      <td className="p-4">
                        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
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
                                      Dernière activité : {formatDate(e.last_active)}
                                      {e.quiz_score != null && ` · Quiz : ${e.quiz_score} %`}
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
                                        : e.completed
                                          ? "success"
                                          : "secondary"
                                    }
                                  >
                                    {e.status === "PENDING"
                                      ? "En attente"
                                      : e.completed
                                        ? "Terminé"
                                        : "En cours"}
                                  </Badge>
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
        </CardContent>
      </Card>
    </div>
  );
}
