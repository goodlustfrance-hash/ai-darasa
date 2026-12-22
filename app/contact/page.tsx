"use client";

import { Academie } from "@/components/landing/academie";

import * as React from "react";
import Link from "next/link";
import {
  CheckCircle2, Linkedin, Mail, MapPin, MessageSquare, Phone, Send, Twitter,
} from "lucide-react";
import { CoqueSite } from "@/components/landing/chrome";
import { loadContactInfo, type ContactInfo } from "@/lib/contact-info";
import {
  DEFAULT_SETTINGS,
  fetchHomepageSettings,
  loadHomepageSettings,
} from "@/lib/homepage-settings";

// ============================================================
// Page Contact.
//
// Même charte que le reste du site public, par la même coque. Le contenu
// ne bouge pas : mêmes champs, même envoi, mêmes coordonnées lues depuis
// l'administration.
// ============================================================

const SUJETS = [
  "Demande commerciale",
  "Support technique",
  "Partenariat",
  "Formation sur mesure",
  "Autre",
];

export default function PageContact() {
  const [form, setForm] = React.useState({ name: "", email: "", subject: "", message: "" });
  const [envoye, setEnvoye] = React.useState(false);
  const [envoiEnCours, setEnvoiEnCours] = React.useState(false);
  const [erreur, setErreur] = React.useState("");
  const [info, setInfo] = React.useState<ContactInfo | null>(null);
  const [accent, setAccent] = React.useState<string | undefined>(undefined);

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

    // L'orange du logo par défaut ; la couleur du Super Admin s'il en a choisi une.
    const retenir = (couleur?: string) => {
      const c = couleur?.toLowerCase();
      setAccent(c && c !== DEFAULT_SETTINGS.accentColor.toLowerCase() && c !== "#d5ee8d" ? couleur : undefined);
    };
    retenir(loadHomepageSettings().accentColor);
    fetchHomepageSettings()
      .then((s) => retenir(s.accentColor))
      .catch(() => {});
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

  return (
    <CoqueSite accent={accent}>
      <section className="drs-page-tete">
        <Academie sujet="casque" />
        <div className="drs-shell drs-entree">
          <span className="drs-pastille drs-pastille--blanc">
            <MessageSquare size={15} aria-hidden />
            Contactez-nous
          </span>
          <h1 className="drs-h1" style={{ marginTop: "1.1rem", maxWidth: "14ch" }}>
            Parlons de votre projet de formation.
          </h1>
          <p className="drs-chapeau">
            Notre équipe vous répond
            {ci?.responseTime ? ` ${ci.responseTime.toLowerCase()}` : " sous 24 h"}. Pour toute
            question sur la plateforme, un partenariat ou une formation sur mesure.
          </p>
        </div>
      </section>

      <section style={{ paddingBottom: "clamp(4rem, 8vw, 6.5rem)" }}>
        <div className="drs-shell drs-contact">
          {/* ---- Formulaire ---- */}
          <div className="drs-contact-formulaire">
            {envoye ? (
              <div className="drs-contact-merci">
                <span className="drs-tampon" style={{ position: "static" }} aria-hidden>
                  <span>
                    <CheckCircle2 size={24} />
                    Reçu
                  </span>
                </span>
                <h2 className="drs-h2">Message envoyé</h2>
                <p className="drs-chapeau">
                  Merci. Notre équipe vous répondra à l&apos;adresse{" "}
                  <strong data-no-translate>{form.email}</strong>.
                </p>
                <Link href="/" className="drs-btn">
                  Retour à l&apos;accueil
                </Link>
              </div>
            ) : (
              <form onSubmit={soumettre} style={{ display: "grid", gap: "1.3rem" }}>
                <h2 className="drs-h3">Envoyez-nous un message</h2>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="c-nom" className="drs-libelle">
                      Nom complet <span style={{ color: "var(--drs-accent)" }}>*</span>
                    </label>
                    <input
                      id="c-nom"
                      className="drs-champ"
                      value={form.name}
                      onChange={(e) => set("name", e.target.value)}
                      placeholder="Marie Dupont"
                      autoComplete="name"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="c-email" className="drs-libelle">
                      Adresse e-mail <span style={{ color: "var(--drs-accent)" }}>*</span>
                    </label>
                    <input
                      id="c-email"
                      type="email"
                      className="drs-champ"
                      value={form.email}
                      onChange={(e) => set("email", e.target.value)}
                      placeholder="vous@organisme.fr"
                      autoComplete="email"
                      required
                    />
                  </div>
                </div>

                <div>
                  <span className="drs-libelle" id="c-sujet">
                    Sujet
                  </span>
                  <div className="drs-filtres" style={{ marginTop: 0 }} role="group" aria-labelledby="c-sujet">
                    {SUJETS.map((s) => {
                      const choisi = form.subject === s;
                      return (
                        <button
                          key={s}
                          type="button"
                          className="drs-filtre"
                          aria-pressed={choisi}
                          onClick={() => set("subject", choisi ? "" : s)}
                        >
                          {s}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label htmlFor="c-msg" className="drs-libelle">
                    Message <span style={{ color: "var(--drs-accent)" }}>*</span>
                  </label>
                  <textarea
                    id="c-msg"
                    className="drs-champ"
                    style={{ resize: "vertical" }}
                    value={form.message}
                    onChange={(e) => set("message", e.target.value)}
                    placeholder="Décrivez votre projet, vos questions ou vos besoins en formation…"
                    rows={6}
                    required
                  />
                </div>

                {erreur && (
                  <p role="alert" className="drs-alerte">
                    {erreur}
                  </p>
                )}

                <button type="submit" disabled={envoiEnCours} className="drs-btn drs-btn--large">
                  {envoiEnCours ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" aria-hidden />
                      Envoi en cours…
                    </>
                  ) : (
                    <>
                      <Send size={17} aria-hidden />
                      Envoyer le message
                    </>
                  )}
                </button>
              </form>
            )}
          </div>

          {/* ---- Coordonnées : saisies par le Super Admin, donc jamais traduites ---- */}
          <aside className="drs-contact-fiche">
            <h2 className="drs-h3">Informations de contact</h2>

            <div style={{ display: "grid", gap: "1.2rem", marginTop: "1.4rem" }}>
              {(ci?.emails ?? [])
                .filter((e) => e.email)
                .map((em) => (
                  <Coordonnee key={em.id} icone={Mail} libelle={em.label}>
                    <a href={`mailto:${em.email}`} data-no-translate>
                      {em.email}
                    </a>
                  </Coordonnee>
                ))}

              {(ci?.phones ?? [])
                .filter((p) => p.number)
                .map((ph) => (
                  <Coordonnee key={ph.id} icone={Phone} libelle={ph.label}>
                    <a href={`tel:${ph.number}`} data-no-translate>
                      {ph.number}
                    </a>
                  </Coordonnee>
                ))}

              {ci && (ci.address || ci.city) && (
                <Coordonnee icone={MapPin} libelle="Adresse">
                  <span data-no-translate>
                    {[ci.address, ci.postalCode, ci.city, ci.country].filter(Boolean).join(", ")}
                  </span>
                </Coordonnee>
              )}

              {ci?.responseTime && (
                <Coordonnee icone={MessageSquare} libelle="Réponse">
                  {ci.responseTime}
                </Coordonnee>
              )}

              {(ci?.linkedin || ci?.twitter) && (
                <div className="flex gap-2 pt-2">
                  {ci?.linkedin && (
                    <a href={ci.linkedin} target="_blank" rel="noopener noreferrer" aria-label="LinkedIn" className="drs-contact-reseau">
                      <Linkedin size={18} aria-hidden />
                    </a>
                  )}
                  {ci?.twitter && (
                    <a href={ci.twitter} target="_blank" rel="noopener noreferrer" aria-label="X / Twitter" className="drs-contact-reseau">
                      <Twitter size={18} aria-hidden />
                    </a>
                  )}
                </div>
              )}
            </div>

            {ci?.mapUrl && (
              <div className="mt-6 overflow-hidden rounded-2xl border-2 border-white/20">
                <iframe src={ci.mapUrl} title="Plan d'accès" width="100%" height="220" loading="lazy" className="border-0" />
              </div>
            )}
          </aside>
        </div>
      </section>
    </CoqueSite>
  );
}

function Coordonnee({
  icone: Icone,
  libelle,
  children,
}: {
  icone: React.ElementType;
  libelle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="drs-contact-ligne">
      <span aria-hidden>
        <Icone size={19} />
      </span>
      <div>
        <p className="drs-contact-libelle">{libelle}</p>
        <p className="drs-contact-valeur">{children}</p>
      </div>
    </div>
  );
}
