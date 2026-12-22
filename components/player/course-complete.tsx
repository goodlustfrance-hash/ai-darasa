"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Award,
  CalendarCheck,
  Clock,
  GraduationCap,
  Home,
  Layers,
  Loader2,
  RotateCcw,
  Target,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";

// ============================================================
// Écran de fin de formation.
//
// Le lecteur se terminait sur un encart discret en bas de la dernière leçon,
// qu'il fallait avoir fait défiler pour voir. Terminer une formation est
// pourtant le seul moment du parcours qui mérite d'occuper tout l'écran :
// c'est là que l'étudiant décide s'il en commence une autre.
//
// Les chiffres affichés sont ceux dont il dispose réellement — temps passé,
// leçons validées, date d'achèvement, résultats de QCM. Rien n'est inventé
// pour remplir une case : une statistique fausse sur un écran de félicita-
// tions, c'est un compliment qui sonne creux.
// ============================================================

export interface FinDeFormation {
  titreFormation: string;
  /** Leçons validées / total. */
  leconsFaites: number;
  leconsTotal: number;
  /** Temps passé dans le lecteur, en secondes. */
  secondes: number;
  /** Date d'achèvement. */
  termineLe: Date;
  /** Résultats cumulés des QCM de la formation, si l'étudiant en a passé. */
  quiz?: { justes: number; total: number } | null;
  /** Adresse de l'espace apprenant. */
  accueilHref: string;
  /** Fermer et revenir à la formation. */
  onFermer: () => void;
  /** Effacer l'avancement et repartir de la première leçon. */
  onRecommencer: () => void;
  /** Téléchargement du certificat ; absent si l'organisme n'en délivre pas. */
  onCertificat?: () => Promise<void> | void;
}

