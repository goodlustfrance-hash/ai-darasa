"use client";

import { SupportCours } from "@/components/support-cours";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, BookOpen, Check, Code2, Copy, Download, ExternalLink, FileText, Globe, GraduationCap, Link2, Link2Off, Mail, MessageCircle, Package, Send, ShieldCheck } from "lucide-react";
import { PageTransition } from "@/components/animations";
import { useBranding } from "@/components/branding-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { downloadCourseHtml } from "@/lib/course-export";
import type { AvancementAudio } from "@/lib/export-audio";
import { downloadCourseScorm } from "@/lib/scorm-export";
import { fetchCourse, fetchCourses } from "@/lib/course-service";
import { origineCanonique } from "@/lib/origine";
import { adresseApprenant } from "@/lib/adresse-apprenant";
import {
  DESTINATAIRES_MAX,
  MESSAGE_INVITATION_MAX,
  lienCourriel,
  lienWhatsApp,
  lireDestinataires,
} from "@/lib/lien-court";
import { domainesDeclares } from "@/lib/domaines-embed";
import type { Course } from "@/lib/types";

export default function ExportPage() {
  const { branding } = useBranding();
  const [courses, setCourses] = React.useState<Course[]>([]);
  const [courseId, setCourseId] = React.useState<string>("");
  const [copied, setCopied] = React.useState<string | null>(null);
  // Avancement de la fabrication de la voix off. Sur un cours dense elle
  // prend une minute : un bouton muet pendant ce temps passe pour cassé.
  const [voixEnCours, setVoixEnCours] = React.useState<string | null>(null);

  const marque = {
    logoUrl: branding.logoUrl ?? "",
    primaryColor: branding.primaryColor,
    secondaryColor: branding.secondaryColor,
  };

  // Dernier état connu de la fabrication, pour en rendre compte À LA FIN.
  //
  // Une piste qui échoue ne bloque pas l'export : le bloc concerné retombe sur
  // la voix générique du navigateur. C'est le bon comportement, mais il était
  // SILENCIEUX — on ne découvrait le problème qu'à l'écoute du fichier, sans
  // savoir d'où il venait. Un export incomplet doit le dire.
  const bilan = React.useRef<AvancementAudio | null>(null);
  // Lu à travers cet accesseur, et non directement : le compilateur retient
  // que la référence vient d'être remise à `null` et ne voit pas qu'un rappel
  // la remplit entre-temps ; il en déduirait qu'il n'y a jamais de bilan.
  const dernierBilan = () => bilan.current;

  const suivreVoix = (a: AvancementAudio) => {
    bilan.current = a;
    setVoixEnCours(
      `Voix off ${a.faites}/${a.total}` +
        (a.octets > 0 ? ` · ${(a.octets / 1024 / 1024).toFixed(1)} Mo` : "…") +
        (a.echecs > 0 ? ` · ${a.echecs} échec${a.echecs > 1 ? "s" : ""}` : "")
    );
  };

  async function exporter(quoi: "html" | "scorm") {
    const course = await fetchCourse(courseId);
    if (!course) { alert("Ce cours n'a pas pu être chargé."); return; }
    setVoixEnCours("Préparation…");
    bilan.current = null;
    try {
      if (quoi === "html") await downloadCourseHtml(course, branding.name, marque, suivreVoix);
      else await downloadCourseScorm(course, branding.name, marque, suivreVoix);
      const b = dernierBilan();
      if (b && b.echecs > 0) {
        alert(
          `Le fichier est téléchargé, mais ${b.echecs} bloc${b.echecs > 1 ? "s n'ont" : " n'a"} pas reçu de voix off ` +
            `sur ${b.total}.\n\n` +
            `Ces blocs-là seront lus par la voix générique du navigateur, pas par la voix du cours. ` +
            `Relancer l'export suffit le plus souvent ; si l'échec revient au même endroit, ` +
            `le bloc concerné est sans doute trop long pour une seule synthèse.`
        );
      }
    } catch (e) {
      alert(e instanceof Error ? e.message : "L'export a échoué.");
    } finally {
      setVoixEnCours(null);
    }
  }

  React.useEffect(() => {
    fetchCourses()
      .then((all) => {
        setCourses(all);
        if (all[0]) setCourseId(all[0].id);
      })
      .catch(() => setCourses([]));
  }, []);

  // Calculée après montage pour éviter un mismatch d'hydratation SSR/client.
  //
  // `www.` est retiré : le site répond sur les deux noms, mais un seul fait
  // foi. Un lien copié depuis un onglet ouvert en « www » se propageait tel
  // quel, et Google traite les deux noms comme deux sites distincts.
  const [appUrl, setAppUrl] = React.useState("https://aidarasa.com");
  React.useEffect(() => {
    setAppUrl(origineCanonique());
  }, []);

  // Adresse publique de la formation choisie, lisible quand elle en a une.
  const choisie = courses.find((c) => c.id === courseId);
  // Une première formation peut être prête avant son certificat. Actualiser
  // seulement le statut du domaine, sans télécharger de nouveau les cours.
  React.useEffect(() => {
    const org = choisie?.org_slug;
    if (!org || choisie?.domaine_actif !== false || appUrl !== "https://aidarasa.com") return;
    const controller = new AbortController();
    const timer = window.setInterval(async () => {
      if (document.hidden) return;
      try {
        const res = await fetch("/api/public/organizations", { cache: "no-store", signal: controller.signal });
        if (!res.ok) return;
        const data = await res.json();
        if (data.organizations?.some((o: { slug: string; domaine_actif: boolean }) =>
          o.slug === org && o.domaine_actif === true)) {
          setCourses(all => all.map(c => c.org_slug === org ? { ...c, domaine_actif: true } : c));
        }
      } catch { /* Conserver le lien principal si le serveur est indisponible. */ }
    }, 30000);
    return () => { window.clearInterval(timer); controller.abort(); };
  }, [choisie?.org_slug, choisie?.domaine_actif, appUrl]);
  const lienPartage = choisie ? adresseApprenant(appUrl, choisie) : "";
  const embedUrl = `${appUrl}/embed/${courseId}`;

  // ── Lien court ───────────────────────────────────────────────────────
  //
  // Le fichier HTML pèse vite des dizaines de mégaoctets une fois la voix
  // off embarquée : il ne passe ni par un courriel ni par WhatsApp. Le lien
  // court tient en une ligne, et le formateur choisit ce qu'il ouvre :
  // l'inscription de l'apprenant, qu'il suivra ensuite, ou une simple lecture.
  const [court, setCourt] = React.useState<
    | { etat: "chargement" }
    | { etat: "pret"; id: string; code: string | null; payante: boolean; suivi: boolean; publiee: boolean }
    | { etat: "indisponible"; message: string }
  >({ etat: "chargement" });
  const [courtEnCours, setCourtEnCours] = React.useState(false);

  const lireLienCourt = React.useCallback(
    async (id: string, methode: "GET" | "POST" | "DELETE" | "PATCH", suivi?: boolean) => {
    const res = await fetch(`/api/courses/${encodeURIComponent(id)}/lien-court`, {
      method: methode,
      cache: "no-store",
      ...(methode === "PATCH"
        ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ suivi }) }
        : {}),
    });
    const d = (await res.json().catch(() => ({}))) as {
      lien?: { code?: string; suivi?: boolean } | null;
      payante?: boolean;
      publiee?: boolean;
      error?: string;
    };
    if (res.status === 503) {
      return {
        etat: "indisponible" as const,
        message:
          "Indisponible en mode démonstration : les formations n'y vivent que dans ce navigateur, un lien ne pourrait pas les retrouver.",
      };
    }
    if (!res.ok) {
      return { etat: "indisponible" as const, message: d.error ?? "Le lien court n'a pas pu être lu." };
    }
    return {
      etat: "pret" as const,
      id,
      code: d.lien?.code ?? null,
      payante: Boolean(d.payante),
      // Sans réponse explicite, on annonce le suivi : c'est le réglage d'origine.
      suivi: d.lien?.suivi !== false,
      publiee: d.publiee !== false,
    };
    },
    []
  );

  React.useEffect(() => {
    if (!courseId) return;
    let vivant = true;
    setCourt({ etat: "chargement" });
    lireLienCourt(courseId, "GET")
      .then((r) => vivant && setCourt(r))
      .catch(() => vivant && setCourt({ etat: "indisponible", message: "Le lien court n'a pas pu être lu." }));
    return () => {
      vivant = false;
    };
  }, [courseId, lireLienCourt]);

  async function changerLienCourt(methode: "POST" | "DELETE" | "PATCH", suivi?: boolean) {
    if (!courseId || courtEnCours) return;
    setCourtEnCours(true);
    try {
      setCourt(await lireLienCourt(courseId, methode, suivi));
    } catch {
      setCourt({ etat: "indisponible", message: "Le lien court n'a pas pu être modifié. Réessayez." });
    } finally {
      setCourtEnCours(false);
    }
  }

  const lienCourt = choisie && court.etat === "pret" && court.id === courseId && court.code
    ? adresseApprenant(appUrl, choisie, court.code) : "";
  const titreChoisi = choisie?.title ?? "";

  // ── Invitation par courriel ──────────────────────────────────────────
  //
  // Le site envoie lui-même. Le bouton ouvrait la messagerie du poste : sans
  // messagerie réglée sur l'appareil, il ne se passait rien — et rien ne le
  // disait au formateur, qui croyait le lien parti.
  const [invitation, setInvitation] = React.useState<{
    ouvert: boolean;
    adresses: string;
    message: string;
    envoi: boolean;
    erreur: string | null;
    bilan: { envoyes: number; echecs: string[]; refusees: string[] } | null;
  }>({ ouvert: false, adresses: "", message: "", envoi: false, erreur: null, bilan: null });

  // Changer de formation referme le formulaire : les adresses saisies pour
  // l'une ne doivent pas partir avec le lien de l'autre.
  React.useEffect(() => {
    setInvitation({ ouvert: false, adresses: "", message: "", envoi: false, erreur: null, bilan: null });
  }, [courseId]);

  const destinataires = lireDestinataires(invitation.adresses);

  async function envoyerInvitation(e: React.FormEvent) {
    e.preventDefault();
    if (!courseId || invitation.envoi || destinataires.adresses.length === 0) return;
    setInvitation((i) => ({ ...i, envoi: true, erreur: null, bilan: null }));
    try {
      const res = await fetch(`/api/courses/${encodeURIComponent(courseId)}/lien-court/envoyer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ destinataires: invitation.adresses, message: invitation.message }),
      });
      const d = (await res.json().catch(() => ({}))) as {
        envoyes?: number;
        echecs?: string[];
        refusees?: string[];
        error?: string;
      };
      if (!res.ok) throw new Error(d.error ?? "L'invitation n'a pas pu partir. Réessayez.");
      const echecs = Array.isArray(d.echecs) ? d.echecs : [];
      setInvitation((i) => ({
        ...i,
        envoi: false,
        // Ne restent dans le champ que les adresses à reprendre.
        adresses: [...echecs, ...(Array.isArray(d.refusees) ? d.refusees : [])].join("\n"),
        bilan: {
          envoyes: Number(d.envoyes) || 0,
          echecs,
          refusees: Array.isArray(d.refusees) ? d.refusees : [],
        },
      }));
    } catch (err) {
      setInvitation((i) => ({
        ...i,
        envoi: false,
        erreur: err instanceof Error ? err.message : "L'invitation n'a pas pu partir. Réessayez.",
      }));
    }
  }
  // L'état RÉEL de l'intégration pour la formation choisie. Ce bandeau
  // affichait un bouclier vert et « restreinte au domaine votre-site.fr »
  // même quand aucun domaine n'était déclaré — et alors que rien, côté
  // serveur, ne restreignait quoi que ce soit.
  const domaines = domainesDeclares(branding.domain);
  const payante = Number(choisie?.price ?? 0) > 0;
  const integration: { ok: boolean; texte: string } = payante
    ? {
        ok: false,
        texte:
          "Cette formation est payante : elle ne s'intègre pas dans un autre site. Vos apprenants la suivent sur AI Darasa, une fois leur accès ouvert. Le téléchargement ci-dessous reste possible pour votre propre LMS.",
      }
    : domaines.length === 0
      ? {
          ok: false,
          texte:
            "Aucun domaine déclaré : l'intégration est désactivée, et le code ci-dessous affichera un message de refus. Déclarez votre site dans Marque blanche → Domaines autorisés.",
        }
      : choisie && !choisie.is_published
        ? {
            ok: false,
            texte: `Formation non publiée : l'intégration ne s'affichera qu'à vous tant qu'elle reste en brouillon. Domaines autorisés : ${domaines.join(", ")}.`,
          }
        : {
            ok: true,
            texte: `Intégration réservée à ${domaines.join(", ")} et à leurs sous-domaines. Partout ailleurs, l'iframe affiche un refus.`,
          };

  const iframeCode = `<iframe
  src="${embedUrl}"
  width="100%"
  height="720"
  style="border:0;border-radius:16px;overflow:hidden"
  allow="autoplay; fullscreen"
  referrerpolicy="strict-origin-when-cross-origin"
  loading="lazy"
  title="Cours AI Darasa"
></iframe>`;

  const widgetCode = `<!-- Widget AI Darasa (Web Component) -->
<script src="${appUrl}/api/embed/${courseId}?format=js" defer></script>
<ai-darasa-course course-id="${courseId}"></ai-darasa-course>`;

  function copy(code: string, key: string) {
    navigator.clipboard.writeText(code);
    setCopied(key);
    setTimeout(() => setCopied(null), 1500);
  }

  return (
    <PageTransition className="mx-auto max-w-4xl space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Export &amp; Embed</h1>
        <p className="mt-1 text-muted-foreground">
          Partagez la fiche d&apos;une formation, téléchargez-la pour votre LMS, ou
          intégrez vos formations gratuites sur vos propres sites.
        </p>
      </div>

      <Card className="glass border-0">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Globe className="h-5 w-5 text-primary" /> Cours à exporter
          </CardTitle>
          <CardDescription>Sélectionnez le cours puis copiez le code</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {courses.length === 0 && (
            <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
              Aucun cours à exporter pour le moment.
            </p>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            {courses
              .map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCourseId(c.id)}
                  className={`rounded-lg border p-3 text-left text-sm transition-all ${
                    courseId === c.id
                      ? "border-primary/50 bg-primary/5 ring-1 ring-primary/30"
                      : "hover:bg-secondary/50"
                  }`}
                >
                  <span className="font-medium">{c.title}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {c.modules.length} modules
                  </span>
                </button>
              ))}
          </div>

          <div
            className={
              integration.ok
                ? "flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm"
                : "flex items-start gap-2 rounded-lg border border-amber-400/50 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-100"
            }
          >
            {integration.ok ? (
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{integration.texte}</span>
          </div>

          {/* Lien de partage public */}
          <div className="space-y-3 rounded-lg border border-blue-500/30 bg-blue-500/5 p-4">
            <div className="flex items-start gap-3">
              <Link2 className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">Lien de partage public</p>
                <p className="text-xs text-muted-foreground">
                  Partagez ce lien avec vos apprenants — aucun compte requis pour consulter le programme.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <code data-no-translate className="min-w-0 flex-1 break-all rounded-lg border bg-background px-3 py-1.5 text-xs text-muted-foreground">
                {lienPartage || "—"}
              </code>
              <Button
                variant="outline"
                size="sm"
                onClick={() => { if (lienPartage) { copy(lienPartage, "sharelink"); } }}
              >
                {copied === "sharelink" ? <><Check className="h-3.5 w-3.5 text-emerald-500" /> Copié</> : <><Copy className="h-3.5 w-3.5" /> Copier</>}
              </Button>
              {courseId && (
                <Button variant="ghost" size="sm" asChild>
                  <a href={lienPartage} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </Button>
              )}
            </div>
          </div>

          {/* Lien court de lecture — à envoyer par courriel ou par WhatsApp */}
          {courseId && (
            <div className="space-y-3 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-4">
              <div className="flex items-start gap-3">
                <Send className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">Lien apprenant</p>
                  <p className="text-xs text-muted-foreground">
                    Une adresse à envoyer à vos apprenants par courriel ou par WhatsApp. Ils
                    y suivent la formation dans leur navigateur, voix off comprise, sans fichier à
                    télécharger.
                  </p>
                </div>
              </div>

              {court.etat === "chargement" && (
                <p className="text-xs text-muted-foreground">Lecture du lien…</p>
              )}

              {court.etat === "indisponible" && (
                <p role="alert" className="text-xs text-amber-800 dark:text-amber-200">
                  {court.message}
                </p>
              )}

              {court.etat === "pret" && !court.code && (
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    variant="gradient"
                    size="sm"
                    disabled={courtEnCours}
                    onClick={() => changerLienCourt("POST")}
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    {courtEnCours ? "Création…" : "Créer le lien"}
                  </Button>
                  <span className="min-w-0 flex-1 basis-56 text-xs text-muted-foreground">
                    Vos apprenants s&apos;y inscrivent d&apos;eux-mêmes et vous suivez leur
                    progression. Vous pourrez le désactiver à tout moment.
                  </span>
                </div>
              )}

              {court.etat === "pret" && court.code && lienCourt && (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <code
                      className="min-w-0 flex-1 break-all rounded-lg border bg-background px-3 py-1.5 text-xs"
                      data-no-translate
                    >
                      {lienCourt}
                    </code>
                    <Button variant="outline" size="sm" onClick={() => copy(lienCourt, "court")}>
                      {copied === "court" ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-500" /> Copié
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" /> Copier
                        </>
                      )}
                    </Button>
                    <Button variant="ghost" size="sm" asChild>
                      <a
                        href={lienCourt}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Ouvrir le lien"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </Button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant={invitation.ouvert ? "default" : "outline"}
                      size="sm"
                      aria-expanded={invitation.ouvert}
                      aria-controls="invitation-courriel"
                      onClick={() => setInvitation((i) => ({ ...i, ouvert: !i.ouvert }))}
                    >
                      <Mail className="h-3.5 w-3.5" /> Envoyer par courriel
                    </Button>
                    <Button variant="outline" size="sm" asChild>
                      <a href={lienWhatsApp(titreChoisi, lienCourt)} target="_blank" rel="noopener noreferrer">
                        <MessageCircle className="h-3.5 w-3.5" /> Envoyer par WhatsApp
                      </a>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive"
                      disabled={courtEnCours}
                      onClick={() => {
                        if (
                          confirm(
                            "Désactiver ce lien ? Les personnes qui l'ont déjà reçu ne pourront plus ouvrir la formation avec. Vous pourrez en créer un nouveau, à une autre adresse."
                          )
                        ) {
                          changerLienCourt("DELETE");
                        }
                      }}
                    >
                      <Link2Off className="h-3.5 w-3.5" /> Désactiver le lien
                    </Button>
                  </div>

                  {invitation.ouvert && (
                    <form
                      id="invitation-courriel"
                      onSubmit={envoyerInvitation}
                      className="space-y-3 rounded-lg border bg-background p-4"
                    >
                      <div className="space-y-1.5">
                        <label htmlFor="invitation-adresses" className="text-sm font-medium">
                          Adresses e-mail de vos apprenants
                        </label>
                        <Textarea
                          id="invitation-adresses"
                          value={invitation.adresses}
                          onChange={(e) =>
                            setInvitation((i) => ({ ...i, adresses: e.target.value, erreur: null }))
                          }
                          rows={4}
                          placeholder={"prenom.nom@exemple.com\nautre.apprenant@exemple.com"}
                          className="bg-card text-sm"
                          autoComplete="off"
                          spellCheck={false}
                          data-no-translate
                        />
                        <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                          <span>Une par ligne, ou séparées par des virgules. Trente au plus par envoi.</span>
                          {destinataires.adresses.length > 0 && (
                            <span className="tabular-nums">
                              <span>Adresses reconnues :</span>{" "}
                              <span data-no-translate>{destinataires.adresses.length}</span>
                            </span>
                          )}
                        </p>
                        {destinataires.refusees.length > 0 && (
                          <p className="text-xs text-amber-800 dark:text-amber-200">
                            <span>Ce ne sont pas des adresses e-mail :</span>{" "}
                            <span data-no-translate>{destinataires.refusees.join(", ")}</span>
                          </p>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <label htmlFor="invitation-message" className="text-sm font-medium">
                          Votre message (facultatif)
                        </label>
                        <Textarea
                          id="invitation-message"
                          value={invitation.message}
                          onChange={(e) => setInvitation((i) => ({ ...i, message: e.target.value }))}
                          rows={2}
                          maxLength={MESSAGE_INVITATION_MAX}
                          placeholder="Bonjour, voici la formation à suivre avant notre prochaine séance."
                          className="bg-card text-sm"
                          data-no-translate
                        />
                        <p className="text-xs text-muted-foreground">
                          Le courriel part du site, à votre nom, avec le bouton qui ouvre la formation.
                          Vos apprenants vous répondent directement.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <Button
                          type="submit"
                          variant="gradient"
                          size="sm"
                          disabled={
                            invitation.envoi ||
                            destinataires.adresses.length === 0 ||
                            destinataires.adresses.length > DESTINATAIRES_MAX
                          }
                        >
                          <Send className="h-3.5 w-3.5" />
                          {invitation.envoi ? "Envoi…" : "Envoyer l'invitation"}
                        </Button>
                        <a
                          href={lienCourriel(titreChoisi, lienCourt)}
                          className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                        >
                          Écrire plutôt depuis ma messagerie
                        </a>
                      </div>

                      {destinataires.adresses.length > DESTINATAIRES_MAX && (
                        <p role="alert" className="text-xs text-destructive">
                          Trente adresses au plus par envoi. Envoyez les suivantes dans un second envoi.
                        </p>
                      )}
                      {invitation.erreur && (
                        <p role="alert" className="text-sm text-destructive">
                          {invitation.erreur}
                        </p>
                      )}
                      {invitation.bilan && (
                        <div role="status" className="space-y-1 text-sm">
                          <p className="flex items-center gap-2 font-medium text-emerald-700 dark:text-emerald-400">
                            <Check className="h-4 w-4" />
                            <span>Invitations envoyées :</span>
                            <span className="tabular-nums" data-no-translate>
                              {invitation.bilan.envoyes}
                            </span>
                          </p>
                          {invitation.bilan.echecs.length > 0 && (
                            <p className="text-xs text-amber-800 dark:text-amber-200">
                              <span>Le serveur de messagerie a refusé ces adresses, restées dans le champ :</span>{" "}
                              <span data-no-translate>{invitation.bilan.echecs.join(", ")}</span>
                            </p>
                          )}
                          <p className="text-xs text-muted-foreground">
                            Prévenez vos apprenants de regarder aussi leurs courriers indésirables.
                          </p>
                        </div>
                      )}
                    </form>
                  )}

                  {court.payante ? (
                    <p className="text-xs text-muted-foreground">
                      Cette formation est payante : le lien mène à sa fiche d&apos;inscription, pas à
                      son contenu.
                    </p>
                  ) : (
                    <>
                      {/* Ce que le lien ouvre — au choix du formateur. L'adresse
                          ne change pas : un lien déjà envoyé suit le réglage. */}
                      <div
                        role="radiogroup"
                        aria-label="Ce que le lien ouvre"
                        className="grid gap-2 sm:grid-cols-2"
                      >
                        {(
                          [
                            {
                              suivi: true,
                              icone: GraduationCap,
                              titre: "Avec suivi",
                              texte:
                                "L'apprenant donne son nom et son e-mail, puis suit la formation. Ses réponses aux exercices et aux QCM, sa progression et son certificat sont enregistrés.",
                            },
                            {
                              suivi: false,
                              icone: BookOpen,
                              titre: "Lecture libre",
                              texte:
                                "Toute personne qui a le lien lit la formation sans compte, publiée ou non. Rien n'est enregistré, aucun certificat.",
                            },
                          ] as const
                        ).map((choix) => {
                          const actif = court.suivi === choix.suivi;
                          return (
                            <button
                              key={choix.titre}
                              type="button"
                              role="radio"
                              aria-checked={actif}
                              disabled={courtEnCours}
                              onClick={() => {
                                if (!actif) changerLienCourt("PATCH", choix.suivi);
                              }}
                              className={`rounded-lg border bg-background p-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 ${
                                actif
                                  ? "border-emerald-500/60 ring-1 ring-emerald-500/40"
                                  : "hover:bg-secondary/50"
                              }`}
                            >
                              <span className="flex items-center gap-2 text-sm font-medium">
                                <choix.icone
                                  className={`h-4 w-4 ${actif ? "text-emerald-600" : "text-muted-foreground"}`}
                                />
                                {choix.titre}
                                {actif && <Check className="ml-auto h-4 w-4 text-emerald-600" />}
                              </span>
                              <span className="mt-1 block text-xs text-muted-foreground">
                                {choix.texte}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {court.suivi && !court.publiee && (
                        <p
                          role="alert"
                          className="flex items-start gap-2 rounded-lg border border-amber-400/50 bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-100"
                        >
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>
                            Cette formation n&apos;est pas publiée : vos apprenants liront « pas encore
                            ouverte ». Publiez-la depuis l&apos;éditeur avant d&apos;envoyer le lien.
                          </span>
                        </p>
                      )}

                      {court.suivi && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          <span>
                            Vos apprenants inscrits, leur progression et leurs réponses vous attendent
                            dans votre espace.
                          </span>
                          <Link href="/admin-pro/students" className="font-medium text-primary hover:underline">
                            Mes étudiants
                          </Link>
                          <Link href="/admin-pro/exercices" className="font-medium text-primary hover:underline">
                            Exercices à corriger
                          </Link>
                        </div>
                      )}
                    </>
                  )}
                </>
              )}
            </div>
          )}

          {/* Téléchargement du cours en fichiers autonomes */}
          <div className="space-y-3 rounded-lg border border-primary/30 bg-primary/5 p-4">
            <div className="flex items-start gap-3">
              <Download className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">Télécharger le cours entier</p>
                <p className="text-xs text-muted-foreground">
                  Page HTML autonome (quiz, voix off, progression inclus), paquet SCORM 1.2
                  ou fiche PDF du programme.
                </p>
              </div>
            </div>
              {choisie && <SupportCours cours={choisie.id} />}
            <div className="flex flex-wrap gap-2">
              <Button
                variant="gradient"
                disabled={voixEnCours !== null}
                onClick={() => exporter("html")}
              >
                <Download className="h-4 w-4" /> {voixEnCours ?? "Fichier .html"}
              </Button>
              <Button
                variant="outline"
                disabled={voixEnCours !== null}
                onClick={() => exporter("scorm")}
              >
                <Package className="h-4 w-4" /> {voixEnCours ?? "Paquet SCORM 1.2"}
              </Button>
              <Button
                variant="outline"
                onClick={() => { if (lienPartage) window.open(lienPartage, "_blank"); }}
              >
                <FileText className="h-4 w-4" /> Fiche PDF
              </Button>
            </div>
          </div>

          <Tabs defaultValue="iframe">
            <TabsList>
              <TabsTrigger value="iframe">
                <Globe className="h-4 w-4" /> Iframe
              </TabsTrigger>
              <TabsTrigger value="widget">
                <Code2 className="h-4 w-4" /> Web Component
              </TabsTrigger>
            </TabsList>

            {[
              { key: "iframe", code: iframeCode, note: "Solution simple : collez ce code dans votre page HTML." },
              { key: "widget", code: widgetCode, note: "Widget encapsulé (HTML/CSS/JS) avec Shadow DOM, style isolé de votre site." },
            ].map(({ key, code, note }) => (
              <TabsContent key={key} value={key} className="space-y-3">
                <div className="relative">
                  <pre className="scrollbar-thin overflow-x-auto rounded-lg border bg-zinc-950 p-4 text-xs leading-relaxed text-zinc-100 dark:bg-black/50">
                    <code>{code}</code>
                  </pre>
                  <Button
                    size="sm"
                    variant="secondary"
                    className="absolute right-3 top-3"
                    onClick={() => copy(code, key)}
                  >
                    {copied === key ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-500" /> Copié
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" /> Copier
                      </>
                    )}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">{note}</p>
              </TabsContent>
            ))}
          </Tabs>
        </CardContent>
      </Card>
    </PageTransition>
  );
}
