"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Building2, Check, Loader2, Mail, Pencil, Trash2, X } from "lucide-react";
import { PageTransition } from "@/components/animations";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { deleteOrg, loadOrgs, newOrg, saveOrg } from "@/lib/org-store";
import type { Organization } from "@/lib/types";
import { cn, formatDate } from "@/lib/utils";

// Org enrichie (DB mode) avec admins et nb de cours
interface DbOrg {
  id: string;
  name: string;
  slug: string | null;
  primary_color: string;
  logo_url?: string | null;
  status: string;
  address: string | null;
  country: string | null;
  phone: string | null;
  contact_email: string | null;
  courses_limit: number | null;
  admins_limit: number | null;
  created_at: string | Date;
  course_count: number;
  admins: { id: string; name: string; email: string; status: string }[];
  student_count: number;
  student_pending: number;
  students: { id: string; name: string; email: string; status: string }[];
}

/** Organisation en cours de création côté base. */
interface Brouillon {
  name: string;
  address: string;
  country: string;
  phone: string;
  contact_email: string;
  primary_color: string;
  secondary_color: string;
}

const BROUILLON_VIDE: Brouillon = {
  name: "",
  address: "",
  country: "",
  phone: "",
  contact_email: "",
  primary_color: "#8b5cf6",
  secondary_color: "#06b6d4",
};

