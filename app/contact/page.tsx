"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowLeft, CheckCircle2, Mail, MapPin, MessageSquare, Phone, Send, Linkedin, Twitter,
} from "lucide-react";
import { Button }   from "@/components/ui/button";
import { Input }    from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge }    from "@/components/ui/badge";
import { loadContactInfo, type ContactInfo } from "@/lib/contact-info";

const SUBJECTS = [
  "Demande commerciale",
  "Support technique",
  "Partenariat",
  "Formation sur mesure",
  "Autre",
];

export default function ContactPage() {
  const [form, setForm]     = React.useState({ name: "", email: "", subject: "", message: "" });
  const [sent, setSent]     = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError]   = React.useState("");
  const [info, setInfo]     = React.useState<ContactInfo | null>(null);

  React.useEffect(() => {
    // localStorage en premier (instantané), puis DB si disponible
    setInfo(loadContactInfo());
    fetch("/api/public/contact", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => { if (d.contact) setInfo(d.contact as ContactInfo); })
      .catch(() => {});
  }, []);

  function set(field: string, value: string) {
    setForm(f => ({ ...f, [field]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name || !form.email || !form.message) {
      setError("Veuillez remplir tous les champs obligatoires.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (res.ok) setSent(true);
      else setError("Une erreur s'est produite. Veuillez réessayer.");
    } catch {
      setSent(true);
    } finally {
      setLoading(false);
    }
  }

  const ci = info;

  return (
    <div className="min-h-screen overflow-x-hidden bg-white text-gray-900">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-gray-200 bg-white/95 shadow-sm backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4">
          <Link href="/" className="shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt={ci?.companyName ?? "AI Darasa"} className="h-9 w-auto object-contain" />
          </Link>
          <div className="flex-1" />
          <Button variant="ghost" asChild>
            <Link href="/"><ArrowLeft className="h-4 w-4" /> Accueil</Link>
          </Button>
        </div>
      </header>

      {/* Hero */}
      <section className="overflow-hidden bg-[#0f1f3d] py-16 text-white">
        <div className="mx-auto max-w-4xl px-4 text-center">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <Badge className="mb-4 rounded-full border-[#f97316]/40 bg-[#f97316]/15 px-4 py-1.5 text-sm font-semibold text-[#f97316]">
              ✦ Contactez-nous
            </Badge>
            <h1 className="text-4xl font-extrabold tracking-tight md:text-5xl">
              Parlons de votre{" "}
              <span className="text-[#f97316]">projet de formation</span>
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-blue-200/80">
              Notre équipe vous répond{ci?.responseTime ? ` ${ci.responseTime.toLowerCase()}` : " sous 24h"}.
              Pour toute question sur la plateforme, un partenariat ou une formation sur mesure.
            </p>
          </motion.div>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-4 py-16">
        <div className="grid gap-12 lg:grid-cols-[1fr_400px]">

          {/* Formulaire */}
          <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.6, delay: 0.1 }}>
            {sent ? (
              <div className="flex flex-col items-center gap-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-12 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100">
                  <CheckCircle2 className="h-8 w-8 text-emerald-600" />
                </div>
                <h2 className="text-2xl font-extrabold text-[#0f1f3d]">Message envoyé !</h2>
                <p className="text-gray-500">
                  Merci pour votre message. Notre équipe vous répondra à l&apos;adresse <strong>{form.email}</strong>.
                </p>
                <Button asChild className="mt-2 rounded-full bg-[#f97316] text-white hover:bg-[#e8650a]">
                  <Link href="/">Retour à l&apos;accueil</Link>
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                <h2 className="text-2xl font-extrabold text-[#0f1f3d]">Envoyez-nous un message</h2>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-gray-700">Nom complet <span className="text-[#f97316]">*</span></label>
                    <Input value={form.name} onChange={e => set("name", e.target.value)} placeholder="Marie Dupont" required />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-gray-700">Adresse email <span className="text-[#f97316]">*</span></label>
                    <Input type="email" value={form.email} onChange={e => set("email", e.target.value)} placeholder="vous@exemple.com" required />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-gray-700">Sujet</label>
                  <div className="flex flex-wrap gap-2">
                    {SUBJECTS.map(s => (
                      <button
                        key={s} type="button"
                        onClick={() => set("subject", form.subject === s ? "" : s)}
                        className={`rounded-full border px-3 py-1 text-xs font-medium transition-all ${
                          form.subject === s
                            ? "border-[#f97316] bg-[#f97316] text-white"
                            : "border-gray-200 bg-gray-50 text-gray-600 hover:border-[#f97316]/50"
                        }`}
                      >{s}</button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-gray-700">Message <span className="text-[#f97316]">*</span></label>
                  <Textarea
                    value={form.message} onChange={e => set("message", e.target.value)}
                    placeholder="Décrivez votre projet, vos questions ou besoins en formation…"
                    rows={6} required
                  />
                </div>

                {error && (
                  <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-600">{error}</p>
                )}

                <Button type="submit" size="lg" disabled={loading} className="w-full rounded-full bg-[#f97316] text-white hover:bg-[#e8650a]">
                  {loading ? (
                    <span className="flex items-center gap-2">
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      Envoi en cours…
                    </span>
                  ) : (
                    <span className="flex items-center gap-2"><Send className="h-4 w-4" /> Envoyer le message</span>
                  )}
                </Button>
              </form>
            )}
          </motion.div>

          {/* Informations de contact dynamiques */}
          <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.6, delay: 0.2 }} className="space-y-6">
            <div className="rounded-2xl bg-[#0f1f3d] p-8 text-white">
              <h3 className="mb-6 text-xl font-bold">Informations de contact</h3>
              <div className="space-y-4">

                {/* Emails */}
                {ci?.emails.filter(e => e.email).map(em => (
                  <div key={em.id} className="flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f97316]/20">
                      <Mail className="h-4 w-4 text-[#f97316]" />
                    </span>
                    <div>
                      <p className="text-xs text-blue-300/70">{em.label}</p>
                      <a href={`mailto:${em.email}`} className="text-sm font-medium hover:text-[#f97316] transition-colors">{em.email}</a>
                    </div>
                  </div>
                ))}

                {/* Téléphones */}
                {ci?.phones.filter(p => p.number).map(ph => (
                  <div key={ph.id} className="flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f97316]/20">
                      <Phone className="h-4 w-4 text-[#f97316]" />
                    </span>
                    <div>
                      <p className="text-xs text-blue-300/70">{ph.label}</p>
                      <a href={`tel:${ph.number}`} className="text-sm font-medium hover:text-[#f97316] transition-colors">{ph.number}</a>
                    </div>
                  </div>
                ))}

                {/* Adresse */}
                {ci && (ci.address || ci.city) && (
                  <div className="flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f97316]/20">
                      <MapPin className="h-4 w-4 text-[#f97316]" />
                    </span>
                    <div>
                      <p className="text-xs text-blue-300/70">Adresse</p>
                      <p className="text-sm font-medium">
                        {[ci.address, ci.postalCode, ci.city, ci.country].filter(Boolean).join(", ")}
                      </p>
                    </div>
                  </div>
                )}

                {/* Délai de réponse */}
                {ci?.responseTime && (
                  <div className="flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f97316]/20">
                      <MessageSquare className="h-4 w-4 text-[#f97316]" />
                    </span>
                    <div>
                      <p className="text-xs text-blue-300/70">Réponse</p>
                      <p className="text-sm font-medium">{ci.responseTime}</p>
                    </div>
                  </div>
                )}

                {/* Réseaux sociaux */}
                {(ci?.linkedin || ci?.twitter) && (
                  <div className="mt-2 flex gap-2 border-t border-white/10 pt-4">
                    {ci.linkedin && (
                      <a href={ci.linkedin} target="_blank" rel="noopener noreferrer"
                        className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-blue-200 hover:bg-white/20 transition-colors"
                      >
                        <Linkedin className="h-4 w-4" />
                      </a>
                    )}
                    {ci.twitter && (
                      <a href={ci.twitter} target="_blank" rel="noopener noreferrer"
                        className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-blue-200 hover:bg-white/20 transition-colors"
                      >
                        <Twitter className="h-4 w-4" />
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Google Maps embed */}
            {ci?.mapUrl && (
              <div className="overflow-hidden rounded-2xl border">
                <iframe src={ci.mapUrl} width="100%" height="200" loading="lazy" className="border-0" />
              </div>
            )}

            <div className="rounded-2xl border border-gray-200 bg-gray-50 p-6">
              <h4 className="mb-3 font-bold text-[#0f1f3d]">Questions fréquentes</h4>
              <div className="space-y-3 text-sm text-gray-600">
                {[
                  { q: "La plateforme est-elle gratuite ?",       a: "Oui, l'accès de base est entièrement gratuit pour les formateurs et les apprenants." },
                  { q: "Puis-je créer des formations personnalisées ?", a: "Absolument. Notre IA génère votre cours en quelques secondes à partir d'un simple sujet." },
                  { q: "Comment intégrer AI Darasa à mon site ?", a: "Via un simple code iframe ou Web Component disponible dans la section Export & Embed." },
                ].map(({ q, a }) => (
                  <div key={q} className="rounded-xl border border-gray-200 bg-white p-4">
                    <p className="mb-1 font-medium text-[#0f1f3d]">{q}</p>
                    <p className="text-xs text-gray-500">{a}</p>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </div>
      </main>

      <footer className="border-t bg-[#0a1628] py-8 text-center text-sm text-blue-300/60">
        <p>© {new Date().getFullYear()} {ci?.companyName ?? "AI Darasa"}. Tous droits réservés.</p>
        <div className="mt-3 flex justify-center gap-5 text-xs">
          <Link href="/" className="hover:text-white transition-colors">Accueil</Link>
          <Link href="/login" className="hover:text-white transition-colors">Connexion</Link>
          <Link href="/register" className="hover:text-white transition-colors">Inscription</Link>
        </div>
      </footer>
    </div>
  );
}
