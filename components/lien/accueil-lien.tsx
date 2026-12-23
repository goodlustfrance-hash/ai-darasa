"use client";

import * as React from "react";
import Link from "next/link";
import { Award, ClipboardCheck, Eye, LineChart, LogIn, PlayCircle } from "lucide-react";
import { Embleme } from "@/components/landing/logo-anime";
import { LanguageToggle } from "@/components/language-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { cheminConnexionPuisLien } from "@/lib/lien-court";
import { clearLocalSession, setActiveOrg, setRole } from "@/lib/role";
import "@/components/landing/darasa.css";
import "@/components/landing/studio.css";

// ============================================================
// Ce que voit l'apprenant en ouvrant le lien que son formateur lui a envoyé.
//
// Un seul écran, une seule question : « qui êtes-vous ? ». Le formateur a
// déjà donné son accord en envoyant le lien — il n'y a donc ni code
// d'organisme à connaître, ni validation à attendre. Le nom sert au
// certificat, l'adresse et le mot de passe à retrouver sa progression un
// autre jour ou sur un autre appareil.
//
// Même coque que les pages de connexion : c'est leur suite immédiate.
// ============================================================

export type EtatAccueil =
  /** Personne de connecté : on ouvre un compte. */
  | "anonyme"
  /** Apprenant connecté, pas encore inscrit : un bouton suffit. */
  | "connecte"
  /** Le formateur lui a retiré l'accès. */
  | "retiree"
  /** Compte formateur d'un autre organisme : rien à suivre ici. */
  | "formateur"
  /**
   * Le formateur de la formation ouvre son propre lien : il voit la page de
   * ses apprenants, inerte, et un mot qui le lui dit.
   */
  | "apercu";