export default function ClientsPage() {
  const [dbOrgs, setDbOrgs] = React.useState<DbOrg[] | null>(null);
  const [demoOrgs, setDemoOrgs] = React.useState<Organization[]>([]);
  const [editing, setEditing] = React.useState<Organization | null>(null);
  const [isNew, setIsNew] = React.useState(false);
  const [dbMode, setDbMode] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  // Création en base — le formulaire de démonstration n'écrivait que dans
  // le navigateur : l'organisation n'existait pour personne d'autre.
  const [brouillon, setBrouillon] = React.useState<Brouillon | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [erreur, setErreur] = React.useState<string | null>(null);

  React.useEffect(() => {
    // Détecter le mode
    fetch("/api/admin/status", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        const isDb = Boolean(d?.database?.configured);
        setDbMode(isDb);
        if (isDb) {
          return fetch("/api/admin/super/orgs", { cache: "no-store" })
            .then((r) => r.json())
            .then((d) => setDbOrgs(d.orgs ?? []))
            .catch((e) => setLoadError(e.message ?? "Impossible de charger les organisations."));
        } else {
          setDemoOrgs(loadOrgs());
        }
      })
      .catch(() => setDemoOrgs(loadOrgs()));
  }, []);

  function refresh() {
    if (dbMode) {
      fetch("/api/admin/super/orgs", { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => setDbOrgs(d.orgs ?? []))
        .catch(() => {});
    } else {
      setDemoOrgs(loadOrgs());
    }
  }

  function startCreate() {
    setEditing(newOrg());
    setIsNew(true);
  }

  async function creerEnBase() {
    if (!brouillon) return;
    setBusy(true);
    setErreur(null);
    try {
      const res = await fetch("/api/admin/super/orgs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(brouillon),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Création impossible.");
      setBrouillon(null);
      refresh();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Erreur inattendue.");
    } finally {
      setBusy(false);
    }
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

  // En mode DB, on affiche les orgs DB; en mode démo, localStorage
  const showDbOrgs = dbMode && dbOrgs !== null;

  return (
    <PageTransition className="mx-auto max-w-6xl space-y-8">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Clients PRO</h1>
          <p className="mt-1 text-muted-foreground">
            {showDbOrgs
              ? "Organisations enregistrées sur la plateforme"
              : "Créez, modifiez et supprimez les organisations en marque blanche"}
          </p>
        </div>
        <Button
          variant="gradient"
          onClick={() => (showDbOrgs ? setBrouillon({ ...BROUILLON_VIDE }) : startCreate())}
        >
          <Building2 className="h-4 w-4" /> Nouveau client
        </Button>
      </div>

      {/* Création en base */}
      <AnimatePresence>
        {brouillon && showDbOrgs && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
          >
            <Card className="glass border-primary/30">
              <CardContent className="space-y-4 p-6">
                <p className="font-semibold">Nouvelle organisation</p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Nom de l&apos;organisation *</Label>
                    <Input
                      autoFocus
                      value={brouillon.name}
                      onChange={(e) => setBrouillon({ ...brouillon, name: e.target.value })}
                      placeholder="NovaTech Academy"
                    />
                  </div>
                  {/* Une organisation qui facture et délivre des attestations
                      doit être localisable : les deux champs sont exigés. */}
                  <div className="space-y-2">
                    <Label>Pays *</Label>
                    <Input
                      value={brouillon.country}
                      onChange={(e) => setBrouillon({ ...brouillon, country: e.target.value })}
                      placeholder="France"
                    />
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label>Adresse *</Label>
                    <Input
                      value={brouillon.address}
                      onChange={(e) => setBrouillon({ ...brouillon, address: e.target.value })}
                      placeholder="12 rue des Écoles, 75005 Paris"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Téléphone</Label>
                    <Input
                      type="tel"
                      value={brouillon.phone}
                      onChange={(e) => setBrouillon({ ...brouillon, phone: e.target.value })}
                      placeholder="+33 1 23 45 67 89"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Email de contact</Label>
                    <Input
                      type="email"
                      value={brouillon.contact_email}
                      onChange={(e) => setBrouillon({ ...brouillon, contact_email: e.target.value })}
                      placeholder="contact@organisme.fr"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Couleur primaire</Label>
                    <div className="flex items-center gap-3">
                      <input
                        type="color"
                        value={brouillon.primary_color}
                        onChange={(e) => setBrouillon({ ...brouillon, primary_color: e.target.value })}
                        className="h-10 w-14 cursor-pointer rounded-md border bg-transparent p-1"
                      />
                      <Input
                        value={brouillon.primary_color}
                        onChange={(e) => setBrouillon({ ...brouillon, primary_color: e.target.value })}
                        className="font-mono"
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label>Couleur secondaire</Label>
                    <div className="flex items-center gap-3">
                      <input
                        type="color"
                        value={brouillon.secondary_color}
                        onChange={(e) => setBrouillon({ ...brouillon, secondary_color: e.target.value })}
                        className="h-10 w-14 cursor-pointer rounded-md border bg-transparent p-1"
                      />
                      <Input
                        value={brouillon.secondary_color}
                        onChange={(e) => setBrouillon({ ...brouillon, secondary_color: e.target.value })}
                        className="font-mono"
                      />
                    </div>
                  </div>
                </div>

                {erreur && (
                  <p className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                    {erreur}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="gradient"
                    onClick={creerEnBase}
                    disabled={
                      busy ||
                      !brouillon.name.trim() ||
                      !brouillon.address.trim() ||
                      !brouillon.country.trim()
                    }
                  >
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                    Créer l&apos;organisation
                  </Button>
                  <Button variant="outline" onClick={() => setBrouillon(null)} disabled={busy}>
                    <X className="h-4 w-4" /> Annuler
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    Le code d&apos;inscription est engendré à partir du nom.
                  </span>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {loadError && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {loadError}
        </div>
      )}

      {/* Formulaire demo seulement */}
      <AnimatePresence>
        {editing && !showDbOrgs && (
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

      {/* Table mode DB */}
      {showDbOrgs ? (
        <Card className="glass border-0">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-sm">
              <thead>
                <tr className="border-b text-left text-xs uppercase tracking-wider text-muted-foreground">
                  <th className="p-4 font-medium">Organisation</th>
                  <th className="p-4 font-medium">Admin PRO</th>
                  <th className="p-4 font-medium">Étudiants</th>
                  <th className="p-4 font-medium">Cours</th>
                  <th className="p-4 font-medium">Formations / mois</th>
                  <th className="p-4 font-medium">Comptes admin</th>
                  <th className="p-4 font-medium">Créé le</th>
                  <th className="p-4 font-medium">Statut</th>
                </tr>
              </thead>
              <tbody>
                {dbOrgs!.map((org) => (
                  <tr key={org.id} className="border-b transition-colors last:border-0 hover:bg-secondary/40">
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        {org.logo_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={org.logo_url} alt={org.name} className="h-9 w-9 rounded-lg object-contain" />
                        ) : (
                          <span
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-xs font-bold text-white"
                            style={{ background: org.primary_color }}
                          >
                            {org.name.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                        <div>
                          <NomOrganisation org={org} onRenomme={refresh} />
                          {org.slug && (
                            <p className="text-xs text-muted-foreground font-mono">{org.slug}</p>
                          )}
                          {/* Coordonnées facultatives : affichées seulement
                              quand l'organisme les a renseignées. */}
                          {(org.address || org.country) && (
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                              {[org.address, org.country].filter(Boolean).join(" · ")}
                            </p>
                          )}
                          {(org.phone || org.contact_email) && (
                            <p className="text-[11px] text-muted-foreground">
                              {[org.phone, org.contact_email].filter(Boolean).join(" · ")}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="p-4">
                      {org.admins.length === 0 ? (
                        <span className="text-xs text-muted-foreground">—</span>
                      ) : (
                        <div className="space-y-1">
                          {org.admins.map((a) => (
                            <div key={a.id} className="flex items-center gap-1.5 text-xs">
                              <span className="font-medium">{a.name}</span>
                              <span className="text-muted-foreground">·</span>
                              <span className="flex items-center gap-0.5 text-muted-foreground">
                                <Mail className="h-3 w-3" />
                                {a.email}
                              </span>
                              <Badge
                                variant={a.status === "ACTIVE" ? "success" : a.status === "PENDING" ? "warning" : "secondary"}
                                className="text-[10px] py-0 px-1.5"
                              >
                                {a.status === "ACTIVE" ? "Actif" : a.status === "PENDING" ? "En attente" : a.status}
                              </Badge>
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                    {/* Les étudiants validés restaient invisibles ici : on
                        voyait le formateur et ses cours, jamais les personnes
                        qu'il avait acceptées. */}
                    <td className="p-4">
                      {org.student_count === 0 ? (
                        <span className="text-xs text-muted-foreground">Aucun</span>
                      ) : (
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-medium">{org.student_count}</span>
                            {org.student_pending > 0 && (
                              <Badge variant="warning" className="px-1.5 py-0 text-[10px]">
                                {org.student_pending} en attente
                              </Badge>
                            )}
                          </div>
                          <div className="space-y-0.5">
                            {org.students.map((s) => (
                              <p key={s.id} className="text-[11px] text-muted-foreground">
                                <span
                                  className={
                                    s.status === "ACTIVE" ? "font-medium text-foreground" : undefined
                                  }
                                >
                                  {s.name || s.email}
                                </span>
                                {s.status === "PENDING" && " · en attente"}
                              </p>
                            ))}
                            {org.student_count > org.students.length && (
                              <p className="text-[11px] text-muted-foreground">
                                + {org.student_count - org.students.length} autre
                                {org.student_count - org.students.length > 1 ? "s" : ""}
                              </p>
                            )}
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="p-4 font-medium">{org.course_count}</td>
                    <td className="p-4">
                      <Plafond
                        org={org}
                        champ="courses_limit"
                        libelle="Plafond de formations par mois"
                      />
                    </td>
                    <td className="p-4">
                      <Plafond
                        org={org}
                        champ="admins_limit"
                        libelle="Plafond de comptes administrateurs"
                      />
                      {/* L'effectif actuel sous le champ : sans lui, le
                          Super Admin fixe un plafond à l'aveugle et découvre
                          au refus qu'il était déjà atteint. */}
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {org.admins.length} en place
                      </p>
                    </td>
                    <td className="p-4 text-muted-foreground">{formatDate(String(org.created_at))}</td>
                    <td className="p-4">
                      <Badge variant={org.status === "ACTIVE" ? "success" : "secondary"}>
                        {org.status === "ACTIVE" ? "Actif" : org.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
                {dbOrgs!.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-muted-foreground">
                      Aucune organisation enregistrée.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            </div>
          </CardContent>
        </Card>
      ) : (
        /* Table mode démo (localStorage) */
        <Card className="glass border-0">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-sm">
              <thead>
                <tr className="border-b text-left text-xs uppercase tracking-wider text-muted-foreground">
                  <th className="p-4 font-medium">Organisation</th>
                  <th className="p-4 font-medium">Domaine embed</th>
                  <th className="p-4 font-medium">Créé le</th>
                  <th className="p-4 font-medium">Statut</th>
                  <th className="p-4 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {demoOrgs.map((org) => (
                  <tr key={org.id} className="border-b transition-colors last:border-0 hover:bg-secondary/40">
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <span
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-xs font-bold text-white"
                          style={{ background: `linear-gradient(135deg, ${org.primary_color}, ${org.secondary_color})` }}
                        >
                          {org.name.slice(0, 2).toUpperCase()}
                        </span>
                        <span className="font-medium">{org.name}</span>
                      </div>
                    </td>
                    <td className="p-4 text-muted-foreground">{org.domain ?? "—"}</td>
                    <td className="p-4 text-muted-foreground">{formatDate(org.created_at)}</td>
                    <td className="p-4">
                      <Badge variant={org.domain ? "success" : "secondary"}>
                        {org.domain ? "Actif" : "Interne"}
                      </Badge>
                    </td>
                    <td className="p-4">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" aria-label="Modifier" onClick={() => startEdit(org)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" aria-label="Supprimer" onClick={() => remove(org)}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
                {demoOrgs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-muted-foreground">
                      Aucun client — créez le premier avec « Nouveau client ».
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            </div>
          </CardContent>
        </Card>
      )}
    </PageTransition>
  );
}

// ============================================================
// Nom d'une organisation, modifiable sur place.
//
// Le tableau des organisations en base affichait le nom sans permettre d'y
// toucher : le seul formulaire d'édition ne s'affiche qu'en mode
// démonstration, et il n'écrivait de toute façon que dans le navigateur.
// Un nom corrigé ici disparaissait au rechargement suivant.
//
// L'adresse publique — le `slug` sous le nom — ne bouge pas. Elle est déjà
// partagée et peut-être indexée ; la recaler pour un ajustement de casse
// casserait tous les liens en circulation.
// ============================================================

function NomOrganisation({ org, onRenomme }: { org: DbOrg; onRenomme: () => void }) {
  const [edition, setEdition] = React.useState(false);
  const [valeur, setValeur] = React.useState(org.name);
  const [busy, setBusy] = React.useState(false);
  const [erreur, setErreur] = React.useState<string | null>(null);

  async function valider() {
    const nom = valeur.trim();
    if (!nom || nom === org.name) {
      setEdition(false);
      setValeur(org.name);
      return;
    }
    setBusy(true);
    setErreur(null);
    try {
      const res = await fetch("/api/admin/super/orgs", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ org_id: org.id, name: nom }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Renommage impossible.");
      setEdition(false);
      onRenomme();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Renommage impossible.");
    } finally {
      setBusy(false);
    }
  }

  if (!edition) {
    return (
      <button
        type="button"
        onClick={() => {
          setValeur(org.name);
          setEdition(true);
        }}
        className="group flex items-center gap-1.5 text-left font-medium hover:text-primary"
        title="Renommer cette organisation"
      >
        {org.name}
        <Pencil className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-60" />
      </button>
    );
  }

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1">
        <Input
          autoFocus
          value={valeur}
          disabled={busy}
          onChange={(e) => setValeur(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") valider();
            if (e.key === "Escape") {
              setEdition(false);
              setValeur(org.name);
              setErreur(null);
            }
          }}
          className="h-8 w-56"
        />
        <Button variant="ghost" size="icon" aria-label="Valider" onClick={valider} disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Annuler"
          disabled={busy}
          onClick={() => {
            setEdition(false);
            setValeur(org.name);
            setErreur(null);
          }}
        >
          <X className="h-4 w-4" />
        </Button>
      </div>
      {erreur && <p className="text-[11px] text-destructive">{erreur}</p>}
    </div>
  );
}

// ============================================================
// Plafonds d'une organisation : formations par mois, comptes admin.
//
// Vide = l'organisation suit sa formule. Un nombre l'emporte sur elle, dans
// les deux sens : pour restreindre un client qui déborde, ou pour ouvrir en
// grand à un partenaire — sans avoir à inventer une formule sur mesure.
//
// L'enregistrement part à la sortie du champ plutôt qu'à chaque frappe :
// taper « 30 » aurait sinon écrit un plafond de 3 en passant.
//
// Un seul composant pour les deux plafonds : ils ont exactement le même
// comportement, et en écrire deux copies garantissait qu'elles finiraient
// par diverger. Seule la clé envoyée au serveur change — et le serveur ne
// touche QUE la clé reçue, si bien que régler l'une n'efface pas l'autre.
// ============================================================
function Plafond({
  org,
  champ,
  libelle,
}: {
  org: DbOrg;
  champ: "courses_limit" | "admins_limit";
  libelle: string;
}) {
  const lu = () => {
    const v = org[champ];
    return v === null || v === undefined ? "" : String(v);
  };

  const [valeur, setValeur] = React.useState(lu);
  const [etat, setEtat] = React.useState<"repos" | "envoi" | "ok" | "erreur">("repos");

  async function enregistrer() {
    if (valeur.trim() === lu()) return;

    setEtat("envoi");
    try {
      const res = await fetch("/api/admin/super/orgs", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          org_id: org.id,
          [champ]: valeur.trim() === "" ? null : valeur.trim(),
        }),
      });
      if (!res.ok) throw new Error();
      org[champ] = valeur.trim() === "" ? null : Number(valeur.trim());
      setEtat("ok");
      setTimeout(() => setEtat("repos"), 1600);
    } catch {
      setEtat("erreur");
    }
  }

  return (
    <div className="flex items-center gap-2">
      <input
        type="number"
        min={0}
        value={valeur}
        onChange={(e) => setValeur(e.target.value)}
        onBlur={enregistrer}
        placeholder="Formule"
        aria-label={`${libelle} pour ${org.name}`}
        className={cn(
          "h-8 w-24 rounded-md border bg-transparent px-2 text-sm",
          etat === "erreur" ? "border-destructive" : "border-input"
        )}
      />
      {etat === "envoi" && <span className="text-[11px] text-muted-foreground">…</span>}
      {etat === "ok" && <Check className="h-3.5 w-3.5 text-emerald-500" />}
      {etat === "erreur" && (
        <span className="text-[11px] text-destructive">échec</span>
      )}
    </div>
  );
}