export function CourseComplete(props: FinDeFormation) {
  const [certificatEnCours, setCertificatEnCours] = React.useState(false);

  async function telechargerCertificat() {
    if (!props.onCertificat || certificatEnCours) return;
    setCertificatEnCours(true);
    try {
      await props.onCertificat();
    } finally {
      setCertificatEnCours(false);
    }
  }

  // Fermeture à la touche Échap : l'écran couvre tout, il doit se quitter
  // sans chercher le bouton.
  React.useEffect(() => {
    const auClavier = (e: KeyboardEvent) => {
      if (e.key === "Escape") props.onFermer();
    };
    window.addEventListener("keydown", auClavier);
    return () => window.removeEventListener("keydown", auClavier);
  }, [props]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Formation terminée"
      className="fixed inset-0 z-[60] overflow-y-auto bg-gradient-to-br from-[hsl(var(--brand-primary))] via-[hsl(var(--brand-primary))] to-[hsl(var(--brand-secondary))]"
    >
      <Confettis />

      <button
        type="button"
        onClick={props.onFermer}
        aria-label="Fermer"
        className="absolute right-4 top-4 z-10 rounded-full bg-white/15 p-2 text-white backdrop-blur transition-colors hover:bg-white/25"
      >
        <X className="h-5 w-5" />
      </button>

      <div className="relative flex min-h-full justify-center p-4 pb-16 pt-24">
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="my-auto w-full max-w-2xl rounded-3xl bg-card p-6 pt-14 text-center shadow-2xl sm:p-10 sm:pt-16"
        >
          {/* Trophée, à cheval sur le bord haut de la carte */}
          <div className="-mt-24 mb-6 flex justify-center sm:-mt-28">
            <motion.span
              initial={{ scale: 0.6, rotate: -12 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ delay: 0.15, type: "spring", stiffness: 220, damping: 14 }}
              className="flex h-24 w-24 items-center justify-center rounded-full border-[6px] border-card bg-gradient-to-br from-[hsl(var(--brand-primary))] to-[hsl(var(--brand-secondary))] text-white shadow-xl"
            >
              <img className="w-24 max-w-none" alt="" src="/images/premium/diplome.webp" />
            </motion.span>
          </div>

          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Félicitations !</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            <span className="font-semibold text-[hsl(var(--brand-primary))]">
              {props.titreFormation}
            </span>{" "}
            : formation terminée
          </p>

          {/* Chiffres du parcours */}
          <div className="mt-8 grid gap-3 sm:grid-cols-3">
            <Chiffre icone={Clock} valeur={dureeLisible(props.secondes)} libelle="Temps total" />
            <Chiffre
              icone={Layers}
              valeur={`${props.leconsFaites}${props.leconsTotal ? ` / ${props.leconsTotal}` : ""}`}
              libelle={props.leconsFaites > 1 ? "Leçons terminées" : "Leçon terminée"}
            />
            <Chiffre
              icone={CalendarCheck}
              valeur={props.termineLe.toLocaleDateString("fr-FR")}
              libelle="Date de fin"
            />
          </div>

          {/* Résultats de QCM — seulement s'il y en a eu */}
          {props.quiz && props.quiz.total > 0 && (
            <div className="mt-3 flex items-center justify-center gap-3 rounded-2xl border bg-secondary/40 p-4 text-left">
              <Target className="h-5 w-5 shrink-0 text-[hsl(var(--brand-primary))]" />
              <p className="text-sm">
                <span className="font-semibold">
                  {props.quiz.justes} bonne{props.quiz.justes > 1 ? "s" : ""} réponse
                  {props.quiz.justes > 1 ? "s" : ""}
                </span>{" "}
                sur {props.quiz.total} question{props.quiz.total > 1 ? "s" : ""} de QCM
                <span className="text-muted-foreground">
                  {" "}
                  · {Math.round((props.quiz.justes / props.quiz.total) * 100)} %
                </span>
              </p>
            </div>
          )}

          <div className="mt-3 flex items-center gap-3 rounded-2xl border border-[hsl(var(--brand-primary))]/25 bg-[hsl(var(--brand-primary))]/10 p-4 text-left">
            <GraduationCap className="h-6 w-6 shrink-0 text-[hsl(var(--brand-primary))]" />
            <div>
              <p className="text-sm font-semibold">Vous avez terminé tous les modules !</p>
              <p className="text-xs text-muted-foreground">
                Bravo pour votre engagement jusqu&apos;au bout.
              </p>
            </div>
          </div>

          {props.onCertificat && (
            <Button
              variant="gradient"
              size="lg"
              className="mt-7 w-full"
              disabled={certificatEnCours}
              onClick={telechargerCertificat}
            >
              {certificatEnCours ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Award className="h-4 w-4" />
              )}
              Télécharger mon certificat
            </Button>
          )}

          <p className="mt-5 text-xs text-muted-foreground">
            Chaque compétence acquise est un pas de plus vers l&apos;excellence.
          </p>

          <div className="mt-6 grid gap-2 border-t pt-6 sm:grid-cols-3">
            <Button variant="outline" onClick={props.onFermer}>
              <ArrowLeft className="h-4 w-4" /> Retour
            </Button>
            <Button variant="outline" asChild>
              <Link href={props.accueilHref}>
                <Home className="h-4 w-4" /> Accueil
              </Link>
            </Button>
            <Button variant="outline" onClick={props.onRecommencer}>
              <RotateCcw className="h-4 w-4" /> Recommencer
            </Button>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

function Chiffre({
  icone: Icone,
  valeur,
  libelle,
}: {
  icone: React.ComponentType<{ className?: string }>;
  valeur: string;
  libelle: string;
}) {
  return (
    <div className="rounded-2xl border bg-secondary/30 p-4">
      <Icone className="mx-auto mb-2 h-5 w-5 text-[hsl(var(--brand-primary))]" />
      <p className="text-xl font-bold tabular-nums tracking-tight">{valeur}</p>
      <p className="mt-0.5 text-[11px] uppercase tracking-wider text-muted-foreground">{libelle}</p>
    </div>
  );
}

/** « 0 min », « 47 min », « 2 h 05 ». */
function dureeLisible(secondes: number): string {
  const minutes = Math.floor(Math.max(0, secondes) / 60);
  if (minutes < 60) return `${minutes} min`;
  const heures = Math.floor(minutes / 60);
  return `${heures} h ${String(minutes % 60).padStart(2, "0")}`;
}

/**
 * Confettis.
 *
 * Dessinés sur un canvas plutôt qu'en éléments animés : cent morceaux de
 * papier qui tombent, c'est cent recalculs de mise en page par image si on
 * les confie au DOM.
 *
 * L'animation ne se lance pas si le système demande à réduire les animations.
 * Ce qui gêne dans ce réglage, ce sont les déplacements — et il n'y a ici que
 * cela : on n'affiche alors rien du tout, la page reste parfaitement lisible.
 */
function Confettis() {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);

  React.useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let largeur = 0;
    let hauteur = 0;

    const redimensionner = () => {
      largeur = canvas.clientWidth;
      hauteur = canvas.clientHeight;
      canvas.width = largeur * dpr;
      canvas.height = hauteur * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    redimensionner();
    window.addEventListener("resize", redimensionner);

    const COULEURS = ["#fbbf24", "#f97316", "#ef4444", "#22c55e", "#3b82f6", "#a855f7", "#ffffff"];
    const morceaux = Array.from({ length: 140 }, () => ({
      x: Math.random() * largeur,
      y: -Math.random() * hauteur,
      l: 5 + Math.random() * 6,
      h: 8 + Math.random() * 8,
      vy: 45 + Math.random() * 90,
      vx: -25 + Math.random() * 50,
      angle: Math.random() * Math.PI * 2,
      vitesseAngle: -2.5 + Math.random() * 5,
      couleur: COULEURS[Math.floor(Math.random() * COULEURS.length)],
    }));

    let frame = 0;
    let precedent = performance.now();
    const debut = precedent;
    const DUREE = 6000;

    const dessiner = (maintenant: number) => {
      // Le temps écoulé est mesuré, jamais supposé : dans un onglet caché le
      // navigateur espace les images, et compter les images ferait durer les
      // confettis bien plus longtemps que les six secondes prévues.
      const dt = Math.min((maintenant - precedent) / 1000, 0.05);
      precedent = maintenant;

      const age = maintenant - debut;
      const opacite = age > DUREE - 1200 ? Math.max(0, (DUREE - age) / 1200) : 1;

      ctx.clearRect(0, 0, largeur, hauteur);
      ctx.globalAlpha = opacite;

      for (const m of morceaux) {
        m.y += m.vy * dt;
        m.x += m.vx * dt;
        m.angle += m.vitesseAngle * dt;
        if (m.y > hauteur + 20) {
          m.y = -20;
          m.x = Math.random() * largeur;
        }
        ctx.save();
        ctx.translate(m.x, m.y);
        ctx.rotate(m.angle);
        ctx.fillStyle = m.couleur;
        ctx.fillRect(-m.l / 2, -m.h / 2, m.l, m.h);
        ctx.restore();
      }

      ctx.globalAlpha = 1;
      if (age < DUREE) frame = requestAnimationFrame(dessiner);
      else ctx.clearRect(0, 0, largeur, hauteur);
    };

    frame = requestAnimationFrame(dessiner);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", redimensionner);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
