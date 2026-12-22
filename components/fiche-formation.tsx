"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronRight,
  Copy,
  Download,
  Gauge,
  GraduationCap,
  Layers,
} from "lucide-react";
import { useParams } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { libelleNiveau } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { CourseDocument, documentDepuisSommaire } from "@/components/course-document";
import { encreSur, lisibleSur } from "@/lib/couleurs";
import { cn } from "@/lib/utils";
import { useModeSombre } from "@/lib/use-mode-sombre";
import { StripeButton } from "@/components/stripe-button";

function totalLessons(course: CoursPublic) {
  return course.modules.reduce((a, m) => a + (m.lessons?.length ?? 0), 0);
}

/** jsPDF veut trois composantes 0-255 ; la marque est stockée en hexadécimal. */
function hexVersRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [15, 31, 61];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Sommaire public : les leçons n'arrivent plus qu'avec leur titre et deux
 * compteurs. Le contenu, lui, reste derrière l'inscription.
 */
interface LeconPublique {
  id: string;
  title: string;
  blocks_count?: number;
  quiz_count?: number;
}
interface ModulePublic {
  id: string;
  title: string;
  lessons: LeconPublique[];
}
interface CoursPublic {
  id: string;
  title: string;
  description: string;
  objectives: string[];
  cover_image?: string;
  cover_gradient?: string;
  is_published: boolean;
  price?: number;
  currency?: string;
  /** Niveau attendu, tel que l'a déclaré le formateur. */
  level?: string | null;
  modules: ModulePublic[];
}

/**
 * Charge un logo et le convertit en PNG encodé, seul format que jsPDF
 * accepte. Les logos d'organisation sont souvent hébergés ailleurs : si le
 * domaine distant refuse la lecture par canvas (CORS), on retombe sur le
 * logo du site plutôt que de produire une fiche sans identité visuelle.
 */
async function loadLogo(
  orgLogoUrl: string | null
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  const candidates = [orgLogoUrl, "/logo.png"].filter(
    (u): u is string => typeof u === "string" && u.length > 0
  );

  for (const url of candidates) {
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        // Indispensable pour que le canvas reste lisible sur une image distante
        el.crossOrigin = "anonymous";
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("chargement impossible"));
        el.src = url;
      });

      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) continue;
      ctx.drawImage(img, 0, 0);
      // Lève une SecurityError si le canvas est « teinté » par une image
      // distante sans en-tête CORS : on passe alors au candidat suivant.
      const dataUrl = canvas.toDataURL("image/png");
      return { dataUrl, width: img.naturalWidth, height: img.naturalHeight };
    } catch {
      continue;
    }
  }
  return null;
}

/**
 * Fiche publique d'une formation.
 *
 * Elle sert DEUX adresses : la nouvelle, lisible
 * (`/<organisation>/<formation>`), et l'ancienne (`/share/<identifiant>`),
 * conservée pour que les liens déjà partagés continuent de fonctionner.
 * L'identifiant arrive donc soit en propriété — la route lisible l'a
 * résolu côté serveur — soit par l'adresse elle-même.
 */
