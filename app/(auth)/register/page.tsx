"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2, GraduationCap, ShieldCheck, Tag, UserPlus } from "lucide-react";
import { PageTransition } from "@/components/animations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import {
  CATALOGUE_DEFAUT, fetchCatalogue, formaterMontant, montant, planParId,
  type Catalogue, type Devise, type Periode,
} from "@/lib/plans";
import { cn } from "@/lib/utils";

type AccountType = "PRO_ADMIN" | "STUDENT";

interface PublicOrg {
  name: string;
  slug: string;
}

const CHAMP =
  "flex h-10 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background";

export default function RegisterPage() {
  const [accountType, setAccountType] = React.useState<AccountType>("STUDENT");
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [orgSlug, setOrgSlug] = React.useState("");
  const [orgName, setOrgName] = React.useState("");
  // Coordonnées de l'organisme — facultatives
  const [orgAddress, setOrgAddress] = React.useState("");
  const [orgCountry, setOrgCountry] = React.useState("");
  const [orgPhone, setOrgPhone] = React.useState("");
  const [orgContact, setOrgContact] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  // Organisation et formation transmises par le catalogue
  // (/register?org=slug&course=id), plus la liste publique des organisations.
  const [orgs, setOrgs] = React.useState<PublicOrg[]>([]);
  const [courseId, setCourseId] = React.useState("");
  const [courseTitle, setCourseTitle] = React.useState("");
  const [saisieLibre, setSaisieLibre] = React.useState(false);

  // Formule retenue sur la page des tarifs (/register?plan=…&period=…).
  // Elle n'était pas lue : l'organisation s'inscrivait sans plus jamais voir
  // ni le nom de sa formule ni son prix.
  const [catalogue, setCatalogue] = React.useState<Catalogue>(CATALOGUE_DEFAUT);
  const [planId, setPlanId] = React.useState("");
  const [periode, setPeriode] = React.useState<Periode>("yearly");
  const [devise, setDevise] = React.useState<Devise>("EUR");

  React.useEffect(() => {
    // `useSearchParams` imposerait une frontière Suspense au build : on lit
    // directement l'URL, ce composant étant de toute façon côté client.
    const params = new URLSearchParams(window.location.search);
    const org = (params.get("org") ?? "").trim().toLowerCase();
    const cours = (params.get("course") ?? "").trim();
    if (org) setOrgSlug(org);
    if (cours) setCourseId(cours);

    const plan = (params.get("plan") ?? "").trim();
    const per = params.get("period");
    const dev = params.get("currency");
    if (per === "monthly" || per === "yearly" || per === "lifetime") setPeriode(per);
    if (dev === "EUR" || dev === "USD" || dev === "XOF") setDevise(dev);
    if (plan || per) {
      setPlanId(plan);
      // On vient de la grille tarifaire : c'est une organisation, pas un
      // étudiant. Le formulaire s'ouvre directement du bon côté.
      setAccountType("PRO_ADMIN");
      fetchCatalogue().then(setCatalogue).catch(() => {});
    }

    fetch("/api/public/organizations")
      .then((r) => r.json())
      .then((d: { organizations?: PublicOrg[] }) => {
        const liste = d.organizations ?? [];
        setOrgs(liste);
        // Code transmis mais absent de la liste : on garde la saisie libre
        // plutôt qu'un menu déroulant qui semblerait vide.
        if (org && !liste.some((o) => o.slug === org)) setSaisieLibre(true);
      })
      .catch(() => {});

    if (cours) {
      fetch("/api/public/courses")
        .then((r) => r.json())
        .then((d: { orgs?: { courses?: { id: string; title: string }[] }[] }) => {
          for (const o of d.orgs ?? []) {
            const trouve = (o.courses ?? []).find((c) => c.id === cours);
            if (trouve) {
              setCourseTitle(trouve.title);
              return;
            }
          }
        })
        .catch(() => {});
    }
  }, []);

  const orgChoisie = orgs.find((o) => o.slug === orgSlug);

  // Formule retenue : le dernier plan sert de support à la licence à vie,
  // dont le prix ne dépend pas de la formule.
  const formule = planId ? planParId(planId, catalogue.plans) : undefined;
  const prixFormule = formule
    ? montant(formule, periode, devise, catalogue.lifetime.prix)
    : null;
  const nomFormule =
    periode === "lifetime" ? catalogue.lifetime.nom : formule?.nom ?? null;
  const rythme =
    periode === "lifetime" ? "paiement unique" : periode === "yearly" ? "par an" : "par mois";

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          password,
          account_type: accountType,
          org_slug: orgSlug,
          organization_name: orgName,
          organization_address: orgAddress,
          organization_country: orgCountry,
          organization_phone: orgPhone,
          organization_email: orgContact,
          course_id: accountType === "STUDENT" ? courseId : "",
          // La formule est enregistrée côté serveur, au prix du catalogue :
          // elle survit ainsi à l'attente de validation.
          plan: accountType === "PRO_ADMIN" ? planId : "",
          period: periode,
          currency: devise,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Inscription impossible.");
      setSuccess(data.message);
      setName("");
      setEmail("");
      setPassword("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur inattendue.");
    } finally {
      setLoading(false);
    }
  }

  if (success) {
    return (
      <PageTransition className="w-full max-w-md">
        <div className="glass-strong space-y-4 rounded-2xl p-8 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500">
            <CheckCircle2 className="h-7 w-7" />
          </span>
          <h1 className="text-xl font-bold">Demande enregistrée</h1>
          <p className="text-sm text-muted-foreground">{success}</p>

          {nomFormule && prixFormule !== null && (
            <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-left text-xs leading-relaxed">
              <p className="font-semibold">
                Formule retenue : {nomFormule} — {formaterMontant(prixFormule, devise)} {rythme}
              </p>
              <p className="mt-1 text-muted-foreground">
                Aucun paiement n&apos;est demandé pour l&apos;instant. Dès votre compte
                validé, la formule vous attend dans « Mon abonnement », où vous
                choisirez votre moyen de règlement.
              </p>
            </div>
          )}

          <Button variant="outline" className="w-full" asChild>
            <Link href="/login">Retour à la connexion</Link>
          </Button>
        </div>
      </PageTransition>
    );
  }

  return (
    <PageTransition className="w-full max-w-md">
      <div className="glass-strong rounded-2xl p-8">
        <h1 className="text-2xl font-bold tracking-tight">Créer un compte</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Chaque demande est validée avant le premier accès
        </p>

        {/* Type de compte */}
        <div className="mt-6 grid grid-cols-2 gap-2">
          {(
            [
              { key: "STUDENT", label: "Étudiant", icon: GraduationCap, hint: "Rejoindre une formation" },
              { key: "PRO_ADMIN", label: "Organisation", icon: ShieldCheck, hint: "Créer mes formations" },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setAccountType(t.key)}
              className={cn(
                "rounded-lg border p-3 text-left transition-colors",
                accountType === t.key
                  ? "border-primary bg-primary/10"
                  : "hover:bg-secondary"
              )}
            >
              <t.icon
                className={cn(
                  "mb-1 h-5 w-5",
                  accountType === t.key ? "text-primary" : "text-muted-foreground"
                )}
              />
              <span className="block text-sm font-medium">{t.label}</span>
              <span className="block text-[11px] text-muted-foreground">{t.hint}</span>
            </button>
          ))}
        </div>

        <form onSubmit={onSubmit} className="mt-5 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">Nom complet</Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="John Smith"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="vous@entreprise.fr"
              required
            />
          </div>

          {accountType === "STUDENT" ? (
            <div className="space-y-2">
              <Label htmlFor="org">
                Votre organisme de formation{" "}
                <span className="font-normal text-muted-foreground">(facultatif)</span>
              </Label>

              {/* Le code était réclamé à des personnes qui ne l'avaient pas
                  encore : on propose la liste des organismes actifs, et le
                  code se remplit tout seul. La saisie libre reste possible
                  pour un code transmis directement par un formateur.
                  Le champ n'est plus obligatoire : quelqu'un qui découvre la
                  plateforme sans passer par une formation ne connaît aucun
                  organisme, et se retrouvait bloqué au premier écran. */}
              {orgs.length > 0 && !saisieLibre ? (
                <>
                  <select
                    id="org"
                    value={orgSlug}
                    onChange={(e) => setOrgSlug(e.target.value)}
                    className={CHAMP}
                  >
                    <option value="">Je ne sais pas encore</option>
                    {orgs.map((o) => (
                      <option key={o.slug} value={o.slug}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    {orgSlug ? (
                      <>
                        Code d&apos;inscription :{" "}
                        <code className="rounded bg-secondary px-1 py-0.5 font-mono">{orgSlug}</code>
                        {" — "}il vous sera rappelé par email. Votre compte sera validé
                        par le formateur de cet organisme.
                      </>
                    ) : (
                      <>
                        Sans organisme, votre compte est validé par l&apos;équipe AI
                        Darasa : vous pourrez ensuite demander l&apos;accès aux
                        formations du catalogue.{" "}
                        <button
                          type="button"
                          onClick={() => setSaisieLibre(true)}
                          className="font-medium text-primary hover:underline"
                        >
                          J&apos;ai un code
                        </button>
                      </>
                    )}
                  </p>
                </>
              ) : (
                <>
                  <Input
                    id="org"
                    value={orgSlug}
                    onChange={(e) => setOrgSlug(e.target.value.trim().toLowerCase())}
                    placeholder="acme-formation"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Code fourni par votre formateur — laissez vide si vous n&apos;en
                    avez pas.
                    {orgs.length > 0 && (
                      <>
                        {" "}
                        <button
                          type="button"
                          onClick={() => setSaisieLibre(false)}
                          className="font-medium text-primary hover:underline"
                        >
                          Choisir dans la liste
                        </button>
                      </>
                    )}
                  </p>
                </>
              )}

              {courseTitle && (
                <p className="rounded-lg border border-primary/30 bg-primary/5 p-2.5 text-[11px] leading-relaxed">
                  Formation demandée : <span className="font-semibold">{courseTitle}</span>
                  {orgChoisie && <> — {orgChoisie.name}</>}
                  <br />
                  Votre demande d&apos;accès partira automatiquement avec votre inscription.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="orgname">Nom de votre organisation</Label>
              <Input
                id="orgname"
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="Acme Formation"
                required
              />
              <p className="text-[11px] text-muted-foreground">
                Votre compte et votre organisation seront validés par le Super Admin.
              </p>

              {/* Adresse et pays sont exigés : une organisation qui facture
                  et délivre des attestations doit être localisable. Le reste
                  reste au choix, mais l'email de contact évite qu'elle
                  devienne injoignable si son administrateur s'en va. */}
              <div className="space-y-1.5 pt-1">
                <Label htmlFor="orgaddress">Adresse</Label>
                <Input
                  id="orgaddress"
                  value={orgAddress}
                  onChange={(e) => setOrgAddress(e.target.value)}
                  placeholder="12 rue des Écoles, 75005 Paris"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="orgcountry">Pays</Label>
                <Input
                  id="orgcountry"
                  value={orgCountry}
                  onChange={(e) => setOrgCountry(e.target.value)}
                  placeholder="France"
                  required
                />
              </div>

              <details className="rounded-lg border p-3">
                <summary className="cursor-pointer text-xs font-medium">
                  Téléphone et email de contact{" "}
                  <span className="font-normal text-muted-foreground">(facultatif)</span>
                </summary>
                <div className="mt-3 space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="orgphone" className="text-xs">Téléphone</Label>
                    <Input
                      id="orgphone"
                      type="tel"
                      value={orgPhone}
                      onChange={(e) => setOrgPhone(e.target.value)}
                      placeholder="+33 1 23 45 67 89"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="orgcontact" className="text-xs">Email de contact</Label>
                    <Input
                      id="orgcontact"
                      type="email"
                      value={orgContact}
                      onChange={(e) => setOrgContact(e.target.value)}
                      placeholder="contact@votre-organisme.fr"
                    />
                    <p className="text-[11px] leading-relaxed text-muted-foreground">
                      Les demandes d&apos;inscription de vos étudiants y seront aussi
                      envoyées.
                    </p>
                  </div>
                </div>
              </details>

              {/* Une organisation s'inscrivait sans jamais croiser un prix :
                  ni la formule choisie sur la grille tarifaire, ni le lien
                  pour aller la consulter. */}
              {nomFormule && prixFormule !== null ? (
                <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-primary">
                    <Tag className="h-3 w-3" /> Formule retenue
                  </p>
                  <p className="mt-1 text-sm font-semibold">{nomFormule}</p>
                  <p className="text-sm">
                    {formaterMontant(prixFormule, devise)}{" "}
                    <span className="text-muted-foreground">{rythme}</span>
                  </p>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                    Rien n&apos;est prélevé aujourd&apos;hui : vous réglerez depuis
                    votre espace, une fois le compte validé.{" "}
                    <Link href="/tarifs" className="font-medium text-primary hover:underline">
                      Changer de formule
                    </Link>
                  </p>
                </div>
              ) : (
                <p className="rounded-lg border border-dashed p-3 text-[11px] leading-relaxed text-muted-foreground">
                  L&apos;accès à la plateforme est payant pour les organisations —
                  vos étudiants, eux, restent gratuits.{" "}
                  <Link href="/tarifs" className="font-medium text-primary hover:underline">
                    Voir les tarifs
                  </Link>
                  . Vous pourrez aussi choisir votre formule après validation.
                </p>
              )}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="password">Mot de passe</Label>
            <PasswordInput
              id="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="10 caractères minimum"
              required
            />
            <p className="text-[11px] text-muted-foreground">
              Au moins 10 caractères, une majuscule, une minuscule et un chiffre.
            </p>
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}

          <Button type="submit" variant="gradient" className="w-full" disabled={loading}>
            <UserPlus className="h-4 w-4" />
            {loading ? "Envoi…" : "Envoyer ma demande"}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          Déjà un compte ?{" "}
          <Link href="/login" className="font-medium text-primary hover:underline">
            Se connecter
          </Link>
        </p>
      </div>
    </PageTransition>
  );
}
