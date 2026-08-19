"use client";

import * as React from "react";
import { CheckCircle2, Database, Key, Mail, RefreshCw, Send, ShieldCheck, XCircle } from "lucide-react";
import { PageTransition } from "@/components/animations";
import { ServerApiKeysPanel } from "@/components/server-api-keys-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface AdminStatus {
  database: { configured: boolean; provider: string };
  encryption: { configured: boolean };
  providers: Record<string, { configured: boolean; source: string; model?: string }>;
  tts: { configured: boolean; engine: string };
  email?: { configured: boolean; host: string | null; user: string | null; port: string };
}

interface TestEmailResult {
  ok: boolean;
  etape?: string;
  error?: string;
  code?: string | null;
  indice?: string;
  destinataire?: string;
}

export default function ApiKeysPage() {
  const [status, setStatus] = React.useState<AdminStatus | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [testing, setTesting] = React.useState(false);
  const [testResult, setTestResult] = React.useState<TestEmailResult | null>(null);

  async function sendTestEmail() {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/admin/test-email", { method: "POST" });
      setTestResult(await res.json());
    } catch (e) {
      setTestResult({
        ok: false,
        etape: "réseau",
        error: e instanceof Error ? e.message : "Requête impossible",
      });
    } finally {
      setTesting(false);
    }
  }

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/status", { cache: "no-store" });
      setStatus(await res.json());
    } catch {
      setStatus(null);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  // Repli sûr : si le serveur ne répond pas, on n'essaie pas de lire ses champs
  const infra = status
    ? [
        {
          name: "Base de données",
          detail: status.database.configured
            ? `${status.database.provider} — connectée`
            : "Non configurée : données en localStorage (mode démonstration)",
          ok: status.database.configured,
          icon: Database,
        },
        {
          name: "Chiffrement des secrets",
          detail: status.encryption.configured
            ? "ENCRYPTION_KEY présente — les clés API sont chiffrées au repos"
            : "ENCRYPTION_KEY manquante : impossible d'enregistrer des clés",
          ok: status.encryption.configured,
          icon: ShieldCheck,
        },
        {
          name: "Voix off",
          detail: status.tts.engine,
          ok: status.tts.configured,
          icon: Key,
        },
        {
          name: "Envoi d'emails",
          detail: status.email?.configured
            ? `${status.email.host} — expéditeur ${status.email.user}`
            : "SMTP non configuré : aucune notification de validation ne part",
          ok: Boolean(status.email?.configured),
          icon: Mail,
        },
      ]
    : [];

  const envProviders = status
    ? Object.entries(status.providers).filter(([, v]) => v.configured)
    : [];

  return (
    <PageTransition className="mx-auto max-w-4xl space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Clés API de la plateforme</h1>
          <p className="mt-1 text-muted-foreground">
            Utilisées par défaut pour toutes les organisations qui n&apos;ont pas les leurs
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"} /> Actualiser
        </Button>
      </div>

      <ServerApiKeysPanel
        scope="platform"
        title="Clés de la plateforme"
        description="Elles s'appliquent à tous les clients PRO qui n'ont pas défini les leurs."
      />

      <Card className="glass border-0">
        <CardHeader>
          <CardTitle>Infrastructure</CardTitle>
          <CardDescription>
            État réel du serveur. Après modification du fichier{" "}
            <code className="rounded bg-secondary px-1.5 py-0.5">.env</code>, redémarrez avec{" "}
            <code className="rounded bg-secondary px-1.5 py-0.5">npm run dev</code>.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {loading && !status && (
            <p className="p-4 text-sm text-muted-foreground">Vérification…</p>
          )}
          {!loading && !status && (
            <p className="p-4 text-sm text-destructive">
              Serveur injoignable. Vérifiez que <code>npm run dev</code> tourne.
            </p>
          )}
          {infra.map((s) => (
            <div key={s.name} className="flex flex-wrap items-center gap-3 rounded-lg border p-4">
              {s.ok ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
              ) : (
                <XCircle className="h-5 w-5 shrink-0 text-amber-500" />
              )}
              <div className="min-w-0 grow basis-full sm:basis-0">
                <p className="font-medium">{s.name}</p>
                <p className="text-xs text-muted-foreground">{s.detail}</p>
              </div>
              <Badge variant={s.ok ? "success" : "warning"}>
                {s.ok ? "Actif" : "À configurer"}
              </Badge>
            </div>
          ))}

          {/* Un SMTP « configuré » n'est pas un SMTP qui fonctionne : les
              identifiants peuvent être acceptés depuis un poste personnel et
              refusés depuis les serveurs Vercel. Seul un envoi réel tranche. */}
          {status?.email?.configured && (
            <div className="rounded-lg border border-dashed p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium">Vérifier l&apos;envoi réel</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Envoie un message de test à votre adresse, par le chemin
                    exact qu&apos;empruntent les notifications de validation.
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={sendTestEmail} disabled={testing}>
                  <Send className={testing ? "h-4 w-4 animate-pulse" : "h-4 w-4"} />
                  {testing ? "Envoi…" : "Envoyer un test"}
                </Button>
              </div>

              {testResult && (
                <div
                  className={
                    testResult.ok
                      ? "mt-3 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800"
                      : "mt-3 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
                  }
                >
                  {testResult.ok ? (
                    <p>✓ Message envoyé à {testResult.destinataire}.</p>
                  ) : (
                    <p>
                      ✗ Échec à l&apos;étape « {testResult.etape} »
                      {testResult.code ? ` (${testResult.code})` : ""} : {testResult.error}
                    </p>
                  )}
                  {testResult.indice && (
                    <p className="mt-1.5 text-xs opacity-80">{testResult.indice}</p>
                  )}
                </div>
              )}
            </div>
          )}

          {envProviders.length > 0 && (
            <div className="rounded-lg border border-dashed p-4">
              <p className="text-sm font-medium">Clés présentes dans le fichier .env</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Elles servent de dernier repli, après les clés enregistrées ci-dessus.
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {envProviders.map(([name, v]) => (
                  <Badge key={name} variant="secondary" className="font-mono text-[10px]">
                    {name}
                    {v.model ? ` · ${v.model}` : ""}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </PageTransition>
  );
}
