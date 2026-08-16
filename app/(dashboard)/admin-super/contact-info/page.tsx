"use client";

import * as React from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Check, Mail, MapPin, MessageSquare, Phone, Plus, RefreshCw,
  Save, Trash2, AtSign, Globe, Linkedin, Twitter,
} from "lucide-react";
import { PageTransition } from "@/components/animations";
import { Button }   from "@/components/ui/button";
import { Input }    from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  loadContactInfo, saveContactInfo, resetContactInfo,
  DEFAULT_CONTACT, type ContactInfo, type ContactEmail, type ContactPhone,
} from "@/lib/contact-info";
import { cn } from "@/lib/utils";

function newId() { return crypto.randomUUID().slice(0, 8); }

// ── Champ de texte avec label ─────────────────────────────────────────────────
function Field({ label, value, onChange, placeholder, icon: Icon, type = "text" }: {
  label: string; value: string; onChange: (v: string) => void;
  placeholder?: string; icon?: React.ElementType; type?: string;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-sm font-medium text-gray-700">{label}</label>
      <div className="relative">
        {Icon && (
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
            <Icon className="h-4 w-4" />
          </span>
        )}
        <Input
          type={type}
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder={placeholder}
          className={cn(Icon && "pl-9")}
        />
      </div>
    </div>
  );
}

