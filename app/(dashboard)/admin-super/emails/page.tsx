"use client";

import * as React from "react";
import { AlertTriangle, CheckCircle2, Loader2, Mail, RefreshCw, XCircle } from "lucide-react";
import { PageTransition } from "@/components/animations";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

// ============================================================
// Journal des emails.
//
// Répond à une seule question, mais celle qui revenait sans réponse :
// ce message est-il parti, et à qui ?
// ============================================================

interface Envoi {
  id: string;
  resultat: "envoye" | "echec" | "non-configure" | string;
  destinataire: string;
  sujet: string;
  erreur: string | null;
  reponse: string | null;
  date: string;
}

const ETATS: Record<
  string,
  { label: string; variant: "success" | "destructive" | "warning"; Icone: React.ElementType }
> = {
  envoye: { label: "Remis au serveur", variant: "success", Icone: CheckCircle2 },
  echec: { label: "Échec", variant: "destructive", Icone: XCircle },
  "non-configure": { label: "SMTP absent", variant: "warning", Icone: AlertTriangle },
};

export default function JournalEmailsPage() {
  const [envois, setEnvois] = React.useState<Envoi[]>([]);
  const [chargement, setChargement] = React.useState(true);
  const [erreur, setErreur] = React.useState<string | null>(null);

  const charger = React.useCallback(async () => {
    setChargement(true);
    setErreur(null);
    try {
      const res = await fetch("/api/admin/super/emails", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Chargement impossible.");
      setEnvois(data.envois ?? []);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Erreur inattendue.");
    } finally {
      setChargement(false);
    }
  }, []);

  React.useEffect(() => {
    charger();
  }, [charger]);

  const echecs = envois.filter((e) => e.resultat !== "envoye").length;

  return (
    <PageTransition className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Journal des emails</h1>
          <p className="mt-1 text-muted-foreground">
            Les 200 dernières tentatives d&apos;envoi, avec leur destinataire et leur
            résultat.
          </p>
        </div>
        <Button variant="outline" onClick={charger} disabled={chargement}>
          {chargement ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
          Actualiser
        </Button>
      </div>

      {/* Ce que le journal prouve — et ce qu'il ne prouve pas. Sans cette
          précision, « Remis au serveur » se lirait comme « arrivé », et une
          enquête repartirait du mauvais pied. */}
      <Card className="border-amber-500/40 bg-amber-500/10">
        <CardContent className="flex items-start gap-3 p-4 text-sm">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <p className="text-amber-800 dark:text-amber-200">
            <strong>Remis au serveur</strong> signifie que le serveur d&apos;envoi a
            accepté le message pour cette adresse — pas qu&apos;il est arrivé dans la
            boîte de réception. Un message accepté puis classé en indésirables
            apparaît ici comme envoyé : c&apos;est alors du côté du destinataire
            qu&apos;il faut chercher.
          </p>
        </CardContent>
      </Card>

      {erreur && (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="p-4 text-sm text-destructive">{erreur}</CardContent>
        </Card>
      )}

      <Card className="glass border-0">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5 text-primary" />
            Envois
            {envois.length > 0 && <Badge variant="secondary">{envois.length}</Badge>}
            {echecs > 0 && <Badge variant="destructive">{echecs} en échec</Badge>}
          </CardTitle>
          <CardDescription>
            Du plus récent au plus ancien. Un même message adressé à plusieurs
            personnes apparaît une fois par destinataire.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {chargement && envois.length === 0 ? (
            <p className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Chargement…
            </p>
          ) : envois.length === 0 ? (
            <p className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
              Aucun envoi enregistré. Le journal ne remonte pas dans le passé : il
              se remplit à partir des messages envoyés après sa mise en service.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b text-left text-xs uppercase tracking-wider text-muted-foreground">
                    <th className="px-2 py-2 font-medium">Date</th>
                    <th className="px-2 py-2 font-medium">Destinataire</th>
                    <th className="px-2 py-2 font-medium">Objet</th>
                    <th className="px-2 py-2 font-medium">Résultat</th>
                  </tr>
                </thead>
                <tbody>
                  {envois.map((e) => {
                    const etat = ETATS[e.resultat] ?? {
                      label: e.resultat,
                      variant: "warning" as const,
                      Icone: AlertTriangle,
                    };
                    return (
                      <tr key={e.id} className="border-b last:border-0 align-top">
                        <td className="whitespace-nowrap px-2 py-3 text-xs tabular-nums text-muted-foreground">
                          {new Date(e.date).toLocaleString("fr-FR", {
                            dateStyle: "short",
                            timeStyle: "short",
                          })}
                        </td>
                        <td className="px-2 py-3">
                          <span className="break-all font-medium">{e.destinataire}</span>
                        </td>
                        <td className="px-2 py-3 text-muted-foreground">{e.sujet}</td>
                        <td className="px-2 py-3">
                          <Badge variant={etat.variant} className="gap-1">
                            <etat.Icone className="h-3 w-3" />
                            {etat.label}
                          </Badge>
                          {e.erreur && (
                            <p className="mt-1 max-w-xs break-words text-xs text-destructive">
                              {e.erreur}
                            </p>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </PageTransition>
  );
}
