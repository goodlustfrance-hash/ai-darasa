"use client";

import * as React from "react";
import { CheckCircle2, ExternalLink, Key, RefreshCw, XCircle } from "lucide-react";
import { PageTransition } from "@/components/animations";
import { ApiKeysPanel } from "@/components/api-keys-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { loadPlatformKeys, savePlatformKeys } from "@/lib/api-keys-store";
import type { ApiKeySet } from "@/lib/api-keys-store";

interface AdminStatus {
  gemini: { configured: boolean; preview: string | null; model: string };
  supabase: { configured: boolean };
  tts: { configured: boolean };
}

export default function ApiKeysPage() {
  const [status, setStatus] = React.useState<AdminStatus | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [keys, setKeys] = React.useState<ApiKeySet>({});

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
    setKeys(loadPlatformKeys());
  }, [load]);

  function handleSave(next: ApiKeySet) {
    savePlatformKeys(next);
    setKeys(next);
  }

  const services = status
    ? [
        {
          name: "Google Gemini (serveur)",
          env: "GEMINI_API_KEY",
          ok: status.gemini.configured,
          detail: status.gemini.configured
            ? `Clé ${status.gemini.preview} · modèle : ${status.gemini.model}`
            : "Aucune clé dans .env — utilisez le panneau ci-dessous",
          action: { label: "Console", href: "https://aistudio.google.com/apikey" },
        },
        {
          name: "Supabase (base de données)",
          env: "NEXT_PUBLIC_SUPABASE_URL / ANON_KEY",
          ok: status.supabase.configured,
          detail: status.supabase.configured
            ? "Projet connecté"
            : "Non configuré — données en localStorage (mode démo)",
          action: { label: "Console", href: "https://supabase.com/dashboard" },
        },
        {
          name: "Edge-TTS — 14 voix neurales",
          env: "— (gratuit, sans clé)",
          ok: status.tts.configured,
          detail: "Français (France, Québec, Suisse, Belgique) et anglais (US, UK, Australie)",
          action: null,
        },
      ]
    : [];

  return (
    <PageTransition className="mx-auto max-w-4xl space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Clés API de la plateforme</h1>
          <p className="mt-1 text-muted-foreground">
            Clés utilisées par défaut pour toutes les organisations
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"} /> Actualiser
        </Button>
      </div>

      <ApiKeysPanel
        title="Vos clés — niveau plateforme"
        description="Elles s'appliquent à tous les clients PRO qui n'ont pas défini les leurs."
        keys={keys}
        onSave={handleSave}
        scopeNote="Ces clés sont conservées dans votre navigateur (mode démonstration) et transmises au serveur uniquement au moment d'un appel IA. En production, stockez-les chiffrées côté Supabase pour qu'elles ne transitent jamais par le navigateur."
      />

      <Card className="glass border-0">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Key className="h-5 w-5 text-primary" /> Services du serveur (.env)
          </CardTitle>
          <CardDescription>
            État réel de la configuration côté serveur. Après modification du fichier{" "}
            <code className="rounded bg-secondary px-1.5 py-0.5">.env</code>, redémarrez avec{" "}
            <code className="rounded bg-secondary px-1.5 py-0.5">npm run dev</code>.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {loading && !status && (
            <p className="p-4 text-sm text-muted-foreground">Vérification…</p>
          )}
          {services.map((s) => (
            <div key={s.name} className="flex flex-wrap items-center gap-3 rounded-lg border p-4">
              {s.ok ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
              ) : (
                <XCircle className="h-5 w-5 shrink-0 text-amber-500" />
              )}
              <div className="min-w-0 flex-1">
                <p className="font-medium">{s.name}</p>
                <p className="text-xs text-muted-foreground">
                  <span className="font-mono">{s.env}</span> · {s.detail}
                </p>
              </div>
              <Badge variant={s.ok ? "success" : "warning"}>
                {s.ok ? "Connecté" : "À configurer"}
              </Badge>
              {s.action && (
                <Button variant="outline" size="sm" asChild>
                  <a href={s.action.href} target="_blank" rel="noopener noreferrer">
                    {s.action.label} <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </Button>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </PageTransition>
  );
}
