"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Loader2, Sparkles, Wand2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { rangerImage } from "@/lib/media-upload";
import type { LangueFormation } from "@/lib/langue-formation";

// ============================================================
// Régénérer une partie du cours avec l'IA de son choix.
//
// La génération était tout ou rien : un plan, puis vingt leçons. Une leçon
// ratée, un tableau bancal, une citation plate — il fallait relancer le
// cours entier ou corriger à la main.
//
// Ici, le formateur reprend UN bloc, ou UNE leçon, en désignant l'IA parmi
// celles dont son organisation a la clé, et en écrivant ce qui ne va pas.
// Il ne transmet jamais de clé : il nomme un fournisseur, le serveur lit la
// clé en base. C'est la même règle que pour la génération complète.
//
// Le fournisseur retenu est TOUJOURS annoncé après coup. Choisir Claude et
// recevoir du Mistral sans le savoir serait pire que de ne pas choisir.
// ============================================================

/** Ce que la route sait refaire, et ce que cela veut dire pour un bloc. */
export type CibleIA =
  | "texte"
  | "titre"
  | "citation"
  | "accordeon"
  | "chiffres"
  | "quiz"
  | "diaporama"
  | "image_prompt";

/**
 * Langue de la formation ouverte dans l'éditeur.
 *
 * Un contexte React et non une propriété : les boutons d'IA vivent à quatre
 * niveaux de profondeur dans l'éditeur de blocs, et tous doivent écrire dans
 * la même langue — le texte refait comme les mots d'une illustration.
 */
export const LangueDuCours = React.createContext<LangueFormation>("fr");

export interface ContexteIA {
  cours: string;
  module: string;
  lecon: string;
  /** Texte de la leçon : sans lui, un accordéon refait part hors sujet. */
  matiere?: string;
}

export interface ResultatIA {
  texte?: string;
  citation?: { texte: string; auteur?: string; role?: string };
  accordeon?: { titre: string; contenu: string }[];
  chiffres?: { icone?: string; valeur: string; unite?: string; libelle: string }[];
  quiz?: { question: string; options: string[]; correct_index: number; explanation: string }[];
  diaporama?: { titre: string; points: string[]; narration: string; image_prompt?: string }[];
}

interface Fournisseur {
  provider: string;
  label: string;
  model: string;
  source: "organization" | "platform" | "environment";
  defaut?: boolean;
  saitModifier?: boolean;
}

/**
 * Liste des IA disponibles, chargée une seule fois pour toute la page.
 *
 * Un cours compte des dizaines de blocs ; sans ce partage, ouvrir dix
 * panneaux déclencherait dix fois la même requête.
 */
let promesseFournisseurs: Promise<{ texte: Fournisseur[]; image: Fournisseur[] }> | null = null;
let chargeeLe = 0;

/**
 * Peremption de la liste.
 *
 * Sans elle, une cle ajoutee pendant que le builder est ouvert n'apparaitrait
 * qu'apres rechargement de la page : le formateur enregistre sa cle Claude,
 * revient a son cours, et ne la voit pas dans le menu.
 */
const DUREE_CACHE = 60_000;

function chargerFournisseurs() {
  if (promesseFournisseurs && Date.now() - chargeeLe > DUREE_CACHE) promesseFournisseurs = null;
  if (!promesseFournisseurs) chargeeLe = Date.now();
  promesseFournisseurs ??= fetch("/api/ai/fournisseurs", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : { texte: [], image: [] }))
    .then((d) => ({ texte: d.texte ?? [], image: d.image ?? [] }))
    .catch(() => ({ texte: [] as Fournisseur[], image: [] as Fournisseur[] }));
  return promesseFournisseurs;
}

/** À rappeler quand les clés changent — le panneau Clés API le fait. */
export function oublierFournisseurs() {
  promesseFournisseurs = null;
  chargeeLe = 0;
}

const EXEMPLES: Record<CibleIA, string> = {
  texte: "plus court, avec un exemple chiffré",
  titre: "plus direct, sans jargon",
  citation: "une formule qui parle à un agent de piste",
  accordeon: "une fiche par métier, deux phrases chacune",
  chiffres: "les chiffres du support, pas d'estimation",
  quiz: "des questions plus difficiles, sur les cas limites",
  diaporama: "cinq diapositives, ton plus direct, un exemple concret",
  image_prompt: "un schéma d'organisation vu de dessus",
};

