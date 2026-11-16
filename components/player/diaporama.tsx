"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Captions,
  CaptionsOff,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";
import { dureeEstimee, dureeLisible, paroleDe } from "@/lib/diaporama";
import {
  DEFAULT_VOICE_SETTINGS,
  createSpeech,
  fetchNeuralAudio,
  prendreLaParole,
  rendreLaParole,
  type Orateur,
  type SpeechController,
} from "@/lib/speech";
import type { CourseVoiceSettings, DiaporamaBlock } from "@/lib/types";
import { cn } from "@/lib/utils";

// ============================================================
// Diaporama commenté — le lecteur.
//
// Il se regarde comme une vidéo : on appuie sur lecture, la voix commente,
// les diapositives s'enchaînent d'elles-mêmes. Mais rien n'est figé dans un
// fichier : la voix est synthétisée à partir du commentaire de chaque
// diapositive, avec la voix réglée sur le cours.
//
// CE QUI PILOTE L'AVANCE, c'est l'audio, jamais un minuteur. Une durée
// estimée ferait changer de diapositive au milieu d'une phrase dès que la
// voix choisie parle un peu plus lentement que prévu.
//
// Un seul élément <audio> sert tout le diaporama. Sur iPhone, un son ne
// peut démarrer que dans le geste de l'utilisateur ; l'élément est donc
// « déverrouillé » au premier appui, puis réutilisé pour les diapositives
// suivantes, qui démarrent sans geste.
// ============================================================

/** Un dixième de seconde de silence : de quoi déverrouiller l'audio. */
const SILENCE =
  "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";

/** Temps d'affichage d'une diapositive qui n'a rien à dire. */
const PAUSE_MUETTE_MS = 4000;

type Etat = "arret" | "charge" | "lecture" | "pause" | "fini";

/** Découpe un commentaire en phrases, pour les sous-titres. */
function phrasesDe(texte: string): string[] {
  const p = texte
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return p.length ? p : texte.trim() ? [texte.trim()] : [];
}

/**
 * Phrase en cours, d'après la position dans l'audio.
 *
 * Une voix de synthèse parle à débit constant : la part du temps écoulé
 * correspond, à peu de chose près, à la part des caractères prononcés.
 */
function phraseA(phrases: string[], ratio: number): number {
  const total = phrases.reduce((a, p) => a + p.length, 0);
  if (!total) return 0;
  let cumul = 0;
  for (let i = 0; i < phrases.length; i++) {
    cumul += phrases[i].length;
    if (ratio <= cumul / total) return i;
  }
  return phrases.length - 1;
}

