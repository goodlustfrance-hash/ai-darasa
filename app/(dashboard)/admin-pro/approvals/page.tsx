"use client";

import * as React from "react";
import { Copy, Check } from "lucide-react";
import { PageTransition } from "@/components/animations";
import { ApprovalsPanel } from "@/components/approvals-panel";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function ProApprovalsPage() {
  const [slug, setSlug] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    fetch("/api/admin/status", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setSlug(d?.session?.organization_slug ?? null))
      .catch(() => setSlug(null));
  }, []);

  return (
    <PageTransition className="mx-auto max-w-4xl space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Validation des étudiants</h1>
        <p className="mt-1 text-muted-foreground">
          Vos étudiants ne peuvent se connecter qu&apos;après votre validation. Vous choisissez
          aussi les formations auxquelles ils ont accès.
        </p>
      </div>

      {slug && (
        <Card className="glass border-primary/30">
          <CardContent className="flex flex-wrap items-center gap-3 p-5">
            <div className="min-w-0 grow basis-full sm:basis-0">
              <p className="text-sm font-medium">Code d&apos;inscription de votre organisation</p>
              <p className="text-xs text-muted-foreground">
                Communiquez-le à vos étudiants : ils le saisissent à l&apos;inscription pour que
                leur demande vous parvienne.
              </p>
            </div>
            <code className="rounded-lg border bg-secondary px-3 py-1.5 font-mono text-sm">
              {slug}
            </code>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                navigator.clipboard.writeText(slug);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
            >
              {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
              {copied ? "Copié" : "Copier"}
            </Button>
          </CardContent>
        </Card>
      )}

      <ApprovalsPanel />
    </PageTransition>
  );
}