export function RegenererIA({
  cible,
  contexte,
  actuel,
  onResultat,
  libelle = "Régénérer",
  className,
}: {
  cible: CibleIA;
  contexte: ContexteIA;
  /** Contenu actuel, envoyé pour que l'IA sache ce qu'elle remplace. */
  actuel?: string;
  onResultat: (resultat: ResultatIA) => void;
  libelle?: string;
  className?: string;
}) {
  const [ouvert, setOuvert] = React.useState(false);
  const [fournisseurs, setFournisseurs] = React.useState<Fournisseur[]>([]);
  const [choix, setChoix] = React.useState("");
  const [consigne, setConsigne] = React.useState("");
  const [enCours, setEnCours] = React.useState(false);
  const [erreur, setErreur] = React.useState<string | null>(null);
  const [via, setVia] = React.useState<string | null>(null);
  const langue = React.useContext(LangueDuCours);

  const boutonRef = React.useRef<HTMLButtonElement>(null);
  const panneauRef = React.useRef<HTMLDivElement>(null);
  const [pos, setPos] = React.useState<{ top: number; left: number } | null>(null);

  React.useEffect(() => {
    if (!ouvert) return;
    chargerFournisseurs().then((f) => setFournisseurs(f.texte));
  }, [ouvert]);

  // Placement : sous le bouton, rabattu s'il sort de l'écran. Le panneau vit
  // dans le body — un cadre de bloc qui masque ce qui déborde le couperait.
  React.useLayoutEffect(() => {
    if (!ouvert) {
      setPos(null);
      return;
    }
    const placer = () => {
      const b = boutonRef.current?.getBoundingClientRect();
      if (!b) return;
      const p = panneauRef.current?.getBoundingClientRect();
      const l = p?.width ?? 320;
      const h = p?.height ?? 300;
      const marge = 8;
      let left = b.left;
      let top = b.bottom + 6;
      if (left + l > window.innerWidth - marge) left = Math.max(marge, window.innerWidth - l - marge);
      if (top + h > window.innerHeight - marge) top = Math.max(marge, b.top - h - 6);
      setPos({ top, left });
    };
    placer();
    const t = window.setTimeout(placer, 0);
    window.addEventListener("scroll", placer, true);
    window.addEventListener("resize", placer);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("scroll", placer, true);
      window.removeEventListener("resize", placer);
    };
  }, [ouvert]);

  React.useEffect(() => {
    if (!ouvert) return;
    const dehors = (e: MouseEvent) => {
      const c = e.target as Node;
      if (panneauRef.current?.contains(c) || boutonRef.current?.contains(c)) return;
      setOuvert(false);
    };
    const echap = (e: KeyboardEvent) => e.key === "Escape" && setOuvert(false);
    document.addEventListener("mousedown", dehors);
    document.addEventListener("keydown", echap);
    return () => {
      document.removeEventListener("mousedown", dehors);
      document.removeEventListener("keydown", echap);
    };
  }, [ouvert]);

  async function lancer() {
    setEnCours(true);
    setErreur(null);
    setVia(null);
    try {
      const res = await fetch("/api/ai/regenerer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cible,
          langue,
          provider: choix || undefined,
          consigne,
          actuel,
          matiere: contexte.matiere,
          cours: contexte.cours,
          module: contexte.module,
          lecon: contexte.lecon,
        }),
      });
      const data = await res.json();
      // La route garde la connexion ouverte pendant le travail : une erreur
      // survenue en cours de route revient donc en 200, dans le corps.
      if (!res.ok || data.error || !data.resultat) {
        throw new Error(data.error ?? "Régénération impossible.");
      }

      onResultat(data.resultat as ResultatIA);

      // Le fournisseur qui a répondu n'est pas toujours celui qu'on a
      // demandé : un secours a pu prendre le relais. On le dit.
      const rendu = data.via as { label?: string; model?: string } | null;
      if (rendu?.label) {
        const demande = fournisseurs.find((f) => f.provider === choix);
        setVia(
          choix && demande && demande.label !== rendu.label
            ? `Produit par ${rendu.label} — ${demande.label} n'a pas abouti.`
            : `Produit par ${rendu.label} (${rendu.model}).`
        );
      }
      window.setTimeout(() => setOuvert(false), 1400);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Erreur inattendue.");
    } finally {
      setEnCours(false);
    }
  }

  return (
    <>
      <button
        ref={boutonRef}
        type="button"
        title="Refaire ce contenu avec l'IA de votre choix"
        onClick={() => setOuvert((v) => !v)}
        className={cn(
          "flex h-7 items-center gap-1.5 rounded px-2 text-xs text-muted-foreground transition-colors hover:bg-secondary",
          ouvert && "bg-secondary text-foreground",
          className
        )}
      >
        <Sparkles className="h-3.5 w-3.5" />
        {libelle}
      </button>

      {ouvert &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={panneauRef}
            role="dialog"
            aria-label="Régénérer avec l'IA"
            style={{
              top: pos?.top ?? -9999,
              left: pos?.left ?? -9999,
              visibility: pos ? "visible" : "hidden",
            }}
            className="fixed z-[90] w-[min(22rem,calc(100vw-1rem))] rounded-lg border border-border bg-card p-3 text-card-foreground shadow-2xl"
          >
            <div className="mb-2 flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-sm font-semibold">
                <Wand2 className="h-4 w-4 text-primary" /> Régénérer avec l&apos;IA
              </p>
              <button
                type="button"
                onClick={() => setOuvert(false)}
                aria-label="Fermer"
                className="rounded p-1 hover:bg-secondary"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <label className="mb-2 block space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Quelle IA ?</span>
              <select
                value={choix}
                onChange={(e) => setChoix(e.target.value)}
                className="h-8 w-full rounded-md border border-input bg-transparent px-2 text-xs focus:outline-none focus:ring-1 focus:ring-ring"
              >
                <option value="">
                  {fournisseurs.length
                    ? `Automatique — ${fournisseurs[0]?.label ?? ""} d'abord`
                    : "Automatique"}
                </option>
                {fournisseurs.map((f) => (
                  <option key={`${f.provider}-${f.model}`} value={f.provider}>
                    {f.label} — {f.model}
                    {f.source === "platform" ? " (plateforme)" : ""}
                  </option>
                ))}
              </select>
            </label>

            {fournisseurs.length === 0 && (
              <p className="mb-2 flex items-start gap-1.5 rounded-md border border-amber-400/40 bg-amber-50 p-2 text-[11px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                <AlertTriangle className="mt-px h-3 w-3 shrink-0" />
                Aucune clé de texte n&apos;est configurée. Ajoutez-en une dans Clés API.
              </p>
            )}

            <label className="mb-2 block space-y-1">
              <span className="text-xs font-medium text-muted-foreground">
                Qu&apos;est-ce qui ne va pas ? (facultatif)
              </span>
              <textarea
                value={consigne}
                onChange={(e) => setConsigne(e.target.value)}
                rows={2}
                placeholder={`ex. ${EXEMPLES[cible]}`}
                className="w-full rounded-md border border-input bg-transparent px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-ring"
              />
            </label>

            {erreur && (
              <p className="mb-2 rounded-md border border-destructive/40 bg-destructive/5 p-2 text-[11px] text-destructive">
                {erreur}
              </p>
            )}
            {via && (
              <p className="mb-2 rounded-md border border-emerald-400/40 bg-emerald-50 p-2 text-[11px] text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                {via}
              </p>
            )}

            <button
              type="button"
              onClick={lancer}
              disabled={enCours || fournisseurs.length === 0}
              className="flex w-full items-center justify-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-50"
            >
              {enCours ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              {enCours ? "Régénération…" : "Régénérer"}
            </button>

            <p className="mt-2 text-[10px] leading-snug text-muted-foreground">
              Le contenu actuel est remplacé. Annulez avec Ctrl+Z si le résultat ne convient pas.
            </p>
          </div>,
          document.body
        )}
    </>
  );
}

