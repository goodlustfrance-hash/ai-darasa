"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Check,
  Globe,
  GraduationCap,
  Mic2,
  Smartphone,
  Sparkles,
  Wand2,
} from "lucide-react";
import { CarteLumineuse, Reveal } from "./primitives";
import { cn } from "@/lib/utils";

// ============================================================
// Grille « bento » : quatre atouts, deux grands blocs et deux petits.
//
// Chaque bloc montre la fonction au lieu de la décrire. Une capture
// d'écran aurait été plus simple, mais elle vieillit à la première
// évolution de l'interface, et elle ne dit rien du RYTHME — or c'est
// précisément ce qu'on vend ici : un cours qui s'écrit tout seul.
//
// Toutes les démonstrations sont muettes tant qu'elles ne sont pas à
// l'écran, et immobiles si le système demande moins d'animation.
// ============================================================

function useVisible<T extends HTMLElement>() {
  const ref = React.useRef<T>(null);
  const [vu, setVu] = React.useState(false);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(([e]) => setVu(e.isIntersecting), { threshold: 0.3 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return { ref, vu };
}

// ------------------------------------------------------------
// 1. Génération de script
// ------------------------------------------------------------

const EXTRAITS = [
  "Module 1 — Les fondamentaux de la sécurité sur chantier",
  "Leçon 1.2 — Identifier les risques de co-activité",
  "Exercice — Analyser un plan de prévention réel",
  "Quiz — 4 questions, corrigées et expliquées",
];

function DemoScript() {
  const { ref, vu } = useVisible<HTMLDivElement>();
  const sansMouvement = useReducedMotion();
  const [ligne, setLigne] = React.useState(0);
  const [n, setN] = React.useState(sansMouvement ? EXTRAITS[0].length : 0);

  React.useEffect(() => {
    if (!vu || sansMouvement) return;
    const courante = EXTRAITS[ligne];

    if (n < courante.length) {
      const t = setTimeout(() => setN((v) => v + 1), 26);
      return () => clearTimeout(t);
    }
    // Ligne terminée : on marque une pause, puis on passe à la suivante.
    const t = setTimeout(() => {
      setLigne((l) => (l + 1) % EXTRAITS.length);
      setN(0);
    }, 1400);
    return () => clearTimeout(t);
  }, [vu, n, ligne, sansMouvement]);

  return (
    <div ref={ref} className="mt-6 rounded-2xl border border-white/[0.06] bg-black/40 p-5 font-mono text-[13px]">
      {EXTRAITS.map((t, i) => (
        <div
          key={t}
          className={cn(
            "flex items-start gap-2 py-1 transition-opacity duration-500",
            i < ligne ? "opacity-40" : i === ligne ? "opacity-100" : "opacity-0"
          )}
        >
          <span className="select-none text-white/25">{String(i + 1).padStart(2, "0")}</span>
          <span className="text-white/80">
            {i < ligne ? t : i === ligne ? t.slice(0, n) : ""}
            {i === ligne && !sansMouvement && (
              <motion.span
                aria-hidden
                animate={{ opacity: [1, 0, 1] }}
                transition={{ duration: 1, repeat: Infinity }}
                className="ml-0.5 inline-block h-[1em] w-[2px] translate-y-[2px] bg-cyan-300"
              />
            )}
          </span>
        </div>
      ))}
    </div>
  );
}

// ------------------------------------------------------------
// 2. Studio vocal
// ------------------------------------------------------------

/**
 * Visualiseur d'ondes.
 *
 * Les hauteurs sont tirées d'une formule sinusoïdale et non d'un tirage
 * aléatoire : un vrai hasard donne un hérisson, là où une voix humaine
 * produit des enveloppes régulières. Le motif est fixé une fois pour
 * toutes — recalculé à chaque rendu, il scintillerait.
 */
const BARRES = Array.from({ length: 34 }, (_, i) => {
  const enveloppe = Math.sin((i / 33) * Math.PI);
  const detail = 0.55 + 0.45 * Math.sin(i * 1.7);
  // Arrondi à deux décimales, et non laissé brut : Node et le navigateur
  // n'écrivent pas le même nombre de décimales pour un même flottant
  // (36.147708037856084 contre 36.14770803785608). L'écart portait sur un
  // attribut `style` rendu des deux côtés, et React refusait l'hydratation.
  return Number((Math.max(0.12, enveloppe * detail) * 100).toFixed(2));
});

function DemoVoix() {
  const { ref, vu } = useVisible<HTMLDivElement>();
  const sansMouvement = useReducedMotion();
  const anime = vu && !sansMouvement;

  return (
    <div ref={ref} className="mt-6">
      <div className="flex h-24 items-center justify-center gap-[3px] rounded-2xl border border-white/[0.06] bg-black/40 px-4">
        {BARRES.map((h, i) => (
          <motion.span
            key={i}
            className="w-[3px] rounded-full"
            style={{
              background: "linear-gradient(to top,#7c4dff,#22d3ee)",
              height: `${h}%`,
            }}
            animate={anime ? { scaleY: [1, 0.45 + (h / 100) * 0.7, 0.7, 1] } : { scaleY: 1 }}
            transition={
              anime
                ? { duration: 1.6 + (i % 5) * 0.22, repeat: Infinity, ease: "easeInOut" }
                : undefined
            }
          />
        ))}
      </div>
      <p className="mt-4 text-[13px] text-white/45">
        68 voix neurales — français, anglais, espagnol, portugais, arabe.
      </p>
    </div>
  );
}

// ------------------------------------------------------------
// 3. Quiz automatique
// ------------------------------------------------------------

const QUESTION = {
  intitule: "Que doit contenir un plan de prévention ?",
  options: [
    "Uniquement la liste des intervenants",
    "L'analyse des risques liés à la co-activité",
    "Le planning commercial du chantier",
  ],
  bonne: 1,
};

function DemoQuiz() {
  const [genere, setGenere] = React.useState(false);
  const [choix, setChoix] = React.useState<number | null>(null);

  return (
    <div className="mt-6">
      <AnimatePresence mode="wait">
        {!genere ? (
          <motion.button
            key="bouton"
            type="button"
            onClick={() => setGenere(true)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-white/15 bg-black/40 px-4 py-8 text-[13px] font-medium text-white/60 transition-colors hover:border-white/30 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          >
            <Sparkles className="h-4 w-4" />
            Générer une question
          </motion.button>
        ) : (
          <motion.div
            key="question"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 90, damping: 16 }}
            className="rounded-2xl border border-white/[0.06] bg-black/40 p-4"
          >
            <p className="text-[13px] font-medium text-white/85">{QUESTION.intitule}</p>
            <div className="mt-3 space-y-1.5">
              {QUESTION.options.map((o, i) => {
                const choisi = choix === i;
                const juste = i === QUESTION.bonne;
                const revele = choix !== null;
                return (
                  <motion.button
                    key={o}
                    type="button"
                    onClick={() => setChoix(i)}
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.08 * i }}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-[12.5px] transition-colors",
                      revele && juste
                        ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-200"
                        : choisi
                          ? "border-rose-400/40 bg-rose-400/10 text-rose-200"
                          : "border-white/[0.06] text-white/60 hover:border-white/20 hover:text-white"
                    )}
                  >
                    {o}
                    {revele && juste && <Check className="h-3.5 w-3.5 shrink-0" />}
                  </motion.button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ------------------------------------------------------------
// 4. Export multi-plateforme
// ------------------------------------------------------------

const CIBLES = [
  { icone: GraduationCap, nom: "SCORM 1.2", detail: "Moodle, 360Learning" },
  { icone: Globe, nom: "HTML autonome", detail: "Un seul fichier" },
  { icone: Smartphone, nom: "Mobile", detail: "Hors ligne" },
];

function DemoExport() {
  const sansMouvement = useReducedMotion();

  return (
    <div className="mt-6 grid gap-3 sm:grid-cols-3" style={{ perspective: "900px" }}>
      {CIBLES.map((c, i) => (
        <motion.div
          key={c.nom}
          className="rounded-2xl border border-white/[0.06] bg-black/40 p-4 text-center"
          style={{ transformStyle: "preserve-3d" }}
          animate={
            sansMouvement
              ? undefined
              : { y: [0, -9, 0], rotateX: [0, 6, 0], rotateY: [0, -5, 0] }
          }
          transition={{
            duration: 5 + i,
            repeat: Infinity,
            ease: "easeInOut",
            delay: i * 0.5,
          }}
          whileHover={{ scale: 1.04 }}
        >
          <c.icone className="mx-auto h-6 w-6 text-cyan-300" />
          <p className="mt-2.5 text-[13px] font-medium text-white/85">{c.nom}</p>
          <p className="text-[11.5px] text-white/40">{c.detail}</p>
        </motion.div>
      ))}
    </div>
  );
}

// ------------------------------------------------------------
// La grille
// ------------------------------------------------------------

function Bloc({
  icone: Icone,
  titre,
  texte,
  children,
  className,
  couleur,
  delai,
}: {
  icone: React.ElementType;
  titre: string;
  texte: string;
  children: React.ReactNode;
  className?: string;
  couleur: string;
  delai: number;
}) {
  return (
    <Reveal delay={delai} className={className}>
      <CarteLumineuse couleur={couleur} className="h-full p-6 sm:p-8">
        <div
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.08]"
          style={{ background: `color-mix(in srgb, ${couleur} 18%, transparent)` }}
        >
          <Icone className="h-5 w-5" style={{ color: couleur }} />
        </div>
        <h3 className="mt-5 text-lg font-semibold tracking-[-0.01em] text-white">{titre}</h3>
        <p className="mt-2 max-w-md text-[14px] leading-relaxed text-white/50">{texte}</p>
        {children}
      </CarteLumineuse>
    </Reveal>
  );
}

export function Bento() {
  return (
    <section id="fonctions" className="relative bg-black py-24 sm:py-32">
      <div className="mx-auto max-w-7xl px-6">
        <Reveal>
          <p className="text-[13px] font-medium uppercase tracking-[0.18em] text-white/35">
            Ce que fait la plateforme
          </p>
          <h2 className="mt-4 max-w-2xl text-balance text-3xl font-semibold tracking-[-0.03em] text-white sm:text-5xl">
            D&apos;un document brut à une formation complète.
          </h2>
        </Reveal>

        <div className="mt-14 grid gap-4 md:grid-cols-3">
          <Bloc
            icone={Wand2}
            titre="Génération de script IA"
            texte="Déposez un PDF, un support de cours ou quelques notes. La plateforme en tire un plan, puis rédige chaque leçon."
            couleur="#7c4dff"
            delai={0}
            className="md:col-span-2"
          >
            <DemoScript />
          </Bloc>

          <Bloc
            icone={Mic2}
            titre="Studio vocal"
            texte="Chaque leçon se met en voix, dans la langue de votre choix."
            couleur="#22d3ee"
            delai={0.08}
          >
            <DemoVoix />
          </Bloc>

          <Bloc
            icone={Sparkles}
            titre="Quiz automatiques"
            texte="Questions, options et corrigés expliqués — générés depuis le contenu réel de la leçon."
            couleur="#c026d3"
            delai={0.16}
          >
            <DemoQuiz />
          </Bloc>

          <Bloc
            icone={Globe}
            titre="Export multi-plateforme"
            texte="Votre formation part vers n'importe quel LMS, ou vit seule dans un fichier. Voix off et quiz compris."
            couleur="#22d3ee"
            delai={0.24}
            className="md:col-span-2"
          >
            <DemoExport />
          </Bloc>
        </div>
      </div>
    </section>
  );
}