export default function FicheFormation({ courseId: fourni }: { courseId?: string } = {}) {
  // `useParams` est appelé sans condition : un branchement autour d'un
  // crochet React change le nombre de crochets d'un rendu à l'autre, ce qui
  // fait tomber le composant entier.
  const params = useParams<{ courseId?: string }>();
  const courseId = fourni ?? params?.courseId ?? "";
  const sombre = useModeSombre();
  const [course, setCourse] = React.useState<CoursPublic | null | undefined>(undefined);
  const [copied, setCopied] = React.useState(false);
  // Marque de l'organisation propriétaire du cours (logo de l'Admin PRO)
  const [brand, setBrand] = React.useState<{
    name: string;
    slug?: string | null;
    logoUrl: string | null;
    primaryColor?: string | null;
    secondaryColor?: string | null;
  } | null>(null);

  // Un étudiant déjà connecté ne doit pas être renvoyé vers l'inscription :
  // il arrive ici depuis son propre catalogue, et se retrouvait à créer un
  // second compte. La fiche lui propose donc la demande d'accès.
  const [etudiant, setEtudiant] = React.useState(false);
  const [demande, setDemande] = React.useState<
    "idle" | "loading" | "sent" | "approved" | "error"
  >("idle");
  const [messageDemande, setMessageDemande] = React.useState<string | null>(null);
  // Règlement déclaré sur une formation payante. La plateforme n'encaisse
  // rien : l'étudiant paie l'organisme, puis dit ici comment il l'a fait.
  const [moyen, setMoyen] = React.useState("");
  const [reference, setReference] = React.useState("");
  const [stripeEnabled, setStripeEnabled] = React.useState(false);

  React.useEffect(() => {
    fetch(`/api/share/${courseId}`)
      .then((r) => r.json())
      .then((d) => {
        setCourse(d.course ?? null);
        setBrand(d.brand ?? null);
        setStripeEnabled(Boolean(d.stripeEnabled));
      })
      .catch(() => setCourse(null));

    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setEtudiant(d?.user?.role === "STUDENT"))
      .catch(() => {});
  }, [courseId]);

  async function demanderAcces() {
    setDemande("loading");
    setMessageDemande(null);
    try {
      const res = await fetch("/api/enrollments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId,
          // Formation gratuite : ces deux champs restent vides et le serveur
          // les ignore. C'est lui qui décide si un règlement est exigé.
          payment_method: moyen,
          payment_reference: reference,
        }),
      });
      if (res.status === 401) {
        window.location.href = `/login?next=${encodeURIComponent(`/share/${courseId}`)}`;
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Demande impossible.");
      setMessageDemande(data.message ?? null);
      setDemande(data.status === "APPROVED" ? "approved" : "sent");
    } catch (e) {
      setMessageDemande(e instanceof Error ? e.message : "Erreur inattendue.");
      setDemande("error");
    }
  }

  // Les couleurs de l'organisme habillent la fiche : c'est SA formation que
  // le visiteur consulte, pas celle de la plateforme.
  //
  // Elles sont posées en style en ligne — aucune feuille de style ne peut les
  // corriger. Choisies pour du texte sombre sur fond clair, elles tombaient à
  // 1,88:1 en mode sombre, illisibles. On les éclaircit juste assez, la
  // teinte de l'organisation reste reconnaissable.
  //
  // Deux usages, deux couleurs : la même teinte sert d'ENCRE sur la carte et
  // de FOND sous du texte blanc. Éclaircir les deux ferait du blanc sur
  // clair. Le fond garde donc la couleur d'origine, seule l'encre est
  // corrigée — et uniquement quand elle en a besoin.
  const FOND_CARTE = sombre ? "#121216" : "#ffffff";
  const couleurPrimaire = brand?.primaryColor || "#0f1f3d";
  const encrePrimaire = lisibleSur(couleurPrimaire, FOND_CARTE, 4.8);
  const couleurSecondaire = brand?.secondaryColor || "#f97316";
  const encreSecondaire = encreSur(couleurSecondaire);

  const estPayant = Boolean(course && course.price && course.price > 0);

  // Le formulaire de règlement vit en bas de page : depuis le bouton du haut,
  // il faut y conduire, et le signaler assez pour qu'on le voie arriver.
  const blocReglement = React.useRef<HTMLDivElement | null>(null);
  const [reglementSignale, setReglementSignale] = React.useState(false);

  function allerAuReglement() {
    // Sans `behavior: "smooth"` : mesuré, le défilement animé ne se déclenche
    // pas partout — et il vaut mieux un saut net qu'un bouton qui ne fait
    // visiblement rien. Le navigateur applique de toute façon le
    // `scroll-behavior` de la feuille de style s'il y en a un.
    blocReglement.current?.scrollIntoView({ block: "center" });
    setReglementSignale(true);
    window.setTimeout(() => setReglementSignale(false), 2000);
  }

  // Le code de l'organisme accompagne le lien d'inscription : le formulaire
  // le pré-remplit, et le visiteur n'a plus à deviner quel organisme choisir.
  const lienInscription = `/register?course=${courseId}${
    brand?.slug ? `&org=${encodeURIComponent(brand.slug)}` : ""
  }`;

  function copyLink() {
    navigator.clipboard.writeText(window.location.href).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  async function downloadPdf() {
    if (!course) return;
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const W = 210;
    let y = 20;

    // Logo de l'organisation si l'Admin PRO en a déposé un, sinon celui du site
    const logo = await loadLogo(brand?.logoUrl ?? null);
    const brandName = brand?.name ?? "AI Darasa";

    // Bandeau aux couleurs de l'organisme, plus haut pour laisser
    // respirer le logo
    const [pr, pg, pb] = hexVersRgb(couleurPrimaire);
    const HEADER_H = logo ? 46 : 35;
    doc.setFillColor(pr, pg, pb);
    doc.rect(0, 0, W, HEADER_H, "F");

    let textX = 15;
    if (logo) {
      // Bloc blanc arrondi derrière le logo : la plupart des logos sont
      // pensés pour un fond clair et disparaîtraient sur le bleu nuit.
      const maxH = 22;
      const maxW = 46;
      const scale = Math.min(maxW / logo.width, maxH / logo.height);
      const w = logo.width * scale;
      const h = logo.height * scale;
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(12, (HEADER_H - h) / 2 - 3, w + 6, h + 6, 2, 2, "F");
      doc.addImage(logo.dataUrl, "PNG", 15, (HEADER_H - h) / 2, w, h);
      textX = 15 + w + 12;
    }

    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    const titleLines = doc.splitTextToSize(course.title, W - textX - 15) as string[];
    doc.text(titleLines.slice(0, 2), textX, logo ? 20 : 22);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(
      `${brandName} — Fiche de formation`,
      textX,
      (logo ? 20 : 22) + Math.min(titleLines.length, 2) * 7 + 2
    );
    y = HEADER_H + 15;

    if (course.description) {
      doc.setTextColor(60, 60, 60);
      doc.setFont("helvetica", "italic");
      doc.setFontSize(10);
      const lines = doc.splitTextToSize(course.description, W - 30) as string[];
      doc.text(lines, 15, y);
      y += lines.length * 5 + 8;
    }

    doc.setFillColor(243, 244, 246);
    doc.rect(10, y, W - 20, 16, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(30, 30, 30);
    doc.text(`${course.modules.length} module${course.modules.length > 1 ? "s" : ""}`, 18, y + 7);
    doc.text(`${totalLessons(course)} leçon${totalLessons(course) > 1 ? "s" : ""}`, 60, y + 7);
    doc.text(`Lien : ${window.location.href}`, 18, y + 13);
    y += 24;

    for (let mi = 0; mi < course.modules.length; mi++) {
      const mod = course.modules[mi];
      if (y > 260) { doc.addPage(); y = 20; }
      doc.setFillColor(pr, pg, pb);
      doc.rect(10, y, W - 20, 9, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(255, 255, 255);
      doc.text(`${mi + 1}. ${mod.title}`, 15, y + 6.2);
      y += 12;

      for (const lesson of mod.lessons ?? []) {
        if (y > 270) { doc.addPage(); y = 20; }
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.setTextColor(60, 60, 60);
        doc.text(`• ${lesson.title}`, 18, y);
        y += 6;
      }
      y += 4;
    }

    doc.save(`${course.title.replace(/\s+/g, "-").toLowerCase()}.pdf`);
  }

  /** Appel à l'action : demande d'accès pour un étudiant connecté, inscription sinon. */
  function cta(libelleVisiteur: string, classes: string) {
    if (!etudiant) {
      return (
        <Button asChild className={classes} style={{ backgroundColor: couleurSecondaire, color: encreSecondaire }}>
          <Link href={lienInscription}>
            {libelleVisiteur} <ChevronRight className="h-4 w-4" />
          </Link>
        </Button>
      );
    }
    if (demande === "approved") {
      return (
        <Button asChild className={classes} style={{ backgroundColor: couleurSecondaire, color: encreSecondaire }}>
          <Link href={`/student/player/${courseId}`}>
            Ouvrir la formation <ChevronRight className="h-4 w-4" />
          </Link>
        </Button>
      );
    }
    if (demande === "sent") {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-4 py-2 text-sm font-medium text-emerald-600">
          <CheckCircle2 className="h-4 w-4" /> Demande envoyée
        </span>
      );
    }
    // Formation payante : le règlement doit être déclaré avant l'envoi.
    //
    // Ce bouton était simplement grisé — or le formulaire de règlement est en
    // bas de page : on voyait un bouton mort sans savoir ce qui manquait.
    // Il conduit maintenant au formulaire au lieu de ne rien faire.
    const manqueReglement = estPayant && !moyen;
    return (
      <Button
        className={classes}
        style={{ backgroundColor: couleurSecondaire, color: encreSecondaire }}
        disabled={demande === "loading"}
        onClick={manqueReglement ? allerAuReglement : demanderAcces}
      >
        {demande === "loading"
          ? "Envoi…"
          : manqueReglement
            ? "Indiquer mon règlement"
            : estPayant
              ? "Envoyer ma demande"
              : "Demander l'accès"}
        <ChevronRight className="h-4 w-4" />
      </Button>
    );
  }

  if (course === undefined) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#0f1f3d] border-t-transparent" />
      </div>
    );
  }

  if (course === null) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-gray-50 p-4">
        <GraduationCap className="h-12 w-12 text-gray-300" />
        <p className="text-gray-500">Formation introuvable ou non publiée.</p>
        <Button variant="outline" asChild>
          <Link href="/"><ArrowLeft className="h-4 w-4" /> Accueil</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="campus-fiche min-h-screen bg-gray-50">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/90 shadow-sm backdrop-blur-md">
        <div className="mx-auto flex min-h-14 max-w-4xl items-center justify-between gap-3 px-4 py-2">
          <Link href="/" className="shrink-0">
            {/* La fiche porte la marque de l'organisme qui donne la formation ;
                le logo du site ne sert que par défaut. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={brand?.logoUrl || "/logo.png"}
              alt={brand?.name ?? "AI Darasa"}
              className="h-14 w-auto object-contain"
            />
          </Link>
          <div className="flex shrink-0 items-center gap-2">
            <Button variant="outline" size="sm" onClick={copyLink} className="gap-1.5">
              {copied ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-green-500" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">
                {copied ? "Copié !" : "Copier le lien"}
              </span>
            </Button>
            <Button
              size="sm"
              onClick={downloadPdf}
              className="gap-1.5 text-white hover:opacity-90"
              style={{ backgroundColor: couleurPrimaire }}
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">PDF</span>
            </Button>
            {/* Plus de bouton SCORM ici : cette page est publique, et le
                paquet SCORM contient la formation entière. Les exports
                restent dans « Export & Embed », côté administrateur. */}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-8 px-4 py-10">
        {/* Format 16/9 et `object-contain` : la hauteur figée avec
            `object-cover` rognait les couvertures, souvent des infographies
            larges dont on perdait la moitié. */}
        <div className={cn(
          "relative aspect-video overflow-hidden rounded-2xl bg-gradient-to-br shadow-lg",
          course.cover_gradient ?? "from-[#0a203c] to-[#214870]"
        )}>
          {!course.cover_image && <img alt="" src="/images/premium/livres.webp" className="absolute end-0 top-0 h-4/5 w-2/3 object-contain" />}
          {course.cover_image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={course.cover_image} alt="" className="absolute inset-0 h-full w-full object-contain" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
          <div className="absolute bottom-5 left-6 right-6">
            <p className="mb-2 text-xs font-medium uppercase tracking-wider text-white/70">Formation</p>
            {/* `break-words` : un titre à rallonge débordait de la vignette
                sur un écran étroit au lieu de se couper. */}
            <h1 className="break-words text-lg font-bold leading-snug text-white drop-shadow sm:text-2xl">
              {course.title}
            </h1>
          </div>
          {!course.is_published && (
            <Badge variant="warning" className="absolute right-4 top-4">Brouillon</Badge>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          {[
            { icon: Layers, value: course.modules.length, label: "Module", teinte: encrePrimaire },
            { icon: BookOpen, value: totalLessons(course), label: "Leçon", teinte: couleurSecondaire },
            // Le niveau prend la place du « PDF téléchargeable » quand il est
            // renseigné : il pèse davantage dans la décision de s'inscrire
            // qu'un format de document.
            libelleNiveau(course.level)
              ? { icon: Gauge, value: libelleNiveau(course.level) as string, label: "Niveau attendu", teinte: "#16a34a" }
              : { icon: GraduationCap, value: "PDF", label: "Téléchargeable", teinte: "#16a34a" },
          ].map(({ icon: Icon, value, label, teinte }) => (
            <div key={label} className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white p-4">
              <span
                className="flex h-10 w-10 items-center justify-center rounded-lg"
                style={{ backgroundColor: `${teinte}1a` }}
              >
                <Icon className="h-5 w-5" style={{ color: teinte }} />
              </span>
              <div>
                <p className="text-xl font-bold" style={{ color: encrePrimaire }}>
                  {typeof value === "number" ? value : value}
                </p>
                <p className="text-xs text-gray-500">
                  {typeof value === "number" ? `${label}${value > 1 ? "s" : ""}` : label}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* Le document généré, à l'identique de ce qu'a vu le formateur —
            résumé, objectifs pédagogiques, modules et leçons — avec la
            marque de l'organisation à la place de « Cours généré ». */}
        <div className="rounded-2xl border border-gray-200 bg-white p-6">
          <CourseDocument
            course={documentDepuisSommaire(course)}
            brand={{ name: brand?.name ?? "AI Darasa", logoUrl: brand?.logoUrl ?? null }}
            accent={encrePrimaire}
            action={cta("S'inscrire", "rounded-full px-5 text-white hover:opacity-90")}
            pliable
          />
        </div>

        {/* Le visiteur devait deviner quel organisme saisir à l'inscription :
            il ne connaît de la formation que sa fiche. Le nom et le code sont
            donc affichés ici, et transmis dans le lien. */}
        {brand?.slug && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-gray-200 bg-white p-4 text-sm">
            <Building2 className="h-4 w-4 shrink-0" style={{ color: encrePrimaire }} />
            <span className="text-gray-600">Formation dispensée par</span>
            <span className="font-semibold text-gray-900">{brand.name}</span>
            <span className="w-full text-xs text-gray-500 sm:w-auto">
              — à l&apos;inscription, indiquez le code{" "}
              <code className="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[11px] text-gray-800">
                {brand.slug}
              </code>{" "}
              (déjà rempli si vous passez par le bouton ci-dessous).
            </span>
          </div>
        )}

        {/* « Programme détaillé » répétait, en accordéon, la liste que le
            document affichait déjà juste au-dessus : le visiteur lisait deux
            fois le même sommaire. Le document porte désormais l'accordéon. */}

        <div
          className="rounded-2xl p-8 text-center text-white"
          style={{ backgroundColor: couleurPrimaire }}
        >
          <h3 className="mb-2 text-xl font-bold">Prêt à commencer ?</h3>
          <p className="mb-5 text-sm text-white/70">
            {course.price && course.price > 0
              ? `Accès à toutes les leçons pour ${course.price} ${course.currency ?? "€"}.`
              : "Inscrivez-vous gratuitement et accédez à toutes les leçons."}
          </p>
            {stripeEnabled && etudiant && estPayant && demande !== "approved" && (
              <div className="mb-6 space-y-2">
                <StripeButton endpoint="/api/stripe/checkout" body={{ kind: "course", courseId }}>Payer AI Darasa avec Stripe</StripeButton>
                <p className="text-xs text-white/70">Le paiement est encaissé par AI Darasa. Votre accès s’ouvre automatiquement après confirmation.</p>
              </div>
            )}
            {/* Déclaration du règlement : la plateforme n'encaisse rien, elle
              transmet. L'étudiant paie l'organisme par ses moyens habituels,
              indique ici comment, et l'organisme constate avant d'ouvrir. */}
          {etudiant && estPayant && demande !== "approved" && demande !== "sent" && (
            <div
              ref={blocReglement}
              className={`mx-auto mb-5 max-w-md space-y-3 rounded-xl bg-white/10 p-4 text-left transition-all ${
                reglementSignale ? "ring-2 ring-white ring-offset-2 ring-offset-transparent" : ""
              }`}
            >
              <p className="text-xs font-semibold text-white">
                Comment avez-vous réglé cette formation ?
              </p>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: "transfer", label: "Virement" },
                  { id: "mobile_money", label: "Mobile money" },
                  { id: "card", label: "Carte bancaire" },
                  { id: "paypal", label: "PayPal" },
                  { id: "cash", label: "Espèces" },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMoyen(m.id)}
                    className={`rounded-full px-3 py-1 text-xs transition-colors ${
                      moyen === m.id
                        ? "bg-white font-semibold text-gray-900"
                        : "border border-white/30 text-white/80 hover:bg-white/10"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <input
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Référence du paiement (facultatif)"
                className="w-full rounded-lg border border-white/25 bg-white/10 px-3 py-2 text-xs text-white placeholder:text-white/50 focus:outline-none focus:ring-1 focus:ring-white/50"
              />
              <p className="text-[11px] leading-relaxed text-white/60">
                Pour un règlement effectué hors Stripe auprès de {brand?.name ?? "l'organisme"},
                votre accès s&apos;ouvre dès qu&apos;il constate la réception.
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3">
            {cta("S'inscrire gratuitement", "rounded-full px-6 text-white hover:opacity-90")}
            {!etudiant && (
              <Button variant="outline" asChild className="rounded-full border-white/30 text-white hover:bg-white/10">
                <Link href="/login">Se connecter</Link>
              </Button>
            )}
          </div>
          {messageDemande && (
            <p className="mt-4 text-sm text-white/80">{messageDemande}</p>
          )}
        </div>
      </main>

      <footer className="border-t bg-white py-6 text-center text-xs text-gray-400">
        © {new Date().getFullYear()} AI Darasa — Plateforme LMS propulsée par l&apos;IA
      </footer>
    </div>
  );
}
