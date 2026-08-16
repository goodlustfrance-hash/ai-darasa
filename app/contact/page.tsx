"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  CheckCircle2, Linkedin, Mail, MapPin, MessageSquare, Phone, Send, Twitter,
} from "lucide-react";
import { EnTeteSite, PiedDePageSite } from "@/components/landing/chrome";
import { DegradeOrganique } from "@/components/landing/mesh-gradient";
import { CarteLumineuse, Reveal, TitreRevele } from "@/components/landing/primitives";
import { loadContactInfo, type ContactInfo } from "@/lib/contact-info";
import {
  DEFAULT_SETTINGS,
  fetchHomepageSettings,
  loadHomepageSettings,
} from "@/lib/homepage-settings";

// ============================================================
// Page Contact.
//
// Reprend la charte de l'accueil : fond noir, dégradé organique, cartes de
// verre, même en-tête et même pied de page. Elle était restée en blanc avec
// l'ancien bleu marine et l'orange — arriver dessus depuis l'accueil donnait
// l'impression de changer de site.
//
// Le contenu, lui, ne bouge pas : mêmes champs, même envoi, mêmes
// coordonnées lues depuis l'administration.
// ============================================================

const SUJETS = [
  "Demande commerciale",
  "Support technique",
  "Partenariat",
  "Formation sur mesure",
  "Autre",
];

const CHAMP =
  "w-full rounded-xl border border-white/[0.10] bg-white/[0.03] px-4 py-3 text-[14.5px] text-white placeholder:text-white/25 transition-colors focus:border-white/25 focus:outline-none focus:ring-2 focus:ring-white/15";

