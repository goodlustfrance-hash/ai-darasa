"use client";

import { htmlToPlainText } from "./sanitize";
import type { CourseVoiceSettings, LessonBlock } from "./types";
import { localeDeVoix } from "./voices";

// ============================================================
// Voix off côté navigateur (Web Speech API) — gratuite, sans clé,
// sans stockage. Le créateur active la voix bloc par bloc et règle
// langue/vitesse/hauteur ; l'étudiant ne fait qu'activer ou couper.
// ============================================================

export const DEFAULT_VOICE_SETTINGS: CourseVoiceSettings = {
  enabled: false,
  lang: "fr",
  rate: 1,
  pitch: 1,
  autoplay: false,
  engine: "neural",
  voice_id: "fr-FR-DeniseNeural",
};

export function speechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

/** Extrait le texte lisible d'un bloc (null si le bloc n'a rien à dire). */
export function blockSpeechText(block: LessonBlock): string | null {
  switch (block.type) {
    case "heading":
    case "text": {
      // Le HTML enrichi prime : on en extrait le texte lisible
      if (block.html) {
        const plain = htmlToPlainText(block.html);
        return plain || null;
      }
      return block.content.trim() || null;
    }
    case "image":
      return block.caption?.trim() || null;
    case "quiz":
      return (
        `${block.title}. ` +
        block.questions
          .map(
            (q, i) =>
              `Question ${i + 1}. ${q.question}. ` +
              q.options.map((o, oi) => `${String.fromCharCode(65 + oi)}. ${o}.`).join(" ")
          )
          .join(" ")
      );
    case "video":
    case "pdf":
    case "embed":
    case "slides":
      return block.title?.trim() || null;
    case "quote":
      // L'auteur fait partie de ce qui est lu : une citation anonyme perd
      // ce qui lui donne son poids.
      return [block.content.trim(), block.author?.trim(), block.role?.trim()]
        .filter(Boolean)
        .join(". ") || null;
    case "accordion":
      return (
        block.items
          .map((v) => `${v.title}. ${htmlToPlainText(v.content)}`)
          .join(" ")
          .trim() || null
      );
    case "kpi":
      return (
        block.items
          .map((c) => `${c.value} ${c.suffix ?? ""}. ${c.label}.`.replace(/\s+/g, " "))
          .join(" ")
          .trim() || null
      );
    case "code":
      return null; // on ne lit pas le code à voix haute
    case "diaporama":
      // Le diaporama a son propre lecteur, qui enchaîne les diapositives au
      // rythme de la voix : lui poser en plus le bouton « Écouter » des
      // blocs ferait deux commandes pour la même parole.
      return null;
  }
}

// ============================================================
// Une seule voix à la fois.
//
// Le lecteur de cours et chaque diaporama ont leur propre moteur. Sans
// arbitre, lancer un diaporama pendant qu'un paragraphe est lu superposait
// les deux voix — et rien, dans aucun des deux, ne savait que l'autre
// parlait.
//
// Celui qui prend la parole coupe celui qui l'avait, et le prévient pour
// qu'il remette ses boutons à l'état « arrêté ».
// ============================================================

export interface Orateur {
  stop: () => void;
  /** Appelé quand un AUTRE orateur lui a pris la parole. */
  interrompu?: () => void;
}

let orateurActuel: Orateur | null = null;

export function prendreLaParole(orateur: Orateur): void {
  if (orateurActuel && orateurActuel !== orateur) {
    const precedent = orateurActuel;
    orateurActuel = null;
    precedent.stop();
    precedent.interrompu?.();
  }
  orateurActuel = orateur;
}

export function rendreLaParole(orateur: Orateur): void {
  if (orateurActuel === orateur) orateurActuel = null;
}

/**
 * Meilleure voix installée sur le poste pour cette locale.
 *
 * La locale complète est privilégiée — « es-MX » avant « es » — pour que le
 * repli navigateur garde l'accent choisi par le formateur quand le système
 * le propose, sans renoncer à parler la bonne langue quand il ne l'a pas.
 */
function pickVoice(locale: string): SpeechSynthesisVoice | null {
  const complet = locale.toLowerCase();
  const langue = complet.split("-")[0];
  const voices = window.speechSynthesis.getVoices();
  const correspond = (v: SpeechSynthesisVoice, p: string) =>
    v.lang.toLowerCase().replace("_", "-").startsWith(p);
  return (
    voices.find((v) => correspond(v, complet) && v.localService) ??
    voices.find((v) => correspond(v, complet)) ??
    voices.find((v) => correspond(v, langue) && v.localService) ??
    voices.find((v) => correspond(v, langue)) ??
    null
  );
}

export interface SpeechController {
  speak: (texts: string[], onIndexChange?: (index: number) => void) => void;
  stop: () => void;
  pause: () => void;
  resume: () => void;
}

/** Lit une suite de textes à la file ; rappelle l'index en cours. */
export function createSpeech(settings: CourseVoiceSettings): SpeechController {
  let cancelled = false;

  function stop() {
    cancelled = true;
    if (speechSupported()) window.speechSynthesis.cancel();
  }

  function speak(texts: string[], onIndexChange?: (index: number) => void) {
    if (!speechSupported() || texts.length === 0) return;
    stop();
    cancelled = false;
    window.speechSynthesis.cancel();

    const locale = localeDeVoix(settings.voice_id, settings.lang);
    const voice = pickVoice(locale);
    let i = 0;

    const next = () => {
      if (cancelled || i >= texts.length) {
        onIndexChange?.(-1);
        return;
      }
      const utter = new SpeechSynthesisUtterance(texts[i]);
      utter.lang = locale;
      if (voice) utter.voice = voice;
      utter.rate = settings.rate;
      utter.pitch = settings.pitch;
      onIndexChange?.(i);
      utter.onend = () => {
        i += 1;
        next();
      };
      utter.onerror = () => {
        i += 1;
        next();
      };
      window.speechSynthesis.speak(utter);
    };

    // Certains navigateurs chargent les voix de façon asynchrone
    if (window.speechSynthesis.getVoices().length === 0) {
      window.speechSynthesis.onvoiceschanged = () => {
        window.speechSynthesis.onvoiceschanged = null;
        next();
      };
    } else {
      next();
    }
  }

  return {
    speak,
    stop,
    pause: () => speechSupported() && window.speechSynthesis.pause(),
    resume: () => speechSupported() && window.speechSynthesis.resume(),
  };
}

