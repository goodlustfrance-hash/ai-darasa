"use client";

import * as React from "react";
import { Check, Eye, Plus, RefreshCw, Save, Star, Trash2 } from "lucide-react";
import { PageTransition } from "@/components/animations";
import { PricingPlans } from "@/components/pricing-plans";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  CATALOGUE_DEFAUT, DEVISES,
  fetchCatalogue, publishCatalogue,
  type Catalogue, type Devise, type Grille, type Plan,
} from "@/lib/plans";
import { cn } from "@/lib/utils";

// ============================================================
// Édition du catalogue d'offres.
//
// Tout est modifiable : formules, prix par devise, avantages, libellés de
// boutons, textes de la page et questions fréquentes. L'aperçu en bas
// affiche exactement ce que verront les visiteurs, avec le MÊME composant
// que la page publique.
// ============================================================

const DEVISE_LISTE = Object.keys(DEVISES) as Devise[];

/** Liste de textes éditable ligne à ligne — avantages, etc. */
function ListeTextes({
  valeurs,
  onChange,
  placeholder,
}: {
  valeurs: string[];
  onChange: (v: string[]) => void;
  placeholder: string;
}) {
  return (
    <div className="space-y-1.5">
      {valeurs.map((v, i) => (
        <div key={i} className="flex gap-1.5">
          <Input
            value={v}
            onChange={(e) => {
              const suite = [...valeurs];
              suite[i] = e.target.value;
              onChange(suite);
            }}
            placeholder={placeholder}
            className="h-8 text-xs"
          />
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0"
            aria-label="Retirer cette ligne"
            onClick={() => onChange(valeurs.filter((_, j) => j !== i))}
          >
            <Trash2 className="h-3.5 w-3.5 text-destructive" />
          </Button>
        </div>
      ))}
      <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => onChange([...valeurs, ""])}>
        <Plus className="h-3 w-3" /> Ajouter une ligne
      </Button>
    </div>
  );
}

