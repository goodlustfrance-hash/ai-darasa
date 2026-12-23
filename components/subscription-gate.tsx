"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CreditCard, Lock, MessagesSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useServerRole } from "@/lib/role";

// ============================================================
// Les outils PRO derrière l'abonnement.
//
// Une organisation validée disposait de tout — Course Builder, marque
// blanche, exports — que son abonnement ait été activé ou non. La
// souscription ne changeait donc rien à ce qu'elle pouvait faire, et le
// Super Admin n'avait aucun moyen de retenir l'accès en attendant le
// paiement.
//
// La messagerie reste accessible aux formateurs sans abonnement actif.
// Son API contrôle le compte, l'organisme et l'inscription à chaque requête.
// ============================================================

/** Écrans qu'une organisation sans abonnement doit garder. */
const TOUJOURS_OUVERT = ["/admin-pro/abonnement", "/admin-pro/paiements", "/settings"];

export function SubscriptionGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const role = useServerRole();
  // `null` tant qu'on ne sait pas : on n'affiche surtout pas le verrou
  // pendant le chargement, sinon chaque navigation clignoterait.
  const [abonne, setAbonne] = React.useState<boolean | null>(null);
  const [enAttente, setEnAttente] = React.useState(false);

  React.useEffect(() => {
    if (role !== "PRO_ADMIN") return;
    let annule = false;
    fetch("/api/admin/subscription", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (annule) return;
        setAbonne(Boolean(d?.subscription));
        setEnAttente(Boolean(d?.pending));
      })
      .catch(() => {
        // Base injoignable : on n'enferme personne sur une panne.
        if (!annule) setAbonne(true);
      });
    return () => {
      annule = true;
    };
  }, [role]);

  const ouvert =
    role !== "PRO_ADMIN" ||
    abonne !== false ||
    pathname === "/admin-pro/messages" ||
    TOUJOURS_OUVERT.some((p) => pathname.startsWith(p));

  if (ouvert) return <>{children}</>;

  return (
    <div className="mx-auto max-w-2xl px-4 py-16">
      <Card className="glass border-primary/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Lock className="h-5 w-5 text-primary" />
            {enAttente ? "Abonnement en cours de validation" : "Abonnement requis"}
          </CardTitle>
          <CardDescription>
            {enAttente
              ? "Votre demande est enregistrée. L'accès s'ouvre dès que nous avons constaté votre règlement."
              : "Les outils de création restent fermés tant qu'aucune formule n'est active pour votre organisation."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Vos formations et vos étudiants déjà enregistrés ne sont pas touchés :
            rien n&apos;est supprimé, ils vous attendent.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild variant="outline">
              <Link href="/admin-pro/messages">
                <MessagesSquare className="h-4 w-4" />
                Messagerie
              </Link>
            </Button>
            <Button asChild variant="gradient">
              <Link href="/admin-pro/abonnement">
                <CreditCard className="h-4 w-4" />
                {enAttente ? "Voir ma demande" : "Choisir ma formule"}
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/tarifs">Consulter les tarifs</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