// ============================================================
// Voix neurales (Edge-TTS via /api/ai/tts) — qualité humaine.
// Les extraits sont mis en cache pour éviter de régénérer.
// ============================================================

const audioCache = new Map<string, string>();

/**
 * Extrait audio d'un texte, sous forme d'adresse lisible par `<audio>`.
 *
 * Exportée pour le diaporama, qui tient son propre élément audio : il a
 * besoin de la position de lecture pour faire avancer sa barre et ses
 * sous-titres, ce que la file d'attente ci-dessous ne laisse pas voir.
 */
export async function fetchNeuralAudio(
  text: string,
  settings: CourseVoiceSettings
): Promise<string> {
  // La longueur entre dans la clé : deux commentaires qui commencent par
  // les mêmes deux cents caractères ne doivent pas partager leur audio.
  const key = `${settings.voice_id}|${settings.rate}|${settings.pitch}|${text.length}|${text.slice(0, 200)}`;
  const cached = audioCache.get(key);
  if (cached) return cached;

  const res = await fetch("/api/ai/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text,
      lang: settings.lang,
      voice_id: settings.voice_id,
      rate: settings.rate,
      pitch: settings.pitch,
    }),
  });
  if (!res.ok) throw new Error("TTS indisponible");
  const url = URL.createObjectURL(await res.blob());
  audioCache.set(key, url);
  return url;
}

/**
 * Découpe un texte long en morceaux d'environ `maxChars`, sur des frontières
 * de phrase. Sans cela, une leçon de 600 mots part en une seule synthèse :
 * l'auditeur attend que la totalité de l'audio soit générée avant d'entendre
 * le premier mot. Un premier morceau court démarre en une poignée de
 * secondes, les suivants sont préchargés pendant la lecture.
 */
function chunkText(text: string, maxChars = 400): string[] {
  const sentences = text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = "";

  for (const sentence of sentences) {
    if (current && current.length + sentence.length + 1 > maxChars) {
      chunks.push(current);
      current = sentence;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }
  if (current) chunks.push(current);

  return chunks.length ? chunks : [text];
}

/** Lecteur neural : enchaîne les extraits audio, avec repli navigateur. */
export function createNeuralSpeech(settings: CourseVoiceSettings): SpeechController {
  let cancelled = false;
  let audio: HTMLAudioElement | null = null;
  const browserFallback = createSpeech(settings);

  function stop() {
    cancelled = true;
    if (audio) {
      audio.pause();
      audio = null;
    }
    browserFallback.stop();
  }

  function speak(texts: string[], onIndexChange?: (index: number) => void) {
    stop();
    cancelled = false;

    // Chaque bloc est éclaté en morceaux courts, tout en gardant le lien
    // vers son index d'origine pour que la surbrillance reste juste.
    const parts: { text: string; blockIndex: number }[] = [];
    texts.forEach((t, blockIndex) => {
      for (const piece of chunkText(t)) parts.push({ text: piece, blockIndex });
    });

    let i = 0;
    let lastBlock = -1;
    // Préchargement du morceau suivant pendant que le courant est joué :
    // supprime le silence entre deux extraits.
    let prefetch: Promise<string> | null = null;

    const next = async () => {
      if (cancelled || i >= parts.length) {
        onIndexChange?.(-1);
        return;
      }

      const part = parts[i];
      if (part.blockIndex !== lastBlock) {
        lastBlock = part.blockIndex;
        onIndexChange?.(part.blockIndex);
      }

      try {
        // Un préchargement en échec renvoie "" : on retente franchement,
        // pour ne pas sauter silencieusement un morceau de la leçon.
        const preloaded = prefetch ? await prefetch : "";
        prefetch = null;
        const url = preloaded || (await fetchNeuralAudio(part.text, settings));
        if (cancelled) return;

        audio = new Audio(url);

        // Dès que la lecture démarre, on demande déjà le morceau suivant
        const upcoming = parts[i + 1];
        if (upcoming) {
          prefetch = fetchNeuralAudio(upcoming.text, settings).catch(() => "");
        }

        const advance = () => {
          i += 1;
          next();
        };
        audio.onended = advance;
        audio.onerror = advance;
        await audio.play();
      } catch {
        // Serveur TTS injoignable → bascule sur la synthèse du navigateur
        if (!cancelled) {
          const remaining = texts.slice(part.blockIndex);
          browserFallback.speak(remaining, (j) =>
            onIndexChange?.(j >= 0 ? part.blockIndex + j : -1)
          );
        }
      }
    };
    next();
  }

  return {
    speak,
    stop,
    pause: () => audio?.pause(),
    resume: () => audio?.play(),
  };
}

/** Choisit le moteur selon les réglages du créateur. */
export function createSpeechEngine(settings: CourseVoiceSettings): SpeechController {
  return (settings.engine ?? "neural") === "neural"
    ? createNeuralSpeech(settings)
    : createSpeech(settings);
}