/** Trois champs de prix, un par devise. */
function Prix({
  grille,
  onChange,
  label,
}: {
  grille: Grille;
  onChange: (g: Grille) => void;
  label: string;
}) {
  return (
    <div className="space-y-1">
      <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
      <div className="grid grid-cols-3 gap-1.5">
        {DEVISE_LISTE.map((d) => (
          <div key={d} className="flex items-center gap-1">
            <span className="w-8 shrink-0 text-[10px] text-muted-foreground">{d}</span>
            <Input
              type="number"
              min={0}
              value={grille[d]}
              onChange={(e) => onChange({ ...grille, [d]: Number(e.target.value) })}
              className="h-8 text-xs"
            />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function TarifsAdminPage() {
  const [cat, setCat] = React.useState<Catalogue>(CATALOGUE_DEFAUT);
  const [enregistre, setEnregistre] = React.useState(false);
  const [erreur, setErreur] = React.useState<string | null>(null);
  const [apercu, setApercu] = React.useState(true);

  React.useEffect(() => {
    fetchCatalogue().then(setCat).catch(() => {});
  }, []);

  function majPlan(i: number, patch: Partial<Plan>) {
    setCat((c) => ({ ...c, plans: c.plans.map((p, j) => (j === i ? { ...p, ...patch } : p)) }));
  }

  async function publier() {
    setErreur(null);
    try {
      await publishCatalogue(cat);
      setEnregistre(true);
      setTimeout(() => setEnregistre(false), 2000);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Publication impossible.");
    }
  }

  function ajouterFormule() {
    const n = cat.plans.length + 1;
    setCat((c) => ({
      ...c,
      plans: [
        ...c.plans,
        {
          id: `formule-${Date.now()}`,
          nom: `Formule ${n}`,
          accroche: "",
          mensuel: { EUR: 0, USD: 0, XOF: 0 },
          annuel: { EUR: 0, USD: 0, XOF: 0 },
          formations: null,
          etudiants: null,
          admins: 1,
          avantages: [""],
        },
      ],
    }));
  }

  return (
    <PageTransition className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Offres et tarifs</h1>
          <p className="mt-1 text-muted-foreground">
            Ce que voient les organisations sur la page publique et dans leur espace
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setCat(CATALOGUE_DEFAUT)}>
            <RefreshCw className="h-3.5 w-3.5" /> Valeurs par défaut
          </Button>
          <Button size="sm" onClick={publier}>
            {enregistre ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
            {enregistre ? "Publié !" : "Publier"}
          </Button>
        </div>
      </div>

      {erreur && (
        <p className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {erreur}
        </p>
      )}

      {/* ── Textes de la page ── */}
      <Card className="glass border-0">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Textes de la page</CardTitle>
          <CardDescription>Titre, accroche et libellés des boutons.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          {([
            ["titre", "Titre de la page"],
            ["sousTitre", "Accroche sous le titre"],
            ["mensuel", "Libellé « mensuel »"],
            ["annuel", "Libellé « annuel »"],
            ["economie", "Phrase d'économie annuelle"],
            ["bouton", "Libellé des boutons"],
            ["vedette", "Pastille de la formule mise en avant"],
            ["paiementUnique", "Mention du paiement unique"],
          ] as const).map(([cle, label]) => (
            <div key={cle} className="space-y-1">
              <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
              <Input
                value={cat.textes[cle]}
                onChange={(e) =>
                  setCat((c) => ({ ...c, textes: { ...c.textes, [cle]: e.target.value } }))
                }
                className="h-8 text-xs"
              />
            </div>
          ))}
        </CardContent>
      </Card>

      {/* ── Formules ── */}
      {cat.plans.map((plan, i) => (
        <Card key={plan.id} className={cn("border", plan.vedette && "border-primary")}>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <Input
                value={plan.nom}
                onChange={(e) => majPlan(i, { nom: e.target.value })}
                className="h-9 max-w-[220px] font-semibold"
              />
              <Button
                variant={plan.vedette ? "default" : "outline"}
                size="sm"
                className="h-8 text-xs"
                onClick={() =>
                  setCat((c) => ({
                    // Une seule formule mise en avant : deux « le plus choisi »
                    // ne veulent plus rien dire.
                    ...c,
                    plans: c.plans.map((p, j) => ({ ...p, vedette: j === i ? !p.vedette : false })),
                  }))
                }
              >
                <Star className="h-3 w-3" /> {plan.vedette ? "Mise en avant" : "Mettre en avant"}
              </Button>
              <div className="flex-1" />
              <Button
                variant="ghost"
                size="sm"
                className="h-8 text-xs text-destructive"
                onClick={() => {
                  if (confirm(`Supprimer la formule « ${plan.nom} » ?`)) {
                    setCat((c) => ({ ...c, plans: c.plans.filter((_, j) => j !== i) }));
                  }
                }}
              >
                <Trash2 className="h-3.5 w-3.5" /> Supprimer
              </Button>
            </div>
            <Input
              value={plan.accroche}
              onChange={(e) => majPlan(i, { accroche: e.target.value })}
              placeholder="Accroche courte"
              className="mt-2 h-8 text-xs"
            />
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <div className="space-y-3">
              <Prix grille={plan.mensuel} label="Prix mensuel" onChange={(g) => majPlan(i, { mensuel: g })} />
              <Prix grille={plan.annuel} label="Prix annuel" onChange={(g) => majPlan(i, { annuel: g })} />
            </div>
            <div className="space-y-1">
              <p className="text-[11px] font-medium text-muted-foreground">Avantages listés</p>
              <ListeTextes
                valeurs={plan.avantages}
                placeholder="Ce que comprend la formule"
                onChange={(v) => majPlan(i, { avantages: v })}
              />
            </div>
          </CardContent>
        </Card>
      ))}

      <Button variant="outline" className="w-full" onClick={ajouterFormule}>
        <Plus className="h-4 w-4" /> Ajouter une formule
      </Button>

      {/* ── Licence à vie ── */}
      <Card className="border">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-3">
            <CardTitle className="text-base">Licence à vie</CardTitle>
            <Switch
              checked={cat.lifetime.actif}
              onCheckedChange={(v) =>
                setCat((c) => ({ ...c, lifetime: { ...c.lifetime, actif: v } }))
              }
            />
          </div>
          <CardDescription>
            {cat.lifetime.actif ? "Affichée sous les formules." : "Masquée de la page."}
          </CardDescription>
        </CardHeader>
        {cat.lifetime.actif && (
          <CardContent className="grid gap-4 md:grid-cols-2">
            <div className="space-y-3">
              <Input
                value={cat.lifetime.nom}
                onChange={(e) =>
                  setCat((c) => ({ ...c, lifetime: { ...c.lifetime, nom: e.target.value } }))
                }
                className="h-9 font-semibold"
              />
              <Input
                value={cat.lifetime.accroche}
                onChange={(e) =>
                  setCat((c) => ({ ...c, lifetime: { ...c.lifetime, accroche: e.target.value } }))
                }
                placeholder="Accroche"
                className="h-8 text-xs"
              />
              <Prix
                grille={cat.lifetime.prix}
                label="Prix unique"
                onChange={(g) => setCat((c) => ({ ...c, lifetime: { ...c.lifetime, prix: g } }))}
              />
            </div>
            <div className="space-y-1">
              <p className="text-[11px] font-medium text-muted-foreground">Avantages listés</p>
              <ListeTextes
                valeurs={cat.lifetime.avantages}
                placeholder="Ce que comprend la licence"
                onChange={(v) =>
                  setCat((c) => ({ ...c, lifetime: { ...c.lifetime, avantages: v } }))
                }
              />
            </div>
          </CardContent>
        )}
      </Card>

      {/* ── Questions fréquentes ── */}
      <Card className="border">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Questions fréquentes</CardTitle>
          <CardDescription>Affichées sous la grille, sur la page publique.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {cat.faq.map((f, i) => (
            <div key={i} className="space-y-1.5 rounded-lg border p-3">
              <div className="flex gap-1.5">
                <Input
                  value={f.q}
                  onChange={(e) =>
                    setCat((c) => ({
                      ...c,
                      faq: c.faq.map((x, j) => (j === i ? { ...x, q: e.target.value } : x)),
                    }))
                  }
                  placeholder="Question"
                  className="h-8 text-xs font-medium"
                />
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 shrink-0"
                  aria-label="Retirer la question"
                  onClick={() => setCat((c) => ({ ...c, faq: c.faq.filter((_, j) => j !== i) }))}
                >
                  <Trash2 className="h-3.5 w-3.5 text-destructive" />
                </Button>
              </div>
              <Textarea
                value={f.r}
                onChange={(e) =>
                  setCat((c) => ({
                    ...c,
                    faq: c.faq.map((x, j) => (j === i ? { ...x, r: e.target.value } : x)),
                  }))
                }
                rows={2}
                placeholder="Réponse"
                className="text-xs"
              />
            </div>
          ))}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCat((c) => ({ ...c, faq: [...c.faq, { q: "", r: "" }] }))}
          >
            <Plus className="h-3.5 w-3.5" /> Ajouter une question
          </Button>
        </CardContent>
      </Card>

      {/* ── Aperçu ── */}
      <Card className="border">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Eye className="h-4 w-4" /> Aperçu
            </CardTitle>
            <Switch checked={apercu} onCheckedChange={setApercu} />
          </div>
          <CardDescription>
            Rendu exact de la page publique — même composant, mêmes calculs.
          </CardDescription>
        </CardHeader>
        {apercu && (
          <CardContent className="rounded-xl bg-gray-50 p-4">
            <PricingPlans catalogue={cat} />
          </CardContent>
        )}
      </Card>

      <div className="flex justify-end pb-6">
        <Button onClick={publier} className="px-6">
          {enregistre ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}
          {enregistre ? "Publié !" : "Publier les modifications"}
        </Button>
      </div>
    </PageTransition>
  );
}
