"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookOpen,
  Check,
  Clock,
  Loader2,
  ShieldCheck,
  UserCheck,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn, formatDate } from "@/lib/utils";

// ============================================================
// File d'attente des validations.
//  - Super Admin : valide les Admin PRO et leur accorde des droits
//  - Admin PRO   : valide ses étudiants et leur ouvre des formations
// ============================================================

interface PendingAccount {
  id: string;
  name: string;
  email: string;
  role: "SUPER_ADMIN" | "PRO_ADMIN" | "STUDENT";
  organization?: string | null;
  organization_slug?: string | null;
  created_at: string;
  /** Formations déjà demandées par le candidat (précochées) */
  requested_course_ids?: string[];
}

/** Demande d'accès d'un étudiant DÉJÀ validé à une formation supplémentaire. */
interface PendingEnrollment {
  id: string;
  student_name: string;
  student_email: string;
  course_title: string;
  created_at: string;
  /** Organisme propriétaire — renseigné côté Super Admin uniquement */
  organization?: string | null;
  /** Formation payante : montant figé au moment de la demande */
  amount?: number | null;
  currency?: string | null;
  payment_method?: string | null;
  payment_reference?: string | null;
  /**
   * L'accès est déjà accordé : il ne manque que le constat du règlement.
   *
   * Ce cas existait sans jamais s'afficher nulle part. L'étudiant restait
   * bloqué sur « En attente de validation » et le formateur n'avait plus
   * aucun bouton pour le débloquer.
   */
  deja_accorde?: boolean;
}

const MOYENS_LABEL: Record<string, string> = {
  transfer: "Virement bancaire",
  mobile_money: "Mobile money",
  card: "Carte bancaire",
  paypal: "PayPal",
  cash: "Espèces, en main propre",
};

interface CourseRef {
  id: string;
  title: string;
  isPublished: boolean;
}

interface PermissionDef {
  key: string;
  label: string;
}

