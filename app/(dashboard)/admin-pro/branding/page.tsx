"use client";

import * as React from "react";
import { Palette, RotateCcw, Upload } from "lucide-react";
import { PageTransition } from "@/components/animations";
import { useBranding } from "@/components/branding-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";

export default function BrandingPage() {
  const { branding, setBranding, resetBranding } = useBranding();
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  function onLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    // En production : upload vers Supabase Storage puis sauvegarde de l'URL publique
    const reader = new FileReader();
    reader.onload = () => setBranding({ logoUrl: reader.result as string });
    reader.readAsDataURL(file);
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
              <Label>Domaine autorisé (embed)</Label>
              <Input
                value={branding.domain}
                onChange={(e) => setBranding({ domain: e.target.value })}
                placeholder="votre-site.fr"
              />
              <p className="text-xs text-muted-foreground">
                L&apos;iframe d&apos;export ne fonctionnera que sur ce domaine.
              </p>
            </div>

            <Button variant="outline" onClick={resetBranding}>
              <RotateCcw className="h-4 w-4" /> Réinitialiser
            </Button>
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
    </PageTransition>
  );
}