export function Diaporama({
  block,
  voix,
}: {
  block: DiaporamaBlock;
  /** Réglages de voix du cours ; à défaut, la voix française par défaut. */
  voix?: CourseVoiceSettings;
}) {
  const slides = block.slides;
  const reglages = voix ?? DEFAULT_VOICE_SETTINGS;
  const sansMouvement = useReducedMotion();

  const [index, setIndex] = React.useState(0);
  const [etat, setEtat] = React.useState<Etat>("arret");
  /** Avancement dans la diapositive en cours, de 0 à 1. */
  const [progres, setProgres] = React.useState(0);
  const [phrase, setPhrase] = React.useState(0);
  const [sousTitres, setSousTitres] = React.useState(true);
  const [pleinEcran, setPleinEcran] = React.useState(false);
  /** La voix du serveur a fait défaut : on le dit, une fois. */
  const [repli, setRepli] = React.useState(false);

  const cadreRef = React.useRef<HTMLDivElement>(null);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const secoursRef = React.useRef<SpeechController | null>(null);
  const minuteurRef = React.useRef<number | null>(null);
  // Chaque lancement prend un numéro ; une réponse arrivée après un
  // changement de diapositive reconnaît qu'elle n'est plus attendue.
  const jetonRef = React.useRef(0);
  /**
   * La pause vient-elle du bouton Pause ?
   *
   * Dans ce cas l'audio est simplement suspendu, ses écouteurs en place :
   * on peut reprendre où l'on s'était arrêté. Quand c'est un AUTRE lecteur
   * qui a pris la parole, tout a été débranché — reprendre l'audio tel quel
   * le ferait parler sans que la barre avance ni que la diapositive
   * suivante s'enchaîne. Il faut alors relancer la diapositive.
   */
  const pauseDouceRef = React.useRef(false);
  /** Images qui n'ont pas pu être chargées, par diapositive. */
  const [cassees, setCassees] = React.useState<ReadonlySet<string>>(new Set());
  const indexRef = React.useRef(0);
  indexRef.current = index;

  const total = slides.length;
  const slide = slides[Math.min(index, total - 1)];
  const phrases = React.useMemo(() => phrasesDe(slide ? paroleDe(slide) : ""), [slide]);

  // ── Arrêt ───────────────────────────────────────────────────────────

  const couper = React.useCallback(() => {
    jetonRef.current += 1;
    pauseDouceRef.current = false;
    if (minuteurRef.current != null) {
      window.clearTimeout(minuteurRef.current);
      minuteurRef.current = null;
    }
    const a = audioRef.current;
    if (a) {
      a.onended = null;
      a.ontimeupdate = null;
      a.onerror = null;
      a.pause();
    }
    secoursRef.current?.stop();
    secoursRef.current = null;
  }, []);

  const orateur = React.useMemo<Orateur>(
    () => ({
      stop: () => couper(),
      // Un paragraphe de la leçon vient d'être lancé : on s'efface.
      interrompu: () => setEtat((e) => (e === "fini" ? e : "pause")),
    }),
    [couper]
  );

  React.useEffect(
    () => () => {
      couper();
      rendreLaParole(orateur);
    },
    [couper, orateur]
  );

  // Le formateur a retiré des diapositives pendant l'aperçu.
  React.useEffect(() => {
    if (index > total - 1) setIndex(Math.max(0, total - 1));
  }, [index, total]);

  // ── Lecture d'une diapositive ───────────────────────────────────────

  const jouer = React.useCallback(
    async (i: number) => {
      couper();
      const jeton = jetonRef.current;
      const cible = slides[i];
      if (!cible) return;

      setIndex(i);
      setProgres(0);
      setPhrase(0);
      prendreLaParole(orateur);

      const suite = () => {
        if (jeton !== jetonRef.current) return;
        if (i < slides.length - 1) {
          void jouer(i + 1);
        } else {
          setProgres(1);
          setEtat("fini");
          rendreLaParole(orateur);
        }
      };

      const texte = paroleDe(cible);
      if (!texte) {
        // Diapositive muette : elle reste à l'écran le temps d'être lue.
        setEtat("lecture");
        minuteurRef.current = window.setTimeout(suite, PAUSE_MUETTE_MS);
        return;
      }

      const lesPhrases = phrasesDe(texte);
      setEtat("charge");

      try {
        const url = await fetchNeuralAudio(texte, reglages);
        if (jeton !== jetonRef.current) return;

        const a = (audioRef.current ??= new Audio());
        a.src = url;
        a.ontimeupdate = () => {
          if (jeton !== jetonRef.current || !a.duration || !isFinite(a.duration)) return;
          const ratio = Math.min(1, a.currentTime / a.duration);
          setProgres(ratio);
          setPhrase(phraseA(lesPhrases, ratio));
        };
        a.onended = suite;
        a.onerror = suite;
        await a.play();
        if (jeton !== jetonRef.current) return;
        setEtat("lecture");

        // La diapositive suivante se prépare pendant que celle-ci parle :
        // sans cela, chaque changement marquait un blanc de deux secondes.
        const apres = slides[i + 1];
        if (apres) {
          const t = paroleDe(apres);
          if (t) void fetchNeuralAudio(t, reglages).catch(() => "");
        }
      } catch {
        if (jeton !== jetonRef.current) return;
        // Serveur de voix injoignable, quota atteint ou lecture refusée :
        // la voix du navigateur prend le relais plutôt que le silence.
        setRepli(true);
        setEtat("lecture");
        const moteur = createSpeech(reglages);
        secoursRef.current = moteur;
        moteur.speak(lesPhrases, (j) => {
          if (jeton !== jetonRef.current) return;
          if (j < 0) {
            suite();
          } else {
            setPhrase(j);
            setProgres(j / Math.max(1, lesPhrases.length));
          }
        });
      }
    },
    [couper, orateur, reglages, slides]
  );

  // ── Commandes ───────────────────────────────────────────────────────

  function basculer() {
    if (etat === "lecture" || etat === "charge") {
      // Pause : la voix du navigateur ne sait pas reprendre proprement une
      // phrase interrompue, on repartira du début de la diapositive.
      if (secoursRef.current || etat === "charge") {
        couper();
      } else {
        audioRef.current?.pause();
        pauseDouceRef.current = true;
        if (minuteurRef.current != null) {
          window.clearTimeout(minuteurRef.current);
          minuteurRef.current = null;
        }
      }
      setEtat("pause");
      return;
    }

    // Déverrouillage, DANS le geste : indispensable sur iPhone, sans effet
    // ailleurs.
    if (!audioRef.current) {
      const a = new Audio(SILENCE);
      audioRef.current = a;
      void a.play().catch(() => {});
    }

    const a = audioRef.current;
    const reprise =
      etat === "pause" &&
      pauseDouceRef.current &&
      a &&
      a.src &&
      !a.src.startsWith("data:") &&
      !a.ended &&
      a.currentTime > 0;
    if (reprise && a) {
      pauseDouceRef.current = false;
      prendreLaParole(orateur);
      void a.play();
      setEtat("lecture");
      return;
    }
    void jouer(etat === "fini" ? 0 : index);
  }

  function aller(i: number) {
    const cible = Math.max(0, Math.min(total - 1, i));
    if (etat === "lecture" || etat === "charge") {
      void jouer(cible);
      return;
    }
    couper();
    setIndex(cible);
    setProgres(0);
    setPhrase(0);
    setEtat("arret");
  }

  function clavier(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      aller(indexRef.current + 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      aller(indexRef.current - 1);
    } else if ((e.key === " " || e.key === "k") && e.target === e.currentTarget) {
      // Seulement quand le cadre lui-même a le focus : sur un bouton,
      // Espace déclenche déjà ce bouton.
      e.preventDefault();
      basculer();
    }
  }

  // ── Plein écran ─────────────────────────────────────────────────────

  React.useEffect(() => {
    const suivre = () => setPleinEcran(document.fullscreenElement === cadreRef.current);
    document.addEventListener("fullscreenchange", suivre);
    return () => document.removeEventListener("fullscreenchange", suivre);
  }, []);

  function basculerPleinEcran() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void cadreRef.current?.requestFullscreen?.().catch(() => {});
  }

  if (!slide) return null;

  // Une image qui ne se charge pas — adresse morte, service saturé — est
  // retirée de la diapositive, qui reprend toute la largeur. Laissée en
  // place, elle réservait la moitié de la scène à un cadre vide.
  const image = slide.image && !cassees.has(slide.id) ? slide.image : null;

  const enLecture = etat === "lecture" || etat === "charge";
  const fondu = sansMouvement ? { duration: 0 } : { duration: 0.35, ease: [0.22, 1, 0.36, 1] as const };

  return (
    <div
      ref={cadreRef}
      tabIndex={0}
      onKeyDown={clavier}
      role="group"
      aria-roledescription="diaporama commenté"
      aria-label={block.title || "Diaporama commenté"}
      className={cn(
        "group/dia overflow-hidden rounded-2xl border border-white/10 bg-[#0b1020] text-white shadow-lg outline-none",
        "focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
        pleinEcran && "flex h-full flex-col rounded-none border-0"
      )}
    >
      {/* ── Scène ── */}
      <div
        className={cn(
          "relative isolate flex min-h-[21rem] flex-col sm:aspect-video sm:min-h-0",
          pleinEcran && "min-h-0 flex-1 sm:aspect-auto"
        )}
        style={{ containerType: "inline-size" }}
      >
        {/* Fond : deux halos aux couleurs de l'organisme, sur une nuit bleue. */}
        <div
          aria-hidden
          className="absolute inset-0 -z-10"
          style={{
            background:
              "radial-gradient(90% 120% at 0% 0%, hsl(var(--brand-primary) / 0.42), transparent 60%), radial-gradient(70% 90% at 100% 100%, hsl(var(--brand-secondary) / 0.28), transparent 60%)",
          }}
        />

        <div className="flex items-center justify-between gap-3 px-5 pt-4 text-[11px] font-medium uppercase tracking-[0.12em] text-white/60 sm:px-8 sm:pt-6">
          <span className="truncate">{block.title || "Diaporama commenté"}</span>
          <span className="shrink-0 tabular-nums">
            {index + 1} / {total}
          </span>
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={slide.id}
            initial={{ opacity: 0, x: sansMouvement ? 0 : 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: sansMouvement ? 0 : -24 }}
            transition={fondu}
            className={cn(
              "flex flex-1 flex-col gap-5 px-5 pb-20 pt-5 sm:grid sm:items-center sm:gap-8 sm:px-8 sm:pb-[4.5rem] sm:pt-6",
              image ? "sm:grid-cols-[minmax(0,1fr)_minmax(0,0.82fr)]" : "sm:grid-cols-1"
            )}
          >
            <div className={cn("min-w-0", !image && "sm:max-w-[82%]")}>
              <h3
                className="font-bold leading-[1.12] tracking-tight [text-wrap:balance]"
                style={{ fontSize: "clamp(1.3rem, 4.4cqw, 3.2rem)" }}
              >
                {slide.title}
              </h3>
              {slide.points.length > 0 && (
                <ul className="mt-4 space-y-2 sm:mt-[3cqw] sm:space-y-[1.2cqw]">
                  {slide.points.map((p, i) => (
                    <motion.li
                      key={`${slide.id}-${i}`}
                      initial={{ opacity: 0, y: sansMouvement ? 0 : 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ ...fondu, delay: sansMouvement ? 0 : 0.15 + i * 0.12 }}
                      className="flex gap-3 text-white/85"
                      style={{ fontSize: "clamp(0.92rem, 2.15cqw, 1.6rem)", lineHeight: 1.4 }}
                    >
                      <span
                        aria-hidden
                        className="mt-[0.55em] h-[0.42em] w-[0.42em] shrink-0 rounded-full"
                        style={{ background: "hsl(var(--brand-secondary))" }}
                      />
                      <span>{p}</span>
                    </motion.li>
                  ))}
                </ul>
              )}
            </div>

            {image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={image}
                alt=""
                onError={() => setCassees((prec) => new Set(prec).add(slide.id))}
                className="order-first max-h-40 w-full rounded-xl object-cover shadow-2xl ring-1 ring-white/10 sm:order-none sm:aspect-[4/3] sm:max-h-none"
              />
            )}
          </motion.div>
        </AnimatePresence>

        {/* À l'arrêt, toute la scène lance la lecture. Le bouton visible se
            tient dans la bande du bas : posé au centre, il recouvrait le
            titre de la diapositive qu'il invitait à regarder. */}
        {!enLecture && (
          <button
            type="button"
            onClick={basculer}
            aria-label={
              etat === "fini"
                ? "Revoir le diaporama"
                : etat === "pause"
                  ? "Reprendre la lecture"
                  : "Lire le diaporama"
            }
            className="absolute inset-0 z-10 flex items-end justify-center pb-4"
          >
            <span className="flex max-w-[92%] items-center gap-2.5 rounded-full bg-white py-1.5 pl-1.5 pr-4 text-[#0b1020] shadow-2xl transition-transform group-hover/dia:scale-[1.03]">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0b1020] text-white">
                {etat === "fini" ? <RotateCcw className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
              </span>
              <span className="min-w-0 text-left leading-tight">
                <span className="block text-sm font-semibold">
                  {etat === "fini" ? "Revoir" : etat === "pause" ? "Reprendre" : "Lire avec la voix off"}
                </span>
                {etat === "arret" && (
                  <span className="block truncate text-[11px] text-[#0b1020]/65">
                    {total} diapositive{total > 1 ? "s" : ""} · environ {dureeLisible(dureeEstimee(slides))}
                  </span>
                )}
              </span>
            </span>
          </button>
        )}

        {/* Sous-titres : la phrase en cours, pas le commentaire entier. Hors
            du flux, dans la bande réservée : leur apparition ne déplace rien. */}
        {sousTitres && enLecture && phrases[phrase] && (
          <p
            aria-live="off"
            className="absolute inset-x-0 bottom-3 mx-auto w-fit max-w-[92%] rounded-lg bg-black/70 px-3 py-1.5 text-center text-[13px] leading-snug text-white sm:bottom-4 sm:text-sm"
          >
            {phrases[phrase]}
          </p>
        )}
      </div>

      {/* ── Avancement : un segment par diapositive ── */}
      <div className="flex gap-1 px-3 pt-3" aria-hidden>
        {slides.map((s, i) => (
          <button
            key={s.id}
            type="button"
            tabIndex={-1}
            onClick={() => aller(i)}
            className="h-3 flex-1 py-1"
          >
            <span className="block h-1 overflow-hidden rounded-full bg-white/15">
              <span
                className="block h-full rounded-full bg-white"
                style={{
                  width: `${i < index ? 100 : i === index ? Math.round(progres * 100) : 0}%`,
                }}
              />
            </span>
          </button>
        ))}
      </div>

      {/* ── Commandes ── */}
      <div className="flex items-center gap-1 px-2 py-2 sm:px-3">
        <Commande onClick={basculer} label={enLecture ? "Pause" : etat === "fini" ? "Revoir" : "Lecture"}>
          {etat === "charge" ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : enLecture ? (
            <Pause className="h-5 w-5" />
          ) : etat === "fini" ? (
            <RotateCcw className="h-5 w-5" />
          ) : (
            <Play className="h-5 w-5" />
          )}
        </Commande>
        <Commande onClick={() => aller(index - 1)} label="Diapositive précédente" disabled={index === 0}>
          <ChevronLeft className="h-5 w-5" />
        </Commande>
        <Commande
          onClick={() => aller(index + 1)}
          label="Diapositive suivante"
          disabled={index >= total - 1}
        >
          <ChevronRight className="h-5 w-5" />
        </Commande>

        <p className="min-w-0 flex-1 truncate px-2 text-xs text-white/55" aria-live="polite">
          {etat === "charge"
            ? "Préparation de la voix…"
            : repli
              ? "Voix du navigateur — la voix du cours est momentanément indisponible"
              : slide.title}
        </p>

        <Commande
          onClick={() => setSousTitres((v) => !v)}
          label={sousTitres ? "Masquer les sous-titres" : "Afficher les sous-titres"}
          actif={sousTitres}
        >
          {sousTitres ? <Captions className="h-5 w-5" /> : <CaptionsOff className="h-5 w-5" />}
        </Commande>
        <Commande
          onClick={basculerPleinEcran}
          label={pleinEcran ? "Quitter le plein écran" : "Plein écran"}
        >
          {pleinEcran ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
        </Commande>
      </div>
    </div>
  );
}

function Commande({
  onClick,
  label,
  disabled,
  actif,
  children,
}: {
  onClick: () => void;
  label: string;
  disabled?: boolean;
  actif?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      aria-pressed={actif}
      className={cn(
        "flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-white/85 transition-colors",
        "hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70",
        "disabled:pointer-events-none disabled:opacity-30"
      )}
    >
      {children}
    </button>
  );
}