// ── Page principale ───────────────────────────────────────────────────────────
export default function ContactInfoPage() {
  const [info, setInfo]   = React.useState<ContactInfo>(DEFAULT_CONTACT);
  const [saved, setSaved] = React.useState(false);
  const [saving, setSaving]       = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);

  React.useEffect(() => {
    // Charger depuis localStorage immédiatement
    setInfo(loadContactInfo());
    // Puis écraser avec les données DB si disponibles
    fetch("/api/admin/super/contact", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => { if (d.contact) setInfo(d.contact as ContactInfo); })
      .catch(() => {});
  }, []);

  function update<K extends keyof ContactInfo>(key: K, val: ContactInfo[K]) {
    setInfo(prev => ({ ...prev, [key]: val }));
  }

  /* ── Emails ── */
  function addEmail() {
    setInfo(prev => ({
      ...prev,
      emails: [...prev.emails, { id: newId(), label: "Nouvel email", email: "" }],
    }));
  }
  function updateEmail(id: string, field: keyof ContactEmail, val: string) {
    setInfo(prev => ({ ...prev, emails: prev.emails.map(e => e.id === id ? { ...e, [field]: val } : e) }));
  }
  function removeEmail(id: string) {
    setInfo(prev => ({ ...prev, emails: prev.emails.filter(e => e.id !== id) }));
  }

  /* ── Téléphones ── */
  function addPhone() {
    setInfo(prev => ({
      ...prev,
      phones: [...prev.phones, { id: newId(), label: "Nouveau numéro", number: "" }],
    }));
  }
  function updatePhone(id: string, field: keyof ContactPhone, val: string) {
    setInfo(prev => ({ ...prev, phones: prev.phones.map(p => p.id === id ? { ...p, [field]: val } : p) }));
  }
  function removePhone(id: string) {
    setInfo(prev => ({ ...prev, phones: prev.phones.filter(p => p.id !== id) }));
  }

  async function handleSave() {
    // localStorage d'abord (affichage instantané sur CET appareil)
    saveContactInfo(info);
    setSaveError(null);
    setSaving(true);
    try {
      // Puis la base : c'est la SEULE source visible depuis un autre
      // appareil (mobile). Un échec ici doit être signalé, jamais avalé —
      // sinon on croit avoir enregistré alors que seul ce navigateur a la
      // nouvelle version.
      const res = await fetch("/api/admin/super/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(info),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(
          d.error ??
            (res.status === 401
              ? "Session expirée — reconnectez-vous puis réenregistrez."
              : `Erreur ${res.status}`)
        );
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      setSaveError(
        e instanceof Error
          ? `Enregistré sur cet appareil uniquement — la base a refusé : ${e.message}`
          : "Enregistré sur cet appareil uniquement — la base n'a pas répondu."
      );
    } finally {
      setSaving(false);
    }
  }
  function handleReset() {
    resetContactInfo();
    setInfo(DEFAULT_CONTACT);
  }

  return (
    <PageTransition>
      <div className="mx-auto max-w-3xl space-y-8 px-4 py-8">

        {/* En-tête */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0f1f3d] text-white shadow">
              <Phone className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-2xl font-extrabold text-[#0f1f3d]">Coordonnées de contact</h1>
              <p className="text-sm text-gray-500">Informations affichées sur la page Contact</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={handleReset} className="gap-1.5">
              <RefreshCw className="h-3.5 w-3.5" /> Réinitialiser
            </Button>
            <Button size="sm" onClick={handleSave} disabled={saving} className="gap-1.5 bg-[#0f1f3d] text-white hover:bg-[#1a3060]">
              {saved ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
              {saving ? "Enregistrement…" : saved ? "Enregistré !" : "Enregistrer"}
            </Button>
          </div>
        </div>

        {/* Nom de la société */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Informations générales</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Nom de la société" value={info.companyName} onChange={v => update("companyName", v)} placeholder="AI Darasa" icon={AtSign} />
            <Field label="Délai de réponse" value={info.responseTime} onChange={v => update("responseTime", v)} placeholder="Sous 24h ouvrées" icon={MessageSquare} />
          </CardContent>
        </Card>

        {/* Adresse */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-[#0f1f3d]" />
              <CardTitle className="text-base">Adresse</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field label="Rue / Adresse" value={info.address} onChange={v => update("address", v)} placeholder="123 Avenue de l'Innovation" />
            </div>
            <Field label="Code postal" value={info.postalCode} onChange={v => update("postalCode", v)} placeholder="75001" />
            <Field label="Ville" value={info.city} onChange={v => update("city", v)} placeholder="Paris" />
            <div className="sm:col-span-2">
              <Field label="Pays" value={info.country} onChange={v => update("country", v)} placeholder="France" />
            </div>
            <div className="sm:col-span-2">
              <Field label="URL Google Maps embed (optionnel)" value={info.mapUrl} onChange={v => update("mapUrl", v)} placeholder="https://www.google.com/maps/embed?..." icon={Globe} type="url" />
            </div>
          </CardContent>
        </Card>

        {/* Emails */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-[#0f1f3d]" />
                <CardTitle className="text-base">Adresses email</CardTitle>
              </div>
              <Button size="sm" variant="outline" onClick={addEmail} className="gap-1.5 h-8 text-xs">
                <Plus className="h-3.5 w-3.5" /> Ajouter
              </Button>
            </div>
            <CardDescription>Vous pouvez ajouter plusieurs emails avec des libellés distincts.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <AnimatePresence>
              {info.emails.map(em => (
                <motion.div
                  key={em.id}
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="grid gap-3 rounded-xl border border-gray-100 bg-gray-50 p-3 sm:grid-cols-[160px_1fr_auto]"
                >
                  <Input
                    value={em.label}
                    onChange={e => updateEmail(em.id, "label", e.target.value)}
                    placeholder="Libellé (ex: Support)"
                    className="text-sm"
                  />
                  <Input
                    type="email"
                    value={em.email}
                    onChange={e => updateEmail(em.id, "email", e.target.value)}
                    placeholder="email@exemple.com"
                    className="text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => removeEmail(em.id)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-500 transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </motion.div>
              ))}
            </AnimatePresence>
            {info.emails.length === 0 && (
              <p className="py-2 text-center text-sm text-gray-400">Aucune adresse email. Cliquez sur + Ajouter.</p>
            )}
          </CardContent>
        </Card>

        {/* Téléphones */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-[#0f1f3d]" />
                <CardTitle className="text-base">Numéros de téléphone</CardTitle>
              </div>
              <Button size="sm" variant="outline" onClick={addPhone} className="gap-1.5 h-8 text-xs">
                <Plus className="h-3.5 w-3.5" /> Ajouter
              </Button>
            </div>
            <CardDescription>Principal, WhatsApp, Service commercial…</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <AnimatePresence>
              {info.phones.map(ph => (
                <motion.div
                  key={ph.id}
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="grid gap-3 rounded-xl border border-gray-100 bg-gray-50 p-3 sm:grid-cols-[160px_1fr_auto]"
                >
                  <Input
                    value={ph.label}
                    onChange={e => updatePhone(ph.id, "label", e.target.value)}
                    placeholder="Libellé (ex: WhatsApp)"
                    className="text-sm"
                  />
                  <Input
                    type="tel"
                    value={ph.number}
                    onChange={e => updatePhone(ph.id, "number", e.target.value)}
                    placeholder="+33 6 12 34 56 78"
                    className="text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => removePhone(ph.id)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-500 transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </motion.div>
              ))}
            </AnimatePresence>
            {info.phones.length === 0 && (
              <p className="py-2 text-center text-sm text-gray-400">Aucun numéro. Cliquez sur + Ajouter.</p>
            )}
          </CardContent>
        </Card>

        {/* Réseaux sociaux */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Réseaux sociaux</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="LinkedIn" value={info.linkedin} onChange={v => update("linkedin", v)} placeholder="https://linkedin.com/company/…" icon={Linkedin} type="url" />
            <Field label="Twitter / X" value={info.twitter} onChange={v => update("twitter", v)} placeholder="https://twitter.com/…" icon={Twitter} type="url" />
          </CardContent>
        </Card>

        {/* Boutons bas */}
        <div className="flex flex-wrap justify-end gap-3 pb-4">
          <Button variant="outline" onClick={handleReset} className="gap-1.5">
            <RefreshCw className="h-4 w-4" /> Réinitialiser
          </Button>
          <Button onClick={handleSave} disabled={saving} className="gap-1.5 bg-[#0f1f3d] px-6 text-white hover:bg-[#1a3060]">
            {saved ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}
            {saving ? "Enregistrement…" : saved ? "Enregistré !" : "Enregistrer les modifications"}
          </Button>
        </div>

        {saveError && (
          <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            ⚠ {saveError}
            <br />
            <span className="text-xs">
              Les autres appareils (mobile, autre navigateur) continueront d&apos;afficher
              l&apos;ancienne version tant que l&apos;enregistrement en base n&apos;a pas abouti.
            </span>
          </p>
        )}

        {saved && !saveError && (
          <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            ✓ Enregistré en base — les modifications sont visibles sur tous vos appareils.
          </p>
        )}

      </div>
    </PageTransition>
  );
}
