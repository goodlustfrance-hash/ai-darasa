"use client";

import * as React from "react";
import { PageTransition } from "@/components/animations";
import { ApiKeysPanel } from "@/components/api-keys-panel";
import { Card, CardContent } from "@/components/ui/card";
import { loadOrgKeys, loadPlatformKeys, maskKey, saveOrgKeys } from "@/lib/api-keys-store";
import type { ApiKeySet } from "@/lib/api-keys-store";
import { loadOrgs } from "@/lib/org-store";
import { getActiveOrg } from "@/lib/role";

export default function OrgApiKeysPage() {
  const [orgId, setOrgId] = React.useState("org-acme");
  const [orgName, setOrgName] = React.useState("votre organisation");
  const [keys, setKeys] = React.useState<ApiKeySet>({});
  const [platform, setPlatform] = React.useState<ApiKeySet>({});

  React.useEffect(() => {
    const id = getActiveOrg();
    setOrgId(id);
    setKeys(loadOrgKeys(id));
    setPlatform(loadPlatformKeys());
    const org = loadOrgs().find((o) => o.id === id);
    if (org) setOrgName(org.name);
  }, []);

  function handleSave(next: ApiKeySet) {
    saveOrgKeys(orgId, next);
    setKeys(next);
  }

  return (
    <PageTransition className="mx-auto max-w-4xl space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Vos clés API</h1>
        <p className="mt-1 text-muted-foreground">
          Utilisez vos propres clés pour {orgName} — vous maîtrisez la puissance de l&apos;IA,
          la qualité des voix et votre facturation
        </p>
      </div>

      <ApiKeysPanel
        title={`Clés de ${orgName}`}
        description="Ces clés priment sur celles de la plateforme pour tous vos cours."
        keys={keys}
        onSave={handleSave}
        scopeNote="Sans clé de votre part, la plateforme utilise celles du Super Admin. Avec votre propre clé Gemini, vous choisissez le modèle (rapide ou haut de gamme) et vos quotas ne sont plus partagés."
      />

      <Card className="glass border-0">
        <CardContent className="space-y-2 p-5 text-sm">
          <p className="font-medium">Clés actuellement héritées de la plateforme</p>
          <ul className="space-y-1 text-xs text-muted-foreground">
            <li>
              Gemini :{" "}
              <span className="font-mono">
                {keys.gemini
                  ? `${maskKey(keys.gemini)} (la vôtre)`
                  : platform.gemini
                    ? `${maskKey(platform.gemini)} (plateforme)`
                    : "aucune — mode démonstration"}
              </span>
            </li>
            <li>
              Modèle :{" "}
              <span className="font-mono">
                {keys.gemini_model || platform.gemini_model || "gemini-flash-latest (défaut)"}
              </span>
            </li>
          </ul>
        </CardContent>
      </Card>
    </PageTransition>
  );
}
