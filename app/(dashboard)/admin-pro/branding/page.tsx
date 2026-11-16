"use client";

import * as React from "react";
import { AlertTriangle, Check, Palette, RotateCcw, Save, Upload } from "lucide-react";
import { PageTransition } from "@/components/animations";
import { useBranding } from "@/components/branding-provider";
import { OrgContactCard } from "@/components/org-contact-card";
import { uploadFile } from "@/lib/media-upload";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";

export default function BrandingPage() {
  const { branding, setBranding, saveBranding, resetBranding, persisted, modifie } = useBranding();
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [busy, setBusy] = React.useState(false);
  const [etat, setEtat] = React.useState<{ ok: boolean; message: string } | null>(null);

  React.useEffect(() => {
    if (!etat?.ok) return;
    const t = setTimeout(() => setEtat(null), 3000);
    return () => clearTimeout(t);
  }, [etat]);

  // Le logo passe par /api/media : la colonne `logo_url` plafonne à
  // 65 535 octets et une image encodée en base64 y serait tronquée.
  async function onLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setEtat(null);
    try {
      const importe = await uploadFile(file);
      setBranding({ logoUrl: importe.url });
    } catch (err) {
      setEtat({ ok: false, message: err instanceof Error ? err.message : "Import impossible." });
    } finally {
      setBusy(false);
    }
  }

  async function enregistrer() {
    setBusy(true);
    setEtat(null);
    try {
      await saveBranding();
      setEtat({
        ok: true,
        message: "Marque enregistrée — elle apparaît sur vos fiches de formation et pour vos étudiants.",
      });
    } catch (err) {
      setEtat({
        ok: false,
        message: err instanceof Error ? err.message : "Enregistrement impossible.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageTransition className="mx-auto max-w-5xl space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Marque blanche</h1>
        <p className="mt-1 text-muted-foreground">
          Personnalisez l&apos;apparence de la plateforme pour votre organisation —
          les changements s&apos;appliquent en direct.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <Card className="glass border-0">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Palette className="h-5 w-5 text-primary" /> Identité visuelle
            </CardTitle>
            <CardDescription>
              Logo, couleurs et domaine autorisé pour l&apos;intégration iframe
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-2">
              <Label>Nom de l&apos;organisation</Label>
              <Input
                value={branding.name}
                onChange={(e) => setBranding({ name: e.target.value })}
                placeholder="Acme Formation"
              />
            </div>

            <div className="space-y-2">
              <Label>Logo</Label>
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex h-16 w-16 items-center justify-center rounded-xl border-2 border-dashed transition-colors hover:border-primary/50 hover:bg-primary/5"
                >
                  {branding.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={branding.logoUrl} alt="Logo" className="h-full w-full rounded-xl object-contain p-1" />
                  ) : (
                    <Upload className="h-5 w-5 text-muted-foreground" />
                  )}
                </button>
                <div className="text-sm text-muted-foreground">
                  PNG ou SVG, fond transparent recommandé.
                  <br />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="font-medium text-primary hover:underline"
                  >
                    Choisir un fichier
                  </button>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={onLogoUpload}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Couleur primaire</Label>
                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    value={branding.primaryColor}
                    onChange={(e) => setBranding({ primaryColor: e.target.value })}
                    className="h-10 w-14 cursor-pointer rounded-md border bg-transparent p-1"
                  />
                  <Input
                    value={branding.primaryColor}
                    onChange={(e) => setBranding({ primaryColor: e.target.value })}
                    className="font-mono"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Couleur secondaire</Label>
                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    value={branding.secondaryColor}
                    onChange={(e) => setBranding({ secondaryColor: e.target.value })}
                    className="h-10 w-14 cursor-pointer rounded-md border bg-transparent p-1"
                  />
                  <Input
                    value={branding.secondaryColor}
                    onChange={(e) => setBranding({ secondaryColor: e.target.value })}
                    className="font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="domaines-autorises">Domaines autorisés à intégrer vos formations</Label>
              <Input
                id="domaines-autorises"
                value={branding.domain}
                onChange={(e) => setBranding({ domain: e.target.value })}
                placeholder="votre-site.fr, intranet.votre-site.fr"
                autoCapitalize="none"
                spellCheck={false}
              />
              <p className="text-xs text-muted-foreground">
                Vos formations gratuites ne s&apos;afficheront en iframe que sur ces sites
                et leurs sous-domaines. Écrivez le nom du site seul, sans « https:// » ;
                séparez-en plusieurs par une virgule. Laissé vide, l&apos;intégration est
                désactivée. Une formation payante ne s&apos;intègre jamais : elle se suit
                sur AI Darasa, une fois l&apos;accès ouvert.
              </p>
            </div>

            {/* Aperçu ≠ enregistrement.
                Les changements s'appliquent en direct à toute l'interface :
                un logo importé apparaît aussitôt dans la barre latérale, ce
                qui ressemble à s'y méprendre à un enregistrement réussi. La
                base, elle, restait vide — sans que rien ne le dise. */}
            {modifie && (
              <p className="flex items-start gap-2 rounded-lg border border-amber-400/50 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  <strong>Ce que vous voyez n&apos;est qu&apos;un aperçu.</strong> Le nom, le
                  logo et les couleurs ne sont visibles que sur cet ordinateur tant que vous
                  n&apos;avez pas cliqué sur <em>Enregistrer ma marque</em>.
                </span>
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <Button variant="gradient" onClick={enregistrer} disabled={busy}>
                <Save className="h-4 w-4" />
                {busy ? "Enregistrement…" : "Enregistrer ma marque"}
              </Button>
              <Button variant="outline" onClick={resetBranding} disabled={busy}>
                <RotateCcw className="h-4 w-4" /> Réinitialiser
              </Button>
            </div>

            {etat && (
              <p
                className={
                  etat.ok
                    ? "flex items-center gap-2 rounded-lg border border-emerald-400/40 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700"
                    : "rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive"
                }
              >
                {etat.ok && <Check className="h-3.5 w-3.5 shrink-0" />}
                {etat.message}
              </p>
            )}

            <p className="text-xs text-muted-foreground">
              {persisted
                ? "Votre logo et vos couleurs habillent la fiche publique de vos formations, le catalogue et l'espace de vos étudiants."
                : "Aucune organisation associée à ce compte : les réglages restent dans ce navigateur."}
            </p>
          </CardContent>
        </Card>

        {/* Aperçu en direct */}
        <Card className="glass h-fit border-0">
          <CardHeader>
            <CardTitle>Aperçu en direct</CardTitle>
            <CardDescription>Rendu avec vos couleurs</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="overflow-hidden rounded-xl border">
              <div
                className="h-20"
                style={{
                  background: `linear-gradient(135deg, ${branding.primaryColor}, ${branding.secondaryColor})`,
                }}
              />
              <div className="space-y-3 p-4">
                <div className="flex items-center gap-2">
                  {branding.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={branding.logoUrl} alt="" className="h-6 w-6 rounded object-contain" />
                  ) : (
                    <span
                      className="h-6 w-6 rounded"
                      style={{ background: branding.primaryColor }}
                    />
                  )}
                  <span className="text-sm font-semibold">{branding.name || "Votre marque"}</span>
                  <Badge className="ml-auto">Aperçu</Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  Formation IA générative — Module 2 sur 4
                </p>
                <Progress value={54} />
                <Button variant="gradient" size="sm" className="w-full">
                  Continuer le cours
                </Button>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Toute l&apos;interface (boutons, barres de progression, dégradés)
              s&apos;adapte instantanément via les variables CSS.
            </p>
          </CardContent>
        </Card>
      </div>

      <OrgContactCard />
    </PageTransition>
  );
}
