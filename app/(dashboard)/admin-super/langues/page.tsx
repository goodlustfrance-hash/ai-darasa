"use client";

import * as React from "react";
import { Check, Globe, Languages, Loader2, RefreshCw } from "lucide-react";
import { PageTransition } from "@/components/animations";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LANGS } from "@/lib/i18n";
import { LANGUES_TRADUISIBLES } from "@/lib/ui-translations-key";

// ============================================================
// Traduction de l'interface.
//
// Le site est livré traduit : chaque langue a son dictionnaire intégré
// (lib/i18n-natif), qui couvre toutes les phrases écrites dans le code.
//
// Cette page ne sert plus qu'au reste — les textes saisis dans
// l'administration, que le code ne peut pas connaître. Le navigateur relève
// ceux qu'il rencontre sans savoir les traduire ; cette page les fait traduire
// par l'IA configurée, puis les enregistre pour tous les visiteurs.
//
// Le repérage se fait EN NAVIGUANT. Il ne vivait auparavant que dans
// l'onglet ouvert : une page jamais consultée dans la langue voulue ne
// livrait jamais ses phrases, et cette page en traduisait une part sans le
// dire — d'où des écrans restés en français malgré un dictionnaire réputé
// complet. Le relevé est désormais déposé au fil de la navigation, celle de
// l'administrateur comme celle des visiteurs, et il survit à l'onglet.
// ============================================================

interface Etat {
  lang: string;
  integrees: number;
  total: number;
  enAttente: number;
}

export default function LanguesPage() {
  const [etats, setEtats] = React.useState<Record<string, Etat>>({});
  const [enCours, setEnCours] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState<string | null>(null);
  const [erreur, setErreur] = React.useState<string | null>(null);
  const [relevees, setRelevees] = React.useState<string[]>([]);

  const relever = React.useCallback(() => {
    const w = window as unknown as { __i18nManquantes?: string[] };
    setRelevees(w.__i18nManquantes ?? []);
  }, []);

  const charger = React.useCallback(async () => {
    const suite: Record<string, Etat> = {};
    for (const code of Object.keys(LANGUES_TRADUISIBLES)) {
      try {
        // Le dictionnaire ET la file d'attente accumulée par la navigation.
        const res = await fetch(`/api/admin/super/translate?lang=${code}`, { cache: "no-store" });
        const data = await res.json();
        suite[code] = {
          lang: code,
          integrees: data?.integrees ?? 0,
          total: data?.total ?? 0,
          enAttente: data?.enAttente ?? 0,
        };
      } catch {
        suite[code] = { lang: code, integrees: 0, total: 0, enAttente: 0 };
      }
    }
    setEtats(suite);
  }, []);

  React.useEffect(() => {
    charger();
    relever();
    const t = setInterval(relever, 3000);
    return () => clearInterval(t);
  }, [charger, relever]);

  async function traduire(lang: string) {
    setEnCours(lang);
    setErreur(null);
    setMessage(null);
    try {
      // Ce que cet onglet vient de relever. Le serveur y ajoute la file
      // d'attente accumulée par la navigation : l'absence de relevé local
      // n'est plus un motif de refus, il reste presque toujours du travail
      // déposé par les écrans déjà parcourus.
      const phrases = (window as unknown as { __i18nManquantes?: string[] }).__i18nManquantes ?? [];
      if (!phrases.length && !(etats[lang]?.enAttente ?? 0)) {
        setErreur(
          "Rien à compléter pour cette langue : tout ce qui a été affiché est déjà traduit."
        );
        return;
      }
      const res = await fetch("/api/admin/super/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lang, strings: phrases }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Traduction impossible.");
      setMessage(
        `${data.traduites} phrase${data.traduites > 1 ? "s" : ""} traduite${data.traduites > 1 ? "s" : ""} · ${data.restantes} restante${data.restantes > 1 ? "s" : ""} · ${data.total} au total dans le dictionnaire.`
      );
      await charger();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Erreur inattendue.");
    } finally {
      setEnCours(null);
    }
  }

  return (
    <PageTransition className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Langues de l&apos;interface</h1>
        <p className="mt-1 text-muted-foreground">
          Le site est livré traduit dans ces langues. L&apos;IA ne sert qu&apos;à compléter
          les textes que vous avez saisis vous-même : accueil personnalisé, formules,
          pages du site.
        </p>
      </div>

      <Card className="border border-primary/30 bg-primary/5">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Globe className="h-4 w-4" /> Compléter vos propres textes
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
            <li>Choisissez la langue voulue dans le sélecteur, en haut du site.</li>
            <li>
              Ouvrez les pages où figurent vos textes : chacune dépose les phrases
              qu&apos;elle ne sait pas encore traduire.
            </li>
            <li>Revenez ici et lancez la traduction de la langue.</li>
          </ol>
          <p className="mt-3 text-sm text-muted-foreground">
            Le relevé est conservé : il continue de se compléter à mesure que vos
            visiteurs consultent le site dans cette langue. Le contenu des
            formations, lui, n&apos;est jamais traduit ici : il reste dans la langue
            où le formateur l&apos;a rédigé.
          </p>
          <p className="mt-3 flex items-center gap-2 text-sm">
            <Badge variant={relevees.length ? "success" : "secondary"}>
              {relevees.length}
            </Badge>
            phrase{relevees.length > 1 ? "s" : ""} relevée{relevees.length > 1 ? "s" : ""} dans cet
            onglet
            <Button variant="ghost" size="sm" onClick={relever} className="h-7">
              <RefreshCw className="h-3 w-3" /> Actualiser
            </Button>
          </p>
        </CardContent>
      </Card>

      {erreur && (
        <p className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {erreur}
        </p>
      )}
      {message && (
        <p className="rounded-lg border border-emerald-400/40 bg-emerald-500/5 px-3 py-2 text-sm text-emerald-600">
          {message}
        </p>
      )}

      <div className="space-y-3">
        {LANGS.filter((l) => l.code !== "fr").map((l) => {
          const etat = etats[l.code];
          return (
            <Card key={l.code} className="border">
              <CardContent className="flex flex-wrap items-center gap-3 p-4">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-secondary text-xs font-bold">
                  {l.short}
                </span>
                <div className="min-w-0 grow basis-full sm:basis-0">
                  <p className="font-semibold" dir={l.dir}>
                    {l.label}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {etat
                      ? `${etat.integrees} phrases intégrées · ${etat.total} complétée${etat.total > 1 ? "s" : ""} par l'IA`
                      : "…"}
                    {etat && etat.enAttente > 0 && (
                      <span className="ml-1 font-medium text-amber-600 dark:text-amber-400">
                        · {etat.enAttente} en attente
                      </span>
                    )}
                  </p>
                </div>
                <Button
                  size="sm"
                  disabled={enCours !== null}
                  onClick={() => traduire(l.code)}
                >
                  {enCours === l.code ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Languages className="h-3.5 w-3.5" />
                  )}
                  {enCours === l.code ? "Traduction…" : "Traduire les phrases en attente"}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <p className="text-xs text-muted-foreground">
        Un lot compte au maximum 60 phrases, pour rester sous la limite de durée
        d&apos;une requête. Relancez le bouton tant qu&apos;il reste des phrases : rien
        n&apos;est traduit deux fois. <Check className="inline h-3 w-3" />
      </p>
    </PageTransition>
  );
}
