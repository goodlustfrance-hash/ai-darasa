"use client";

import { PageTransition } from "@/components/animations";
import { ApprovalsPanel } from "@/components/approvals-panel";

export default function SuperAdminApprovalsPage() {
  return (
    <PageTransition className="mx-auto max-w-4xl space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Validation des comptes</h1>
        <p className="mt-1 text-muted-foreground">
          Aucun client PRO ne peut se connecter avant votre validation. Vous choisissez
          également les droits accordés à chacun.
        </p>
      </div>
      <ApprovalsPanel />
    </PageTransition>
  );
}
