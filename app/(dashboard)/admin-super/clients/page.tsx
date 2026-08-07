"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Building2, Check, Pencil, Trash2, X } from "lucide-react";
import { PageTransition } from "@/components/animations";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fetchCourses } from "@/lib/course-service";
import { deleteOrg, loadOrgs, newOrg, saveOrg } from "@/lib/org-store";
import type { Course, Organization } from "@/lib/types";
import { formatDate } from "@/lib/utils";

export default function ClientsPage() {
  const [orgs, setOrgs] = React.useState<Organization[]>([]);
  const [courses, setCourses] = React.useState<Course[]>([]);
  const [editing, setEditing] = React.useState<Organization | null>(null);
  const [isNew, setIsNew] = React.useState(false);

  React.useEffect(() => {
    setOrgs(loadOrgs());
    fetchCourses().then(setCourses).catch(() => setCourses([]));
  }, []);

  function refresh() {
    setOrgs(loadOrgs());
  }

  function startCreate() {
    setEditing(newOrg());
    setIsNew(true);
  }

  function startEdit(org: Organization) {
    setEditing({ ...org });
    setIsNew(false);
  }

  function commit() {
    if (!editing || !editing.name.trim()) return;
    saveOrg({ ...editing, name: editing.name.trim(), domain: editing.domain?.trim() || null });
    setEditing(null);
    refresh();
  }

  function remove(org: Organization) {
    if (!confirm(`Supprimer le client « ${org.name} » ?\nSes cours resteront visibles mais orphelins.`)) return;
    deleteOrg(org.id);
    refresh();
  }

  return (
    <PageTransition className="mx-auto max-w-6xl space-y-8">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Clients PRO</h1>
          <p className="mt-1 text-muted-foreground">
            Créez, modifiez et supprimez les organisations en marque blanche
          </p>
        </div>
        <Button variant="gradient" onClick={startCreate}>
          <Building2 className="h-4 w-4" /> Nouveau client
        </Button>
      </div>

      {/* Formulaire création / édition */}
      <AnimatePresence>
        {editing && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
          >
            <Card className="glass border-primary/30">
              <CardContent className="space-y-4 p-6">
                <p className="font-semibold">
                  {isNew ? "Nouveau client PRO" : `Modifier « ${editing.name} »`}
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Nom de l&apos;organisation *</Label>
                    <Input
                      autoFocus
                      value={editing.name}
                      onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                      placeholder="Acme Formation"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Domaine autorisé (embed)</Label>
                    <Input
                      value={editing.domain ?? ""}
                      onChange={(e) => setEditing({ ...editing, domain: e.target.value })}
                      placeholder="client-site.fr"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Couleur primaire</Label>
                    <div className="flex items-center gap-3">
                      <input
                        type="color"
                        value={editing.primary_color}
                        onChange={(e) => setEditing({ ...editing, primary_color: e.target.value })}
                        className="h-10 w-14 cursor-pointer rounded-md border bg-transparent p-1"
                      />
                      <Input
                        value={editing.primary_color}
                        onChange={(e) => setEditing({ ...editing, primary_color: e.target.value })}
                        className="font-mono"
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label>Couleur secondaire</Label>
                    <div className="flex items-center gap-3">
                      <input
                        type="color"
                        value={editing.secondary_color}
                        onChange={(e) => setEditing({ ...editing, secondary_color: e.target.value })}
                        className="h-10 w-14 cursor-pointer rounded-md border bg-transparent p-1"
                      />
                      <Input
                        value={editing.secondary_color}
                        onChange={(e) => setEditing({ ...editing, secondary_color: e.target.value })}
                        className="font-mono"
                      />
                    </div>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button variant="gradient" onClick={commit} disabled={!editing.name.trim()}>
                    <Check className="h-4 w-4" /> {isNew ? "Créer le client" : "Enregistrer"}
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
                <th className="p-4 font-medium">Organisation</th>
                <th className="p-4 font-medium">Domaine embed</th>
                <th className="p-4 font-medium">Cours</th>
                <th className="p-4 font-medium">Créé le</th>
                <th className="p-4 font-medium">Statut</th>
                <th className="p-4 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {orgs.map((org) => {
                const courseCount = courses.filter((c) => c.org_id === org.id).length;
                return (
                  <tr key={org.id} className="border-b transition-colors last:border-0 hover:bg-secondary/40">
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <span
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-xs font-bold text-white"
                          style={{
                            background: `linear-gradient(135deg, ${org.primary_color}, ${org.secondary_color})`,
                          }}
                        >
                          {org.name.slice(0, 2).toUpperCase()}
                        </span>
                        <span className="font-medium">{org.name}</span>
                      </div>
                    </td>
                    <td className="p-4 text-muted-foreground">{org.domain ?? "—"}</td>
                    <td className="p-4">{courseCount}</td>
                    <td className="p-4 text-muted-foreground">{formatDate(org.created_at)}</td>
                    <td className="p-4">
                      <Badge variant={org.domain ? "success" : "secondary"}>
                        {org.domain ? "Actif" : "Interne"}
                      </Badge>
                    </td>
                    <td className="p-4">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Modifier"
                          title="Modifier"
                          onClick={() => startEdit(org)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Supprimer"
                          title="Supprimer"
                          onClick={() => remove(org)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {orgs.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-muted-foreground">
                    Aucun client — créez le premier avec « Nouveau client ».
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </PageTransition>
  );
}
