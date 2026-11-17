"use client";

import * as React from "react";
import {
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  PlugZap,
  ShieldCheck,
  Star,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// ============================================================
// Saisie des clés API — stockage serveur chiffré (AES-256-GCM).
// La valeur saisie part directement vers /api/admin/api-keys ;
// seule une empreinte masquée revient ensuite. Rien n'est
// conservé dans le navigateur.
// ============================================================

type Modalite = "texte" | "image" | "video" | "voix";

const MODALITE_LABELS: Record<Modalite, string> = {
  texte: "Texte et structure du cours",
  image: "Illustrations",
  video: "Vidéos et avatars",
  voix: "Voix off",
};

const MODALITE_PASTILLE: Record<Modalite, string> = {
  texte: "Texte",
  image: "Images",
  video: "Vidéo",
  voix: "Voix",
};

const ORDRE_MODALITES: Modalite[] = ["texte", "image", "video", "voix"];

interface CatalogEntry {
  provider: string;
  label: string;
  purpose: string;
  default_model: string;
  console: string;
  /** Modalités servies par ce fournisseur */
  modalites: Modalite[];
  /** Celles dont la génération est réellement branchée aujourd'hui */
  modalites_operationnelles: Modalite[];
  /** Le champ « modèle » attend-il un identifiant à copier ? */
  modele_libre: boolean;
  /** Forme attendue de la clé, pour l'aide à la saisie */
  format_attendu: string | null;
  /** Identifiants de modèles proposés en un clic */
  model_examples?: string[];
  /** Catalogue complet du fournisseur */
  models_url?: string;
}

interface StoredKey {
  provider: string;
  preview: string;
  model: string | null;
  is_active: boolean;
  is_primary: boolean;
  /** Rang choisi par modalité : { texte: 1, image: 2 }. Absent = automatique. */
  modality_ranks: Record<string, number> | null;
}

export function ServerApiKeysPanel({
  scope,
  title,
  description,
}: {
  scope: "platform" | "organization";
  title: string;
  description: string;
}) {
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [catalog, setCatalog] = React.useState<CatalogEntry[]>([]);
  const [stored, setStored] = React.useState<StoredKey[]>([]);
  const [routage, setRoutage] = React.useState<Record<string, string[]> | null>(null);
  const [portefeuille, setPortefeuille] = React.useState("");
  const [drafts, setDrafts] = React.useState<Record<string, string>>({});
  const [models, setModels] = React.useState<Record<string, string>>({});
  const [visible, setVisible] = React.useState<Record<string, boolean>>({});
  const [saving, setSaving] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState<string | null>(null);
  // Modèle enregistré, pour savoir ce qui a été modifié sans être encore soumis
  const [modelsEnBase, setModelsEnBase] = React.useState<Record<string, string>>({});
  const [modelSaved, setModelSaved] = React.useState<string | null>(null);
  // Résultat du dernier essai réel, par fournisseur
  // `compte` et `alerte` : ce que le fournisseur dit du compte de la clé —
  // une clé peut répondre en rédaction et appartenir à un compte sans crédits.
  const [essai, setEssai] = React.useState<
    Record<
      string,
      { ok: boolean; message: string; compte?: string | null; alerte?: string | null } | "loading"
    >
  >({});

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/api-keys?scope=${scope}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Chargement impossible.");
      setCatalog(data.catalog ?? []);
      setStored(data.keys ?? []);
      setRoutage(data.routage ?? null);
      setPortefeuille(data.generation_scope ?? "");
      const m: Record<string, string> = {};
      for (const k of data.keys ?? []) if (k.model) m[k.provider] = k.model;
      setModels(m);
      setModelsEnBase(m);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur inattendue.");
    } finally {
      setLoading(false);
    }
  }, [scope]);

  React.useEffect(() => {
    load();
  }, [load]);

  async function save(provider: string, remove = false) {
    setSaving(provider);
    setError(null);
    try {
      const res = await fetch("/api/admin/api-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope,
          provider,
          api_key: remove ? "" : (drafts[provider] ?? ""),
          model: models[provider] ?? "",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Enregistrement impossible.");
      setDrafts((d) => ({ ...d, [provider]: "" }));
      setSaved(provider);
      setTimeout(() => setSaved(null), 2000);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur inattendue.");
    } finally {
      setSaving(null);
    }
  }

  /**
   * Fixe le rang de CETTE clé pour UNE modalité.
   *
   * Le rang par modalité prime sur la clé principale, qui vaut pour tout le
   * portefeuille : un service excellent en rédaction peut être médiocre en
   * illustration. On envoie la table complète des rangs de la clé — le
   * serveur remplace, il ne fusionne pas.
   */
  async function definirRang(provider: string, modalite: string, rang: number) {
    setSaving(provider);
    setError(null);
    try {
      const actuel = stored.find((k) => k.provider === provider)?.modality_ranks ?? {};
      const suite: Record<string, number> = { ...actuel };
      if (rang > 0) suite[modalite] = rang;
      else delete suite[modalite];

      const res = await fetch('/api/admin/api-keys', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope, provider, modality_ranks: suite }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Enregistrement impossible.');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erreur inattendue.');
    } finally {
      setSaving(null);
    }
  }

  /** Désigne la clé principale du portefeuille — une seule à la fois. */
  async function definirPrincipale(provider: string) {
    setSaving(provider);
    setError(null);
    try {
      const res = await fetch("/api/admin/api-keys", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope, provider, is_primary: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Enregistrement impossible.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur inattendue.");
    } finally {
      setSaving(null);
    }
  }

  /** Enregistre le seul modèle — la clé en base n'est pas touchée. */
  async function enregistrerModele(provider: string) {
    setSaving(provider);
    setError(null);
    try {
      const res = await fetch("/api/admin/api-keys", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope, provider, model: models[provider] ?? "" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Enregistrement impossible.");
      setModelSaved(provider);
      setTimeout(() => setModelSaved(null), 2000);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur inattendue.");
    } finally {
      setSaving(null);
    }
  }

  /** Essaie pour de bon la clé et le modèle, par une génération minuscule. */
  async function tester(provider: string) {
    setEssai((e) => ({ ...e, [provider]: "loading" }));
    try {
      const res = await fetch("/api/admin/api-keys/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope, provider, model: models[provider] ?? "" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEssai((e) => ({ ...e, [provider]: { ok: false, message: data.error ?? "Échec." } }));
        return;
      }
      const duCompte = {
        compte: typeof data.compte === "string" ? data.compte : null,
        alerte: typeof data.alerte === "string" ? data.alerte : null,
      };
      setEssai((e) => ({
        ...e,
        [provider]: data.ok
          ? {
              ok: true,
              message: data.model
                ? `${data.model} répond en ${(data.duree_ms / 1000).toFixed(1)} s${
                    data.json ? "" : " — mais pas en JSON valide, la génération risque d'échouer"
                  }`
                : `Clé acceptée en ${(data.duree_ms / 1000).toFixed(1)} s`,
              ...duCompte,
            }
          : { ok: false, message: data.error ?? "Échec.", ...duCompte },
      }));
    } catch (e) {
      setEssai((es) => ({
        ...es,
        [provider]: { ok: false, message: e instanceof Error ? e.message : "Erreur inattendue." },
      }));
    }
  }

  if (loading) {
    return (
      <Card className="glass border-0">
        <CardContent className="flex items-center gap-3 p-6 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Chargement des clés…
        </CardContent>
      </Card>
    );
  }

  if (error && catalog.length === 0) {
    const needsLogin = /authentifi|validé|Réservé|autorisé/i.test(error);
    return (
      <Card className="border-destructive/40 bg-destructive/5">
        <CardContent className="space-y-3 p-6">
          <p className="text-sm text-destructive">{error}</p>
          {needsLogin ? (
            <Button variant="outline" size="sm" asChild>
              <a href="/login">Se connecter</a>
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={load}>
              Réessayer
            </Button>
          )}
        </CardContent>
      </Card>
    );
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
        <p className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
          <span>
            Vos clés sont <strong>chiffrées (AES-256-GCM) avant d&apos;être enregistrées</strong> et
            ne redescendent jamais vers le navigateur — seul un aperçu masqué est affiché. Les
            appels aux fournisseurs d&apos;IA se font uniquement côté serveur.
          </span>
        </p>

        {/* Répond noir sur blanc à « ma clé sert-elle vraiment, et à quoi ? ».
            Le routeur choisit un fournisseur PAR MODALITÉ : une seule liste
            laissait croire que la clé du haut servait à tout. */}
        {routage && (
          <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
            <p className="text-xs font-semibold">
              Ce que le routeur choisira, modalité par modalité
              {portefeuille ? ` — facturé à ${portefeuille}` : ""}
            </p>

            <div className="mt-2 space-y-2.5">
              {ORDRE_MODALITES.map((m) => {
                const file = routage[m] ?? [];
                return (
                  <div key={m}>
                    <p className="text-[11px] font-medium">{MODALITE_LABELS[m]}</p>
                    {file.length === 0 ? (
                      <p className="pl-4 text-[11px] text-muted-foreground">
                        {m === "voix"
                          ? "Aucune clé — Edge-TTS (gratuit) prend le relais."
                          : "Aucune clé enregistrée pour cette modalité."}
                      </p>
                    ) : (
                      <ol className="mt-0.5 list-decimal space-y-0.5 pl-4 text-[11px] text-muted-foreground">
                        {file.map((ligne, i) => (
                          <li
                            key={i}
                            className={i === 0 ? "font-medium text-foreground" : undefined}
                          >
                            {ligne}
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                );
              })}
            </div>

            <p className="mt-2.5 text-[11px] text-muted-foreground">
              Dans chaque file, la suivante n&apos;est essayée que si la précédente
              échoue (quota atteint, clé révoquée, service indisponible). L&apos;ordre
              suit votre clé principale, puis la qualité connue de chaque service.
              {scope === "organization" && (
                <>
                  {" "}
                  Dès qu&apos;une clé est enregistrée ici, votre organisation génère
                  exclusivement avec les siennes : celles de la plateforme ne
                  prennent pas le relais.
                </>
              )}
            </p>
          </div>
        )}

        {error && <p className="text-sm text-destructive">{error}</p>}

        {catalog.map((entry) => {
          const existing = stored.find((k) => k.provider === entry.provider);
          const draft = drafts[entry.provider] ?? "";
          const show = visible[entry.provider];
          // Le champ « modèle » n'a de sens que si le fournisseur en accepte
          // un. Cette liste vivait en dur ici et oubliait OpenRouter ; elle
          // vient désormais du catalogue serveur.
          const isTextProvider = entry.modalites.length > 0 && entry.default_model !== "";
          const nonBranchees = entry.modalites.filter(
            (m) => !entry.modalites_operationnelles.includes(m)
          );

          return (
            <div key={entry.provider} className="space-y-2 rounded-lg border p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Label className="flex-1 text-sm font-medium">{entry.label}</Label>
                {existing?.is_primary && (
                  <Badge className="gap-1 text-[10px]">
                    <Star className="h-2.5 w-2.5" /> Principale
                  </Badge>
                )}
                {existing ? (
                  <Badge variant="success" className="font-mono text-[10px]">
                    {existing.preview}
                  </Badge>
                ) : (
                  <Badge variant="secondary" className="text-[10px]">
                    Non configurée
                  </Badge>
                )}
                <a
                  href={entry.console}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                >
                  Obtenir une clé <ExternalLink className="h-3 w-3" />
                </a>
              </div>

              {/* À quoi cette clé sert-elle ? La question restait sans réponse :
                  rien ne distinguait un générateur d'images d'un moteur de
                  texte, et l'ordre de la liste ne le disait pas non plus. */}
              <div className="flex flex-wrap items-center gap-1.5">
                {entry.modalites.map((m) => (
                  <span
                    key={m}
                    className={
                      entry.modalites_operationnelles.includes(m)
                        ? "rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary"
                        : "rounded-full border border-dashed px-2 py-0.5 text-[10px] text-muted-foreground"
                    }
                    title={
                      entry.modalites_operationnelles.includes(m)
                        ? "Génération branchée"
                        : "Clé enregistrable et testable, génération pas encore branchée"
                    }
                  >
                    {MODALITE_PASTILLE[m]}
                  </span>
                ))}
              </div>

              <p className="text-[11px] text-muted-foreground">{entry.purpose}</p>

              {nonBranchees.length > 0 && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400">
                  {nonBranchees.map((m) => MODALITE_PASTILLE[m]).join(" et ")} :
                  la clé se conserve et se vérifie, mais la génération
                  correspondante n&apos;est pas encore branchée dans le Course
                  Builder.
                </p>
              )}

              <div className="flex flex-wrap gap-2">
                <Input
                  type={show ? "text" : "password"}
                  value={draft}
                  onChange={(e) =>
                    setDrafts((d) => ({ ...d, [entry.provider]: e.target.value }))
                  }
                  placeholder={existing ? "Saisissez une nouvelle clé pour la remplacer" : "Collez votre clé"}
                  className="min-w-[200px] flex-1 font-mono text-xs"
                />
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={show ? "Masquer" : "Afficher"}
                  onClick={() =>
                    setVisible((v) => ({ ...v, [entry.provider]: !v[entry.provider] }))
                  }
                >
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
                <Button
                  variant="gradient"
                  size="sm"
                  disabled={!draft.trim() || saving === entry.provider}
                  onClick={() => save(entry.provider)}
                >
                  {saving === entry.provider ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : saved === entry.provider ? (
                    <Check className="h-4 w-4" />
                  ) : null}
                  {saved === entry.provider ? "Enregistrée" : "Enregistrer"}
                </Button>
                {existing && (
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label="Supprimer la clé"
                    disabled={saving === entry.provider}
                    onClick={() => {
                      if (confirm(`Supprimer la clé ${entry.label} ?`)) save(entry.provider, true);
                    }}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                )}
              </div>

              {isTextProvider && (
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] text-muted-foreground">Modèle</span>
                    <Input
                      value={models[entry.provider] ?? ""}
                      onChange={(e) =>
                        setModels((m) => ({ ...m, [entry.provider]: e.target.value }))
                      }
                      placeholder={entry.default_model}
                      className="h-7 max-w-[280px] font-mono text-[11px]"
                    />
                    <span className="text-[10px] text-muted-foreground">
                      (vide = {entry.default_model})
                    </span>

                    {/* Changer de modèle imposait de ressaisir la clé — qui
                        n'est jamais réaffichée. Ce bouton agit sur le seul
                        modèle. */}
                    {existing && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 text-[11px]"
                        disabled={
                          saving === entry.provider ||
                          (models[entry.provider] ?? "") === (modelsEnBase[entry.provider] ?? "")
                        }
                        onClick={() => enregistrerModele(entry.provider)}
                      >
                        {modelSaved === entry.provider ? (
                          <Check className="h-3 w-3 text-emerald-500" />
                        ) : null}
                        {modelSaved === entry.provider ? "Modèle enregistré" : "Enregistrer le modèle"}
                      </Button>
                    )}
                  </div>

                  {/* « Comment ajouter un modèle ? » — la reponse tenait dans
                      un champ libre sans exemple. Un clic remplit le champ ;
                      le modele n'est enregistre qu'avec le bouton ci-dessus. */}
                  {(entry.model_examples ?? []).length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] text-muted-foreground">Exemples :</span>
                      {(entry.model_examples ?? []).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() =>
                            setModels((prev) => ({ ...prev, [entry.provider]: m }))
                          }
                          className="rounded-full border px-2 py-0.5 font-mono text-[10px] text-muted-foreground transition-colors hover:border-primary hover:text-primary"
                        >
                          {m}
                        </button>
                      ))}
                      {entry.models_url && (
                        <a
                          href={entry.models_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[10px] text-primary hover:underline"
                        >
                          catalogue complet <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* L'essai valait pour les seuls fournisseurs de texte : une clé
                  ElevenLabs ou Replicate ne se vérifiait qu'en tentant une
                  voix off ou une image, donc trop tard. Pour eux, on interroge
                  le compte — l'appel le moins cher qui prouve que la clé passe. */}
              {existing && (
                <div className="space-y-1.5">
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 text-[11px]"
                      disabled={essai[entry.provider] === "loading"}
                      onClick={() => tester(entry.provider)}
                    >
                      {essai[entry.provider] === "loading" ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <PlugZap className="h-3 w-3" />
                      )}
                      {isTextProvider ? "Tester la clé et le modèle" : "Tester la clé"}
                    </Button>

                    {/* La clé principale passe devant le classement de qualité
                        pour les modalités qu'elle sait servir : c'est le seul
                        moyen d'imposer un fournisseur au routeur. */}
                    {!existing.is_primary && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-[11px]"
                        disabled={saving === entry.provider}
                        onClick={() => definirPrincipale(entry.provider)}
                      >
                        <Star className="h-3 w-3" />
                        En faire ma clé principale
                      </Button>
                    )}
                  </div>

                  {/* Rang par modalité.
                      Une clé peut être excellente en rédaction et médiocre en
                      illustration : « principale » ne permettait de le dire
                      qu'en bloc. Ici, chaque usage se règle séparément, et
                      « Auto » rend la décision au classement du catalogue. */}
                  {entry.modalites.length > 0 && (
                    <div className="mt-3 rounded-lg border border-border/60 bg-muted/30 p-3">
                      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Ordre d&apos;utilisation, usage par usage
                      </p>
                      <div className="flex flex-wrap gap-3">
                        {entry.modalites.map((m) => {
                          const rang = existing.modality_ranks?.[m] ?? 0;
                          const branchee = entry.modalites_operationnelles.includes(m);
                          return (
                            <label key={m} className="flex items-center gap-1.5 text-xs">
                              <span
                                className={branchee ? "text-foreground" : "text-muted-foreground line-through"}
                                title={branchee ? undefined : "Modalité déclarée mais pas encore branchée"}
                              >
                                {MODALITE_LABELS[m]}
                              </span>
                              <select
                                value={rang}
                                disabled={saving === entry.provider || !branchee}
                                onChange={(e) =>
                                  definirRang(entry.provider, m, Number(e.target.value))
                                }
                                className="rounded-md border border-input bg-background px-1.5 py-1 text-xs disabled:opacity-50"
                              >
                                <option value={0}>Auto</option>
                                <option value={1}>1er</option>
                                <option value={2}>2e</option>
                                <option value={3}>3e</option>
                                <option value={4}>4e</option>
                                <option value={5}>5e</option>
                              </select>
                            </label>
                          );
                        })}
                      </div>
                      <p className="mt-2 text-[11px] text-muted-foreground">
                        « 1er » impose cette clé en tête pour cet usage, avant la clé
                        principale. « Auto » laisse le classement de qualité décider.
                        Les suivantes restent en secours en cas d&apos;échec.
                      </p>
                    </div>
                  )}

                  {(() => {
                    const resultat = essai[entry.provider];
                    if (!resultat || resultat === "loading") return null;
                    return (
                      <div className="space-y-1.5">
                        <p
                          className={
                            resultat.ok
                              ? "rounded-md border border-emerald-500/30 bg-emerald-500/5 px-2 py-1.5 text-[11px] text-emerald-600"
                              : "rounded-md border border-destructive/30 bg-destructive/5 px-2 py-1.5 text-[11px] text-destructive"
                          }
                        >
                          {resultat.ok ? "✓ " : "✗ "}
                          {resultat.message}
                        </p>
                        {/* À qui appartient la clé, d'après le fournisseur : le
                            seul moyen de voir qu'elle vient d'un autre compte
                            que celui où les crédits ont été achetés. */}
                        {resultat.compte && (
                          <p className="px-2 text-[11px] text-muted-foreground" data-no-translate>
                            {resultat.compte}
                          </p>
                        )}
                        {resultat.alerte && (
                          <p
                            role="status"
                            className="rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-1.5 text-[11px] text-amber-800 dark:text-amber-300"
                          >
                            {resultat.alerte}
                          </p>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
