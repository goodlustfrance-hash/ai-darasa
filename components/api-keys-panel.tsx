"use client";

import * as React from "react";
import { Check, Eye, EyeOff, ExternalLink, KeyRound, Loader2, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ApiKeySet } from "@/lib/api-keys-store";
import { maskKey } from "@/lib/api-keys-store";

// ============================================================
// Saisie des clés API — partagée par le Super Admin (plateforme)
// et l'Admin PRO (organisation).
// ============================================================

interface FieldDef {
  key: keyof ApiKeySet;
  label: string;
  placeholder: string;
  href?: string;
  hint: string;
  testable?: boolean;
}

const FIELDS: FieldDef[] = [
  // ---- Génération de cours (texte) ----
  {
    key: "anthropic",
    label: "Anthropic Claude — génération de cours",
    placeholder: "sk-ant-…",
    href: "https://console.anthropic.com/settings/keys",
    hint: "Recommandé : modèles Claude Opus / Sonnet, très bons en structuration de cours.",
    testable: true,
  },
  {
    key: "gemini",
    label: "Google Gemini — génération de cours",
    placeholder: "AIza…",
    href: "https://aistudio.google.com/apikey",
    hint: "Gratuit jusqu'à une certaine limite. Modèle rapide et multimodal.",
    testable: true,
  },
  {
    key: "gemini_model",
    label: "Modèle Gemini (optionnel)",
    placeholder: "gemini-pro-latest",
    hint: "Laissez vide pour le modèle rapide par défaut.",
  },
  {
    key: "openai",
    label: "OpenAI (GPT-4o) — génération de cours",
    placeholder: "sk-…",
    href: "https://platform.openai.com/api-keys",
    hint: "GPT-4o ou GPT-4o-mini selon votre plan.",
    testable: true,
  },
  {
    key: "groq",
    label: "Groq — Llama ultra-rapide (optionnel)",
    placeholder: "gsk_…",
    href: "https://console.groq.com/keys",
    hint: "Gratuit. Inférence très rapide via Llama 3.3 70B. Idéal pour les tests et prototypes.",
    testable: true,
  },
  {
    key: "mistral",
    label: "Mistral AI — génération de cours (optionnel)",
    placeholder: "Clé Mistral",
    href: "https://console.mistral.ai/api-keys/",
    hint: "Modèles Mistral Large ou Small. Bon rapport qualité/prix.",
    testable: true,
  },
  {
    key: "deepseek",
    label: "DeepSeek — génération de cours (optionnel)",
    placeholder: "sk-…",
    href: "https://platform.deepseek.com/api_keys",
    hint: "Modèle deepseek-chat, très performant et peu coûteux.",
    testable: true,
  },
  // ---- Médias & voix ----
  {
    key: "kie",
    label: "kie.ai — images et vidéos IA (optionnel)",
    placeholder: "Clé kie.ai",
    href: "https://kie.ai/api-key",
    hint: "Génération d'images et de vidéos premium pour enrichir vos cours.",
  },
  {
    key: "elevenlabs",
    label: "ElevenLabs — voix ultra-réalistes (optionnel)",
    placeholder: "Clé ElevenLabs",
    href: "https://elevenlabs.io/app/settings/api-keys",
    hint: "Sans clé, les voix neurales Edge-TTS (gratuites) sont utilisées.",
  },
];

export function ApiKeysPanel({
  title,
  description,
  keys,
  onSave,
  scopeNote,
}: {
  title: string;
  description: string;
  keys: ApiKeySet;
  onSave: (keys: ApiKeySet) => void;
  scopeNote?: string;
}) {
  const [draft, setDraft] = React.useState<ApiKeySet>(keys);
  const [visible, setVisible] = React.useState<Record<string, boolean>>({});
  const [saved, setSaved] = React.useState(false);
  const [testing, setTesting] = React.useState(false);
  const [testResult, setTestResult] = React.useState<string | null>(null);

  React.useEffect(() => setDraft(keys), [keys]);

  function commit(next: ApiKeySet) {
    setDraft(next);
    onSave(next);
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
  }

  async function testGemini() {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/admin/test-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "gemini", api_key: draft.gemini }),
      });
      const data = await res.json();
      setTestResult(
        data.ok
          ? `✓ Clé valide — ${data.models} modèles disponibles`
          : `✗ ${data.error ?? "Clé refusée"}`
      );
    } catch {
      setTestResult("✗ Impossible de joindre le serveur");
    } finally {
      setTesting(false);
    }
  }

  return (
    <Card className="glass border-0">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-primary" /> {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {scopeNote && (
          <p className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs text-muted-foreground">
            {scopeNote}
          </p>
        )}

        {FIELDS.map((f) => {
          const value = draft[f.key] ?? "";
          const isSecret = f.key !== "gemini_model";
          const show = visible[f.key as string];
          return (
            <div key={f.key} className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Label className="flex-1">{f.label}</Label>
                {isSecret && keys[f.key] && (
                  <Badge variant="success" className="font-mono text-[10px]">
                    {maskKey(keys[f.key])}
                  </Badge>
                )}
                {f.href && (
                  <a
                    href={f.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                  >
                    Obtenir une clé <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
              <div className="flex gap-2">
                <Input
                  type={isSecret && !show ? "password" : "text"}
                  value={value}
                  onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
                  onBlur={() => commit(draft)}
                  placeholder={f.placeholder}
                  className="font-mono text-xs"
                />
                {isSecret && (
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label={show ? "Masquer" : "Afficher"}
                    onClick={() =>
                      setVisible((v) => ({ ...v, [f.key as string]: !v[f.key as string] }))
                    }
                  >
                    {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </Button>
                )}
                {value && (
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label="Effacer"
                    onClick={() => commit({ ...draft, [f.key]: "" })}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground">{f.hint}</p>

              {f.testable && (
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!draft.gemini || testing}
                    onClick={testGemini}
                  >
                    {testing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Check className="h-3.5 w-3.5" />
                    )}
                    Tester la clé
                  </Button>
                  {testResult && (
                    <span
                      className={
                        testResult.startsWith("✓")
                          ? "text-xs text-emerald-500"
                          : "text-xs text-destructive"
                      }
                    >
                      {testResult}
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {saved && (
          <p className="flex items-center gap-1.5 text-xs text-emerald-500">
            <Check className="h-3.5 w-3.5" /> Enregistré
          </p>
        )}
      </CardContent>
    </Card>
  );
}