export function AccueilLien({
  code,
  etat,
  titre,
  organisme,
  description,
  couverture,
  nom,
  coursId,
  publiee = true,
}: {
  code: string;
  etat: EtatAccueil;
  titre: string;
  organisme?: string | null;
  description?: string | null;
  couverture?: string | null;
  /** Nom du compte connecté. */
  nom?: string | null;
  /** Aperçu du formateur : la formation qu'il peut relire. */
  coursId?: string;
  /** Aperçu du formateur : la formation est-elle ouverte à ses apprenants ? */
  publiee?: boolean;
}) {
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [erreur, setErreur] = React.useState<string | null>(null);
  const [compteExistant, setCompteExistant] = React.useState(false);
  const [envoi, setEnvoi] = React.useState(false);

  // Le fond du document, comme sur les pages de connexion : sans cela chaque
  // rebond de défilement laisse voir une autre couleur.
  React.useEffect(() => {
    const html = document.documentElement;
    const { body } = document;
    const avant = { html: html.style.backgroundColor, body: body.style.backgroundColor };
    html.style.backgroundColor = "#f8f6f0";
    body.style.backgroundColor = "#f8f6f0";
    return () => {
      html.style.backgroundColor = avant.html;
      body.style.backgroundColor = avant.body;
    };
  }, []);

  /** Le formateur regarde la page de ses apprenants : rien ne s'y envoie. */
  const apercu = etat === "apercu";

  async function rejoindre(e?: React.FormEvent) {
    e?.preventDefault();
    if (envoi || apercu) return;
    setErreur(null);
    setCompteExistant(false);
    setEnvoi(true);
    try {
      const res = await fetch(`/api/liens/${encodeURIComponent(code)}/rejoindre`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(etat === "anonyme" ? { name, email, password } : {}),
      });
      const d = (await res.json().catch(() => ({}))) as {
        redirect?: string;
        error?: string;
        compte_existant?: boolean;
        user?: { role?: string; orgId?: string | null };
      };
      if (!res.ok || !d.redirect) {
        setCompteExistant(Boolean(d.compte_existant));
        throw new Error(d.error ?? "L'inscription n'a pas abouti. Réessayez.");
      }
      // Même ménage qu'à la connexion : ce que le navigateur gardait d'un
      // compte précédent ne doit pas habiller celui-ci.
      clearLocalSession();
      setRole("STUDENT");
      if (d.user?.orgId) setActiveOrg(d.user.orgId);
      // Navigation complète : les caches de session vivent en mémoire.
      window.location.assign(d.redirect);
    } catch (err) {
      setErreur(err instanceof Error ? err.message : "L'inscription n'a pas abouti. Réessayez.");
      setEnvoi(false);
    }
  }

  const connexion = cheminConnexionPuisLien(code);

  return (
    <div className="drs-site drs-auth flex min-h-screen flex-col">
      <header className="drs-shell drs-entete-rang">
        <Link href="/" className="drs-marque" aria-label="AI Darasa, accueil">
          <Embleme className="drs-marque-embleme" />
          <span className="drs-marque-nom" data-no-translate>
            <b>AI</b> Darasa
          </span>
        </Link>
        <LanguageToggle />
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-8">
        <div className="glass-strong w-full max-w-md overflow-hidden rounded-2xl">
          {couverture && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={couverture} alt="" className="h-36 w-full object-cover" />
          )}

          {apercu && (
            <div className="border-b border-amber-400/50 bg-amber-50 p-4 text-amber-950 sm:px-8">
              <p className="flex items-center gap-2 text-sm font-semibold">
                <Eye className="h-4 w-4 shrink-0" aria-hidden />
                Aperçu : la page de vos apprenants
              </p>
              <p className="mt-1.5 text-sm leading-relaxed">
                {publiee
                  ? "Vous êtes connecté avec votre compte formateur. Vos apprenants voient cette page en ouvrant le lien, et s'y inscrivent. Pour l'essayer comme eux, ouvrez le lien dans une fenêtre de navigation privée."
                  : "Cette formation n'est pas publiée : en ouvrant ce lien, vos apprenants lisent qu'elle n'est pas encore ouverte. Publiez-la depuis l'éditeur pour qu'ils puissent s'inscrire."}
              </p>
              {coursId && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {!publiee && (
                    <Button size="sm" asChild>
                      <Link href={`/admin-pro/builder/${encodeURIComponent(coursId)}`}>
                        Ouvrir l&apos;éditeur
                      </Link>
                    </Button>
                  )}
                  <Button variant="outline" size="sm" className="bg-white" asChild>
                    <a
                      href={`/preview/${encodeURIComponent(coursId)}?from=${encodeURIComponent("/admin-pro/export")}`}
                    >
                      <PlayCircle className="h-4 w-4" /> Relire la formation
                    </a>
                  </Button>
                  {publiee && (
                    <Button variant="outline" size="sm" className="bg-white" asChild>
                      <Link href="/admin-pro/students">Mes étudiants</Link>
                    </Button>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="p-6 sm:p-8">
            {organisme && (
              <p className="text-sm font-medium text-primary" data-no-translate>
                {organisme}
              </p>
            )}
            <h1 className="mt-1 text-2xl font-bold leading-tight tracking-tight [text-wrap:balance]">
              {titre}
            </h1>
            {description && (
              <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{description}</p>
            )}

            {(etat === "anonyme" || etat === "connecte" || (apercu && publiee)) && (
              <ul className="mt-5 space-y-2 text-sm">
                <li className="flex items-start gap-2.5">
                  <ClipboardCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                  <span>Vos réponses aux exercices et aux QCM sont enregistrées.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <LineChart className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                  <span>Vous reprenez où vous vous étiez arrêté, sur n&apos;importe quel appareil.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Award className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                  <span>Votre certificat vous attend à la fin de la formation.</span>
                </li>
              </ul>
            )}

            {(etat === "anonyme" || (apercu && publiee)) && (
              <form onSubmit={rejoindre} className="mt-6">
                {/* En aperçu, le formulaire se montre sans se remplir : un
                    jeu de champs désactivé d'un seul tenant. */}
                <fieldset
                  disabled={apercu}
                  className="space-y-4 disabled:opacity-60 [&:disabled_a]:pointer-events-none"
                >
                <div className="space-y-2">
                  <Label htmlFor="lien-nom">Nom complet</Label>
                  <Input
                    id="lien-nom"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                    required
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Tel qu&apos;il doit figurer sur votre certificat.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="lien-email">Email</Label>
                  <Input
                    id="lien-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    required
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Un courriel de confirmation vous y attend : validez-le pour pouvoir vous
                    reconnecter un autre jour.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="lien-mdp">Choisissez un mot de passe</Label>
                  <PasswordInput
                    id="lien-mdp"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="new-password"
                    required
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Au moins 10 caractères, une majuscule, une minuscule et un chiffre. Il vous
                    servira à retrouver votre progression.
                  </p>
                </div>

                {erreur && (
                  <p role="alert" className="text-sm text-destructive">
                    {erreur}{" "}
                    {compteExistant && (
                      <Link href={connexion} className="font-medium underline">
                        Se connecter
                      </Link>
                    )}
                  </p>
                )}

                <Button type="submit" variant="gradient" size="lg" className="w-full" disabled={envoi}>
                  <PlayCircle className="h-4 w-4" />
                  {envoi ? "Ouverture…" : "Commencer la formation"}
                </Button>

                <p className="text-center text-sm text-muted-foreground">
                  Déjà inscrit ?{" "}
                  <Link href={connexion} className="font-medium text-primary hover:underline">
                    Se connecter
                  </Link>
                </p>
                </fieldset>
              </form>
            )}

            {etat === "connecte" && (
              <div className="mt-6 space-y-4">
                {nom && (
                  <p className="text-sm text-muted-foreground">
                    Connecté en tant que{" "}
                    <span className="font-medium text-foreground" data-no-translate>
                      {nom}
                    </span>
                    .
                  </p>
                )}
                {erreur && (
                  <p role="alert" className="text-sm text-destructive">
                    {erreur}
                  </p>
                )}
                <Button
                  variant="gradient"
                  size="lg"
                  className="w-full"
                  disabled={envoi}
                  onClick={() => rejoindre()}
                >
                  <PlayCircle className="h-4 w-4" />
                  {envoi ? "Ouverture…" : "Commencer la formation"}
                </Button>
              </div>
            )}

            {etat === "retiree" && (
              <p className="mt-6 rounded-lg border border-amber-400/50 bg-amber-50 p-3 text-sm text-amber-900">
                Votre accès à cette formation a été retiré. Contactez votre formateur.
              </p>
            )}

            {etat === "formateur" && (
              <div className="mt-6 space-y-4">
                <p className="rounded-lg border bg-secondary/50 p-3 text-sm text-muted-foreground">
                  Ce lien s&apos;adresse aux apprenants. Vous êtes connecté avec un compte formateur :
                  ouvrez-le dans une fenêtre privée pour voir ce qu&apos;ils verront.
                </p>
                <Button variant="outline" className="w-full" asChild>
                  <Link href="/login">
                    <LogIn className="h-4 w-4" /> Mon espace
                  </Link>
                </Button>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
