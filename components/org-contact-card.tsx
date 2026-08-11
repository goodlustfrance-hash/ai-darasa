"use client";

import * as React from "react";
import { Check, Loader2, MapPin, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// ============================================================
// Coordonnées de l'organisation — toutes facultatives.
//
// L'adresse de contact n'est pas cosmétique : c'est par elle que passent les
// notifications quand l'organisation n'a plus d'administrateur actif. Sans
// elle, une demande d'inscription d'étudiant n'atteignait plus personne.
//
// Ce panneau vit à côté de la marque blanche mais ne passe pas par son
// fournisseur : celui-ci ne transporte que le logo et les couleurs, qui
// s'appliquent en direct à toute l'interface.
// ============================================================

interface Coordonnees {
  address: string;
  country: string;
  phone: string;
  contactEmail: string;
}

const VIDE: Coordonnees = { address: "", country: "", phone: "", contactEmail: "" };

export function OrgContactCard() {
  const [valeurs, setValeurs] = React.useState<Coordonnees>(VIDE);
  const [chargement, setChargement] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [etat, setEtat] = React.useState<{ ok: boolean; message: string } | null>(null);
  const [sansOrg, setSansOrg] = React.useState(false);

  React.useEffect(() => {
    fetch("/api/admin/branding", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!d?.branding) {
          setSansOrg(true);
          return;
        }
        setValeurs({
          address: d.branding.address ?? "",
          country: d.branding.country ?? "",
          phone: d.branding.phone ?? "",
          contactEmail: d.branding.contactEmail ?? "",
        });
      })
      .catch(() => setSansOrg(true))
      .finally(() => setChargement(false));
  }, []);

  React.useEffect(() => {
    if (!etat?.ok) return;
    const t = setTimeout(() => setEtat(null), 3000);
    return () => clearTimeout(t);
  }, [etat]);

  async function enregistrer() {
    setBusy(true);
    setEtat(null);
    try {
      const res = await fetch("/api/admin/branding", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(valeurs),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Enregistrement impossible.");
      setEtat({ ok: true, message: "Coordonnées enregistrées." });
    } catch (e) {
      setEtat({ ok: false, message: e instanceof Error ? e.message : "Erreur inattendue." });
    } finally {
      setBusy(false);
    }
  }

  if (sansOrg) return null;

  return (
    <Card className="glass border-0">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MapPin className="h-5 w-5 text-primary" /> Coordonnées
        </CardTitle>
        <CardDescription>
          L&apos;adresse et le pays sont exigés : ils figurent sur vos attestations
          et vos factures. Le reste est à votre convenance.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {chargement ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Chargement…
          </p>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-[1fr_240px]">
              <div className="space-y-2">
                <Label htmlFor="org-address">Adresse *</Label>
                <Input
                  id="org-address"
                  value={valeurs.address}
                  onChange={(e) => setValeurs({ ...valeurs, address: e.target.value })}
                  placeholder="12 rue des Écoles, 75005 Paris"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="org-country">Pays *</Label>
                <Input
                  id="org-country"
                  value={valeurs.country}
                  onChange={(e) => setValeurs({ ...valeurs, country: e.target.value })}
                  placeholder="France"
                  required
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="org-phone">Téléphone</Label>
                <Input
                  id="org-phone"
                  type="tel"
                  value={valeurs.phone}
                  onChange={(e) => setValeurs({ ...valeurs, phone: e.target.value })}
                  placeholder="+33 1 23 45 67 89"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="org-mail">Email de contact</Label>
                <Input
                  id="org-mail"
                  type="email"
                  value={valeurs.contactEmail}
                  onChange={(e) => setValeurs({ ...valeurs, contactEmail: e.target.value })}
                  placeholder="contact@votre-organisme.fr"
                />
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Les demandes d&apos;inscription y sont aussi envoyées — utile si
                  plusieurs personnes suivent les validations.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="gradient"
                onClick={enregistrer}
                disabled={busy || !valeurs.address.trim() || !valeurs.country.trim()}
              >
                <Save className="h-4 w-4" />
                {busy ? "Enregistrement…" : "Enregistrer mes coordonnées"}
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
          </>
        )}
      </CardContent>
    </Card>
  );
}