// ============================================================
// Illustrer ou RETOUCHER une image, avec l'IA de son choix.
//
// Deux gestes très différents sous un même bouton :
//
//   · créer — une image neuve à partir d'une description ;
//   · retoucher — la MÊME image, transformée selon la consigne.
//
// La distinction compte : tous les services ne savent pas retoucher. Ceux
// qui ne savent pas sont écartés côté serveur plutôt que de fabriquer une
// image neuve en silence, ce que le formateur prendrait pour une retouche.
// ============================================================

/** Convertit une adresse d'image en data:URL, pour l'envoyer au service. */
async function enDataUrl(url: string): Promise<string> {
  if (url.startsWith("data:")) return url;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Cette image n'a pas pu être relue pour la retouche.");
  const blob = await res.blob();
  return await new Promise<string>((resoudre, rejeter) => {
    const l = new FileReader();
    l.onload = () => resoudre(String(l.result));
    l.onerror = () => rejeter(new Error("Lecture de l'image impossible."));
    l.readAsDataURL(blob);
  });
}

export function RegenererImageIA({
  urlActuelle,
  legende,
  onImage,
  className,
}: {
  /** Image en place ; sa présence autorise la retouche. */
  urlActuelle?: string;
  legende?: string;
  onImage: (dataUrl: string) => void;
  className?: string;
}) {
  const [ouvert, setOuvert] = React.useState(false);
  const [fournisseurs, setFournisseurs] = React.useState<Fournisseur[]>([]);
  const [choix, setChoix] = React.useState("");
  const [mode, setMode] = React.useState<"creer" | "retoucher">("creer");
  const [consigne, setConsigne] = React.useState("");
  const [format, setFormat] = React.useState("paysage");
  const [enCours, setEnCours] = React.useState(false);
  const [erreur, setErreur] = React.useState<string | null>(null);
  const [via, setVia] = React.useState<string | null>(null);
  const langue = React.useContext(LangueDuCours);

  const boutonRef = React.useRef<HTMLButtonElement>(null);
  const panneauRef = React.useRef<HTMLDivElement>(null);
  const [pos, setPos] = React.useState<{ top: number; left: number } | null>(null);

  React.useEffect(() => {
    if (!ouvert) return;
    chargerFournisseurs().then((f) => setFournisseurs(f.image));
  }, [ouvert]);

  React.useLayoutEffect(() => {
    if (!ouvert) {
      setPos(null);
      return;
    }
    const placer = () => {
      const b = boutonRef.current?.getBoundingClientRect();
      if (!b) return;
      const p = panneauRef.current?.getBoundingClientRect();
      const l = p?.width ?? 320;
      const h = p?.height ?? 340;
      const marge = 8;
      let left = b.left;
      let top = b.bottom + 6;
      if (left + l > window.innerWidth - marge) left = Math.max(marge, window.innerWidth - l - marge);
      if (top + h > window.innerHeight - marge) top = Math.max(marge, b.top - h - 6);
      setPos({ top, left });
    };
    placer();
    const t = window.setTimeout(placer, 0);
    window.addEventListener("scroll", placer, true);
    window.addEventListener("resize", placer);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("scroll", placer, true);
      window.removeEventListener("resize", placer);
    };
  }, [ouvert]);

  React.useEffect(() => {
    if (!ouvert) return;
    const dehors = (e: MouseEvent) => {
      const c = e.target as Node;
      if (panneauRef.current?.contains(c) || boutonRef.current?.contains(c)) return;
      setOuvert(false);
    };
    const echap = (e: KeyboardEvent) => e.key === "Escape" && setOuvert(false);
    document.addEventListener("mousedown", dehors);
    document.addEventListener("keydown", echap);
    return () => {
      document.removeEventListener("mousedown", dehors);
      document.removeEventListener("keydown", echap);
    };
  }, [ouvert]);

  const retouchePossible = Boolean(urlActuelle);
  const capables = fournisseurs.filter((f) => f.saitModifier);
  const utilisables = mode === "retoucher" ? capables : fournisseurs;

  async function lancer() {
    setEnCours(true);
    setErreur(null);
    setVia(null);
    try {
      const source =
        mode === "retoucher" && urlActuelle ? await enDataUrl(urlActuelle) : undefined;

      const res = await fetch("/api/ai/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: consigne.trim() || legende || "Educational illustration, clean flat design",
          format,
          langue,
          provider: choix || undefined,
          image_source: source,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.image) throw new Error(data.error ?? "Image non produite.");

      // Rangée comme un fichier importé : le bloc n'en garde que l'adresse.
      // Posée encodée, chaque image retouchée ajoutait un à deux mégaoctets
      // au cours, renvoyés en entier à chaque enregistrement.
      onImage(await rangerImage(data.image as string, legende || consigne.trim() || "illustration"));
      setVia(
        data.choixRespecte === false
          ? `Produit par ${data.fournisseur} — l'IA demandée n'a pas abouti.`
          : `Produit par ${data.fournisseur} (${data.modele}).`
      );
      window.setTimeout(() => setOuvert(false), 1600);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Erreur inattendue.");
    } finally {
      setEnCours(false);
    }
  }

  return (
    <>
      <button
        ref={boutonRef}
        type="button"
        title="Produire ou retoucher cette image avec l'IA"
        onClick={() => setOuvert((v) => !v)}
        className={cn(
          "flex h-9 items-center gap-1.5 rounded-md border px-3 text-xs transition-colors hover:bg-secondary",
          ouvert && "bg-secondary",
          className
        )}
      >
        <Sparkles className="h-3.5 w-3.5" />
        Image par IA
      </button>

      {ouvert &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={panneauRef}
            role="dialog"
            aria-label="Image par IA"
            style={{
              top: pos?.top ?? -9999,
              left: pos?.left ?? -9999,
              visibility: pos ? "visible" : "hidden",
            }}
            className="fixed z-[90] w-[min(22rem,calc(100vw-1rem))] rounded-lg border border-border bg-card p-3 text-card-foreground shadow-2xl"
          >
            <div className="mb-2 flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-sm font-semibold">
                <Wand2 className="h-4 w-4 text-primary" /> Image par IA
              </p>
              <button
                type="button"
                onClick={() => setOuvert(false)}
                aria-label="Fermer"
                className="rounded p-1 hover:bg-secondary"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Créer / retoucher */}
            <div className="mb-2 flex gap-1 rounded-md bg-secondary/60 p-0.5">
              {(
                [
                  { id: "creer" as const, label: "Créer une image" },
                  { id: "retoucher" as const, label: "Retoucher celle-ci" },
                ]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  disabled={m.id === "retoucher" && !retouchePossible}
                  onClick={() => setMode(m.id)}
                  className={cn(
                    "flex-1 rounded px-2 py-1 text-[11px] font-medium transition-colors disabled:opacity-40",
                    mode === m.id ? "bg-background shadow-sm" : "text-muted-foreground"
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {mode === "retoucher" && capables.length === 0 && (
              <p className="mb-2 flex items-start gap-1.5 rounded-md border border-amber-400/40 bg-amber-50 p-2 text-[11px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                <AlertTriangle className="mt-px h-3 w-3 shrink-0" />
                Aucune de vos clés ne sait retoucher une image. Il faut une clé Gemini
                (modèle « gemini-…-image ») ou OpenAI.
              </p>
            )}

            <label className="mb-2 block space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Quelle IA ?</span>
              <select
                value={choix}
                onChange={(e) => setChoix(e.target.value)}
                className="h-8 w-full rounded-md border border-input bg-transparent px-2 text-xs focus:outline-none focus:ring-1 focus:ring-ring"
              >
                <option value="">Automatique</option>
                {utilisables.map((f) => (
                  <option key={`${f.provider}-${f.model}`} value={f.provider}>
                    {f.label} — {f.model}
                  </option>
                ))}
              </select>
            </label>

            <label className="mb-2 block space-y-1">
              <span className="text-xs font-medium text-muted-foreground">
                {mode === "retoucher" ? "Que faut-il changer ?" : "Que doit montrer l'image ?"}
              </span>
              <textarea
                value={consigne}
                onChange={(e) => setConsigne(e.target.value)}
                rows={3}
                placeholder={
                  mode === "retoucher"
                    ? "ex. ajoute un gilet haute visibilité sur l'agent au premier plan"
                    : "ex. schéma des zones d'un aéroport vues de dessus, style plat"
                }
                className="w-full rounded-md border border-input bg-transparent px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-ring"
              />
            </label>

            {mode === "creer" && (
              <label className="mb-2 block space-y-1">
                <span className="text-xs font-medium text-muted-foreground">Format</span>
                <select
                  value={format}
                  onChange={(e) => setFormat(e.target.value)}
                  className="h-8 w-full rounded-md border border-input bg-transparent px-2 text-xs focus:outline-none focus:ring-1 focus:ring-ring"
                >
                  <option value="paysage">Paysage</option>
                  <option value="carre">Carré</option>
                  <option value="portrait">Portrait</option>
                </select>
              </label>
            )}

            {erreur && (
              <p className="mb-2 rounded-md border border-destructive/40 bg-destructive/5 p-2 text-[11px] text-destructive">
                {erreur}
              </p>
            )}
            {via && (
              <p className="mb-2 rounded-md border border-emerald-400/40 bg-emerald-50 p-2 text-[11px] text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                {via}
              </p>
            )}

            <button
              type="button"
              onClick={lancer}
              disabled={enCours || utilisables.length === 0}
              className="flex w-full items-center justify-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-50"
            >
              {enCours ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              {enCours
                ? "Production…"
                : mode === "retoucher"
                  ? "Retoucher l'image"
                  : "Produire l'image"}
            </button>

            <p className="mt-2 text-[10px] leading-snug text-muted-foreground">
              Une image peut prendre une trentaine de secondes.
            </p>
          </div>,
          document.body
        )}
    </>
  );
}