export default function PageContact() {
  const [form, setForm] = React.useState({ name: "", email: "", subject: "", message: "" });
  const [envoye, setEnvoye] = React.useState(false);
  const [envoiEnCours, setEnvoiEnCours] = React.useState(false);
  const [erreur, setErreur] = React.useState("");
  const [info, setInfo] = React.useState<ContactInfo | null>(null);
  const [accent, setAccent] = React.useState(DEFAULT_SETTINGS.accentColor);

  React.useEffect(() => {
    // localStorage en premier (instantané), puis la base — seule source
    // disponible depuis un appareil qui n'a jamais servi à l'édition.
    setInfo(loadContactInfo());
    fetch("/api/public/contact", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        const c = typeof d.contact === "string" ? JSON.parse(d.contact) : d.contact;
        // Une donnée partielle ferait planter le rendu (ci.emails.filter…)
        if (c && typeof c === "object") {
          setInfo({ ...c, emails: c.emails ?? [], phones: c.phones ?? [] } as ContactInfo);
        }
      })
      .catch(() => {});

    setAccent(loadHomepageSettings().accentColor || DEFAULT_SETTINGS.accentColor);
    fetchHomepageSettings()
      .then((s) => setAccent(s.accentColor || DEFAULT_SETTINGS.accentColor))
      .catch(() => {});
  }, []);

  // Même précaution que sur l'accueil : le document lui-même doit être noir,
  // sinon le rebond de défilement découvre du blanc sous la page.
  React.useEffect(() => {
    const html = document.documentElement;
    const { body } = document;
    const avant = { html: html.style.backgroundColor, body: body.style.backgroundColor };
    html.style.backgroundColor = "#000";
    body.style.backgroundColor = "#000";
    return () => {
      html.style.backgroundColor = avant.html;
      body.style.backgroundColor = avant.body;
    };
  }, []);

  function set(champ: string, valeur: string) {
    setForm((f) => ({ ...f, [champ]: valeur }));
  }

  async function soumettre(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name || !form.email || !form.message) {
      setErreur("Veuillez remplir tous les champs obligatoires.");
      return;
    }
    setEnvoiEnCours(true);
    setErreur("");
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (res.ok) setEnvoye(true);
      else setErreur("Une erreur s'est produite. Veuillez réessayer.");
    } catch {
      setErreur("Le serveur est injoignable. Vérifiez votre connexion et réessayez.");
    } finally {
      setEnvoiEnCours(false);
    }
  }

  const ci = info;
  const societe = ci?.companyName ?? "AI Darasa";

  return (
    <div className="min-h-screen overflow-x-hidden bg-black text-white antialiased">
      <EnTeteSite accent={accent} />

      {/* ---- Héros ---- */}
      <section className="relative isolate overflow-hidden bg-black pb-16 pt-36 sm:pt-44">
        <DegradeOrganique intensite={0.6} />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-b from-transparent to-black"
        />
        <div className="relative mx-auto max-w-3xl px-6 text-center">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.04] px-4 py-1.5 text-[12px] font-medium text-white/70 backdrop-blur-sm"
          >
            <MessageSquare className="h-3.5 w-3.5" style={{ color: accent }} />
            Contactez-nous
          </motion.div>

          <TitreRevele
            texte="Parlons de votre projet de formation."
            className="text-balance text-[2.2rem] font-semibold leading-[1.08] tracking-[-0.03em] text-white sm:text-5xl"
          />

          <Reveal delay={0.2}>
            <p className="mx-auto mt-5 max-w-xl text-[15px] leading-relaxed text-white/50">
              Notre équipe vous répond
              {ci?.responseTime ? ` ${ci.responseTime.toLowerCase()}` : " sous 24 h"}. Pour toute
              question sur la plateforme, un partenariat ou une formation sur mesure.
            </p>
          </Reveal>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-6 pb-24">
        <div className="grid gap-6 lg:grid-cols-[1fr_25rem]">
          {/* ---- Formulaire ---- */}
          <Reveal>
            <CarteLumineuse className="h-full p-7 sm:p-9">
              {envoye ? (
                <div className="flex flex-col items-center gap-5 py-10 text-center">
                  <span
                    className="flex h-16 w-16 items-center justify-center rounded-full"
                    style={{ background: `color-mix(in srgb, ${accent} 20%, transparent)` }}
                  >
                    <CheckCircle2 className="h-8 w-8" style={{ color: accent }} />
                  </span>
                  <h2 className="text-2xl font-semibold tracking-[-0.02em]">Message envoyé</h2>
                  <p className="max-w-sm text-[14.5px] text-white/50">
                    Merci. Notre équipe vous répondra à l&apos;adresse{" "}
                    <strong className="font-medium text-white/80">{form.email}</strong>.
                  </p>
                  <Link
                    href="/"
                    className="mt-2 rounded-full px-6 py-3 text-[14px] font-semibold text-white transition-transform hover:scale-[1.03]"
                    style={{ background: accent }}
                  >
                    Retour à l&apos;accueil
                  </Link>
                </div>
              ) : (
                <form onSubmit={soumettre} className="space-y-5">
                  <h2 className="text-xl font-semibold tracking-[-0.01em]">
                    Envoyez-nous un message
                  </h2>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label htmlFor="c-nom" className="block text-[13px] font-medium text-white/60">
                        Nom complet <span style={{ color: accent }}>*</span>
                      </label>
                      <input
                        id="c-nom"
                        value={form.name}
                        onChange={(e) => set("name", e.target.value)}
                        placeholder="Marie Dupont"
                        autoComplete="name"
                        required
                        className={CHAMP}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="c-email" className="block text-[13px] font-medium text-white/60">
                        Adresse e-mail <span style={{ color: accent }}>*</span>
                      </label>
                      <input
                        id="c-email"
                        type="email"
                        value={form.email}
                        onChange={(e) => set("email", e.target.value)}
                        placeholder="vous@organisme.fr"
                        autoComplete="email"
                        required
                        className={CHAMP}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="block text-[13px] font-medium text-white/60">Sujet</span>
                    <div className="flex flex-wrap gap-2">
                      {SUJETS.map((s) => {
                        const choisi = form.subject === s;
                        return (
                          <button
                            key={s}
                            type="button"
                            aria-pressed={choisi}
                            onClick={() => set("subject", choisi ? "" : s)}
                            className="rounded-full border px-3.5 py-1.5 text-[12.5px] font-medium transition-colors"
                            style={
                              choisi
                                ? { borderColor: accent, background: `color-mix(in srgb, ${accent} 22%, transparent)`, color: "#fff" }
                                : { borderColor: "rgba(255,255,255,.10)", color: "rgba(255,255,255,.55)" }
                            }
                          >
                            {s}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="c-msg" className="block text-[13px] font-medium text-white/60">
                      Message <span style={{ color: accent }}>*</span>
                    </label>
                    <textarea
                      id="c-msg"
                      value={form.message}
                      onChange={(e) => set("message", e.target.value)}
                      placeholder="Décrivez votre projet, vos questions ou vos besoins en formation…"
                      rows={6}
                      required
                      className={`${CHAMP} resize-y`}
                    />
                  </div>

                  {erreur && (
                    <p
                      role="alert"
                      className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2.5 text-[13.5px] text-rose-200"
                    >
                      {erreur}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={envoiEnCours}
                    className="flex w-full items-center justify-center gap-2 rounded-full px-6 py-3.5 text-[14.5px] font-semibold text-white transition-transform hover:scale-[1.01] active:scale-[0.99] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
                    style={{ background: accent }}
                  >
                    {envoiEnCours ? (
                      <>
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                        Envoi en cours…
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4" />
                        Envoyer le message
                      </>
                    )}
                  </button>
                </form>
              )}
            </CarteLumineuse>
          </Reveal>

          {/* ---- Coordonnées ---- */}
          <Reveal delay={0.1} className="space-y-4">
            <CarteLumineuse couleur="#22d3ee" className="p-7">
              <h3 className="mb-6 text-lg font-semibold tracking-[-0.01em]">
                Informations de contact
              </h3>

              <div className="space-y-5">
                {(ci?.emails ?? [])
                  .filter((e) => e.email)
                  .map((em) => (
                    <Coordonnee key={em.id} icone={Mail} libelle={em.label} accent={accent}>
                      <a href={`mailto:${em.email}`} className="hover:text-white">
                        {em.email}
                      </a>
                    </Coordonnee>
                  ))}

                {(ci?.phones ?? [])
                  .filter((p) => p.number)
                  .map((ph) => (
                    <Coordonnee key={ph.id} icone={Phone} libelle={ph.label} accent={accent}>
                      <a href={`tel:${ph.number}`} className="hover:text-white">
                        {ph.number}
                      </a>
                    </Coordonnee>
                  ))}

                {ci && (ci.address || ci.city) && (
                  <Coordonnee icone={MapPin} libelle="Adresse" accent={accent}>
                    {[ci.address, ci.postalCode, ci.city, ci.country].filter(Boolean).join(", ")}
                  </Coordonnee>
                )}

                {ci?.responseTime && (
                  <Coordonnee icone={MessageSquare} libelle="Réponse" accent={accent}>
                    {ci.responseTime}
                  </Coordonnee>
                )}

                {(ci?.linkedin || ci?.twitter) && (
                  <div className="flex gap-2 border-t border-white/[0.08] pt-5">
                    {ci?.linkedin && (
                      <a
                        href={ci.linkedin}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="LinkedIn"
                        className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.08] text-white/60 transition-colors hover:border-white/25 hover:text-white"
                      >
                        <Linkedin className="h-4 w-4" />
                      </a>
                    )}
                    {ci?.twitter && (
                      <a
                        href={ci.twitter}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="X / Twitter"
                        className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.08] text-white/60 transition-colors hover:border-white/25 hover:text-white"
                      >
                        <Twitter className="h-4 w-4" />
                      </a>
                    )}
                  </div>
                )}
              </div>
            </CarteLumineuse>

            {ci?.mapUrl && (
              <div className="overflow-hidden rounded-3xl border border-white/[0.08]">
                <iframe
                  src={ci.mapUrl}
                  title="Plan d'accès"
                  width="100%"
                  height="220"
                  loading="lazy"
                  className="border-0"
                />
              </div>
            )}
          </Reveal>
        </div>
      </main>

      <PiedDePageSite societe={societe} />
    </div>
  );
}

function Coordonnee({
  icone: Icone,
  libelle,
  accent,
  children,
}: {
  icone: React.ElementType;
  libelle: string;
  accent: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/[0.08]"
        style={{ background: `color-mix(in srgb, ${accent} 16%, transparent)` }}
      >
        <Icone className="h-4 w-4" style={{ color: accent }} />
      </span>
      <div className="min-w-0">
        <p className="text-[11.5px] uppercase tracking-[0.1em] text-white/35">{libelle}</p>
        <p className="mt-0.5 break-words text-[14px] font-medium text-white/75 transition-colors">
          {children}
        </p>
      </div>
    </div>
  );
}