export function ApprovalsPanel() {
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [scope, setScope] = React.useState<"platform" | "organization">("organization");
  const [pending, setPending] = React.useState<PendingAccount[]>([]);
  const [demandes, setDemandes] = React.useState<PendingEnrollment[]>([]);
  const [courses, setCourses] = React.useState<CourseRef[]>([]);
  const [permissions, setPermissions] = React.useState<PermissionDef[]>([]);
  const [selected, setSelected] = React.useState<Record<string, string[]>>({});
  const [busy, setBusy] = React.useState<string | null>(null);
  const [rejecting, setRejecting] = React.useState<string | null>(null);
  const [reason, setReason] = React.useState("");
  // Information, pas erreur : ce que la validation n'a délibérément pas fait.
  const [avis, setAvis] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/approvals", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Chargement impossible.");
      setScope(data.scope);
      setPending(data.pending ?? []);
      setDemandes(data.pending_enrollments ?? []);
      setCourses(data.courses ?? []);
      setPermissions(data.permissions ?? []);

      const defaults: Record<string, string[]> = {};
      if (data.scope === "platform" && data.permissions) {
        // Un Admin PRO reçoit tous les droits par défaut
        for (const p of data.pending ?? []) {
          defaults[p.id] = (data.permissions as PermissionDef[]).map((x) => x.key);
        }
      } else {
        // Côté organisation : la formation que l'étudiant a demandée est
        // précochée, pour qu'un simple « Valider » lui ouvre bien l'accès.
        for (const p of (data.pending ?? []) as PendingAccount[]) {
          if (p.requested_course_ids?.length) defaults[p.id] = p.requested_course_ids;
        }
      }
      setSelected(defaults);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur inattendue.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  function toggle(userId: string, value: string) {
    setSelected((prev) => {
      const current = prev[userId] ?? [];
      return {
        ...prev,
        [userId]: current.includes(value)
          ? current.filter((v) => v !== value)
          : [...current, value],
      };
    });
  }

  async function decide(userId: string, decision: "approve" | "reject") {
    setBusy(userId);
    try {
      const res = await fetch("/api/admin/approvals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: userId,
          decision,
          reason: decision === "reject" ? reason : undefined,
          permissions: scope === "platform" ? selected[userId] ?? [] : undefined,
          course_ids: scope === "organization" ? selected[userId] ?? [] : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Action impossible.");
      setPending((prev) => prev.filter((p) => p.id !== userId));
      setRejecting(null);
      setReason("");
      // Une formation payante cochée n'est PAS ouverte par la validation du
      // compte : sans ce message, l'administrateur croirait à une panne.
      const enAttente: string[] = data.awaiting_payment ?? [];
      if (enAttente.length > 0) {
        setAvis(
          `Compte validé. ${enAttente.length > 1 ? "Ces formations payantes attendent" : "Cette formation payante attend"} le constat du règlement : ${enAttente.join(", ")}. Ouvrez-${enAttente.length > 1 ? "les" : "la"} depuis « Demandes d'accès » ci-dessous.`
        );
      }
      // La file des demandes d'accès vient de changer : on la relit.
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur inattendue.");
    } finally {
      setBusy(null);
    }
  }

  /** Demande d'accès d'un étudiant déjà validé (table enrollments). */
  async function decideEnrollment(id: string, status: "APPROVED" | "REVOKED") {
    setBusy(id);
    try {
      const res = await fetch(`/api/enrollments/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Action impossible.");
      setDemandes((prev) => prev.filter((d) => d.id !== id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur inattendue.");
    } finally {
      setBusy(null);
    }
  }

  if (loading) {
    return (
      <Card className="glass border-0">
        <CardContent className="flex items-center gap-3 p-6 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Chargement des demandes…
        </CardContent>
      </Card>
    );
  }

  // Session expirée ou absente : on n'affiche que l'invitation à se reconnecter,
  // sans prétendre qu'il n'y a aucune demande — on n'en sait rien.
  if (error && pending.length === 0) {
    const needsLogin = /authentifi|validé|Réservé/i.test(error);
    return (
      <Card className="border-destructive/40 bg-destructive/5">
        <CardContent className="space-y-3 p-6">
          <p className="text-sm text-destructive">{error}</p>
          {needsLogin ? (
            <Button variant="outline" size="sm" asChild>
              <a href="/login">Se connecter</a>
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={load}>
              Réessayer
            </Button>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="p-4 text-sm text-destructive">{error}</CardContent>
        </Card>
      )}

      {avis && (
        <Card className="border-amber-500/40 bg-amber-500/10">
          <CardContent className="flex items-start gap-3 p-4 text-sm">
            <span className="flex-1 text-amber-800 dark:text-amber-200">{avis}</span>
            <button
              type="button"
              onClick={() => setAvis(null)}
              className="shrink-0 text-amber-700 hover:opacity-70 dark:text-amber-300"
              aria-label="Fermer"
            >
              <X className="h-4 w-4" />
            </button>
          </CardContent>
        </Card>
      )}

      <Card className="glass border-0">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-primary" />
            {scope === "platform"
              ? "Demandes de comptes administrateurs"
              : "Demandes de comptes étudiants"}
            {pending.length > 0 && <Badge variant="warning">{pending.length}</Badge>}
          </CardTitle>
          <CardDescription>
            {scope === "platform"
              ? "Validez le compte et choisissez les droits accordés à chaque client PRO."
              : "Validez le compte et ouvrez l'accès aux formations concernées."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {pending.length === 0 && (
            <p className="flex items-center gap-2 rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
              <Check className="h-4 w-4 text-emerald-500" />
              Aucune demande en attente.
            </p>
          )}

          <AnimatePresence>
            {pending.map((account) => {
              const chosen = selected[account.id] ?? [];
              return (
                <motion.div
                  key={account.id}
                  layout
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="space-y-3 rounded-xl border p-4"
                >
                  <div className="flex flex-wrap items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                      {account.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0 grow basis-full sm:basis-0">
                      <p className="font-medium">{account.name}</p>
                      <p className="text-xs text-muted-foreground">{account.email}</p>
                      {account.organization && (
                        <p className="mt-0.5 text-xs">
                          <span className="text-muted-foreground">Organisation : </span>
                          <span className="font-medium">{account.organization}</span>
                          {account.organization_slug && (
                            <span className="ml-1 font-mono text-[11px] text-muted-foreground">
                              ({account.organization_slug})
                            </span>
                          )}
                        </p>
                      )}
                    </div>
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Clock className="h-3.5 w-3.5" />
                      {formatDate(account.created_at)}
                    </span>
                  </div>

                  {/* Un étudiant sans organisation figure aussi dans cette
                      file : les droits d'administration ne le concernent pas. */}
                  {scope === "platform" && account.role === "STUDENT" && (
                    <p className="rounded-lg bg-secondary/40 p-3 text-[11px] leading-relaxed text-muted-foreground">
                      Inscription sans organisme. Une fois validé, ce compte
                      pourra demander l&apos;accès aux formations du catalogue ; le
                      formateur concerné ouvrira l&apos;accès.
                    </p>
                  )}

                  {/* Droits (Super Admin) */}
                  {scope === "platform" && account.role !== "STUDENT" && permissions.length > 0 && (
                    <div className="space-y-1.5 rounded-lg bg-secondary/40 p-3">
                      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        <ShieldCheck className="h-3.5 w-3.5 text-primary" /> Droits accordés
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {permissions.map((p) => (
                          <button
                            key={p.key}
                            type="button"
                            onClick={() => toggle(account.id, p.key)}
                            className={cn(
                              "rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                              chosen.includes(p.key)
                                ? "border-primary bg-primary/15 text-primary"
                                : "text-muted-foreground hover:bg-background"
                            )}
                          >
                            {chosen.includes(p.key) ? "✓ " : ""}
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Formations (Admin PRO) */}
                  {scope === "organization" && (
                    <div className="space-y-1.5 rounded-lg bg-secondary/40 p-3">
                      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        <BookOpen className="h-3.5 w-3.5 text-primary" /> Formations accordées
                      </p>
                      {courses.length === 0 ? (
                        <p className="text-[11px] text-muted-foreground">
                          Aucune formation dans votre organisation pour le moment.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {courses.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => toggle(account.id, c.id)}
                              className={cn(
                                "rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                                chosen.includes(c.id)
                                  ? "border-primary bg-primary/15 text-primary"
                                  : "text-muted-foreground hover:bg-background"
                              )}
                            >
                              {chosen.includes(c.id) ? "✓ " : ""}
                              {c.title}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {rejecting === account.id ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        autoFocus
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder="Motif du refus (communiqué au demandeur)"
                        className="h-9 flex-1"
                      />
                      <Button
                        variant="destructive"
                        size="sm"
                        disabled={busy === account.id}
                        onClick={() => decide(account.id, "reject")}
                      >
                        Confirmer le refus
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setRejecting(null)}>
                        Annuler
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="gradient"
                        size="sm"
                        disabled={busy === account.id}
                        onClick={() => decide(account.id, "approve")}
                      >
                        {busy === account.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Check className="h-4 w-4" />
                        )}
                        Valider le compte
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setRejecting(account.id);
                          setReason("");
                        }}
                      >
                        <X className="h-4 w-4" /> Refuser
                      </Button>
                    </div>
                  )}
                </motion.div>
              );
            })}
          </AnimatePresence>
        </CardContent>
      </Card>

      {/* Demandes d'accès à une formation (étudiants déjà validés) */}
      {demandes.length > 0 && (
        <Card className="glass border-0">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-primary" />
              Demandes d&apos;accès à une formation
              <Badge variant="warning">{demandes.length}</Badge>
            </CardTitle>
            <CardDescription>
              Ces étudiants ont déjà un compte validé et demandent une formation
              supplémentaire depuis le catalogue. Une formation payante n'est
              ouverte qu'une fois le règlement constaté ici.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <AnimatePresence>
              {demandes.map((d) => (
                <motion.div
                  key={d.id}
                  layout
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="flex flex-wrap items-center gap-3 rounded-xl border p-4"
                >
                  <div className="min-w-0 grow basis-full sm:basis-0">
                    <p className="font-medium">{d.student_name}</p>
                    <p className="text-xs text-muted-foreground">{d.student_email}</p>
                    <p className="mt-0.5 text-xs">
                      <span className="text-muted-foreground">Formation demandée : </span>
                      <span className="font-medium">{d.course_title}</span>
                      {d.organization && (
                        <span className="text-muted-foreground"> · {d.organization}</span>
                      )}
                    </p>

                    {d.deja_accorde && (
                      <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-300">
                        Accès déjà accordé — il ne manque que le constat du
                        règlement. Tant qu&apos;il manque, l&apos;étudiant lit
                        « En attente de validation ».
                      </p>
                    )}

                    {/* Accorder l'accès à une formation payante sans voir le
                        règlement annoncé revenait à l'offrir : le montant, le
                        moyen et la référence sont ici, sous les yeux. */}
                    {d.amount != null && d.amount > 0 && (
                      <div className="mt-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px]">
                        <p className="font-semibold text-amber-700 dark:text-amber-300">
                          Règlement déclaré : {d.amount} {d.currency ?? "EUR"}
                          {d.payment_method
                            ? ` — ${MOYENS_LABEL[d.payment_method] ?? d.payment_method}`
                            : ""}
                        </p>
                        {d.payment_reference && (
                          <p className="mt-0.5 text-muted-foreground">
                            Référence : <span className="font-mono">{d.payment_reference}</span>
                          </p>
                        )}
                        <p className="mt-0.5 text-muted-foreground">
                          Vérifiez la réception sur votre compte avant d&apos;accorder
                          l&apos;accès — la plateforme n&apos;encaisse rien.
                        </p>
                      </div>
                    )}
                  </div>
                  <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Clock className="h-3.5 w-3.5" />
                    {formatDate(d.created_at)}
                  </span>
                  <div className="flex w-full gap-2 sm:w-auto">
                    <Button
                      variant="gradient"
                      size="sm"
                      disabled={busy === d.id}
                      onClick={() => decideEnrollment(d.id, "APPROVED")}
                    >
                      {busy === d.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Check className="h-4 w-4" />
                      )}
                      {d.deja_accorde ? "Constater le règlement" : "Accorder l'accès"}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy === d.id}
                      onClick={() => decideEnrollment(d.id, "REVOKED")}
                    >
                      <X className="h-4 w-4" /> Refuser
                    </Button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
