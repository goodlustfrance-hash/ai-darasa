"use client";

import * as React from "react";
import { PageTransition } from "@/components/animations";
import { ServerApiKeysPanel } from "@/components/server-api-keys-panel";
import { Card, CardContent } from "@/components/ui/card";

export default function OrgApiKeysPage() {
  const [orgName, setOrgName] = React.useState<string | null>(null);

  React.useEffect(() => {
    fetch("/api/admin/status", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setOrgName(d?.session?.organization ?? null))
      .catch(() => setOrgName(null));
  }, []);

  return (
    <PageTransition className="mx-auto max-w-4xl space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Vos clés API</h1>
        <p className="mt-1 text-muted-foreground">
          Utilisez vos propres clés{orgName ? ` pour ${orgName}` : ""} — vous maîtrisez la
          puissance de l&apos;IA, la qualité des voix et votre facturation
        </p>
      </div>

      <ServerApiKeysPanel
        scope="organization"
        title={orgName ? `Clés de ${orgName}` : "Clés de votre organisation"}
        description="Ces clés priment sur celles de la plateforme pour tous vos cours."
      />

      <Card className="glass border-0">
        <CardContent className="space-y-2 p-5 text-sm">
          <p className="font-medium">Comment sont choisies les clés</p>
          <ol className="list-decimal space-y-1 pl-5 text-xs text-muted-foreground">
            <li>Vos clés ci-dessus, si vous en avez enregistré</li>
            <li>Sinon, les clés définies par le Super Admin pour la plateforme</li>
            <li>Sinon, les variables d&apos;environnement du serveur</li>
            <li>Sinon, la génération tourne en mode démonstration</li>
          </ol>
        </CardContent>
      </Card>
    </PageTransition>
  );
}
