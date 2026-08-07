"use client";

import * as React from "react";
import { CheckCircle2, Database, Key, RefreshCw, ShieldCheck, XCircle } from "lucide-react";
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
}

export default function ApiKeysPage() {
  const [status, setStatus] = React.useState<AdminStatus | null>(null);
  const [loading, setLoading] = React.useState(true);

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
              <div className="min-w-0 flex-1">
                <p className="font-medium">{s.name}</p>
                <p className="text-xs text-muted-foreground">{s.detail}</p>
              </div>
              <Badge variant={s.ok ? "success" : "warning"}>
                {s.ok ? "Actif" : "À configurer"}
              </Badge>
            </div>
          ))}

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
