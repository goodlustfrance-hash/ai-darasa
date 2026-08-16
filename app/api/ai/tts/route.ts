import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

// ============================================================
// POST /api/ai/tts — { text, lang: "fr" | "en" | "es" | "pt" | "ar" }
// Voix off via Edge-TTS (gratuit) + sous-titres WebVTT estimés
// Retourne l'audio MP3 ; le VTT est passé dans l'en-tête
// `x-subtitles-vtt` (URI-encodé).
// ============================================================

/**
 * Voix retenue quand l'appelant n'en précise aucune.
 *
 * Un cours exporté avant l'ouverture aux autres langues peut n'envoyer que
 * `lang` : sans entrée correspondante, il repartait en français, et une
 * leçon espagnole était lue avec l'accent d'une voix française.
 */
const FALLBACK_VOICES: Record<string, string> = {
  fr: "fr-FR-DeniseNeural",
  en: "en-US-JennyNeural",
  es: "es-ES-ElviraNeural",
  pt: "pt-BR-FranciscaNeural",
  ar: "ar-MA-MounaNeural",
};

/** Convertit un multiplicateur (1.15) en pourcentage SSML ("+15%"). */
function toPercent(value: number): string {
  const pct = Math.round((value - 1) * 100);
  return `${pct >= 0 ? "+" : ""}${pct}%`;
}

// Les cours exportés (HTML autonome, paquet SCORM) tournent depuis un autre
// domaine — celui du LMS — ou depuis file://. Sans ces en-têtes, leur appel
// à cette route est bloqué par le navigateur et la voix off reste muette.
// `Expose-Headers` est indispensable pour que le lecteur exporté puisse lire
// les sous-titres renvoyés dans `x-subtitles-vtt`.
const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Expose-Headers": "x-subtitles-vtt, x-voice-provider",
  "Access-Control-Max-Age": "86400",
};

/**
 * Voix premium quand l'appelant est identifié ET qu'une clé est enregistrée.
 *
 * Rend `null` dans tous les autres cas, y compris en cas d'échec du
 * fournisseur : Edge-TTS prend alors le relais. Une leçon muette parce
 * qu'ElevenLabs a un quota épuisé serait une régression, pas une panne.
 */
async function voixPremium(
  texte: string,
  langue: string,
  voixId?: string
): Promise<{ mp3: Buffer; fournisseur: string } | null> {
  try {
    const { getCurrentUser } = await import("@/lib/auth");
    const me = await getCurrentUser();
    if (!me) return null;

    const { clesPour, executerAvecReplis } = await import("@/lib/ai/router");
    const cles = await clesPour("voix", me.role === "SUPER_ADMIN" ? null : me.orgId);
    if (cles.length === 0) return null;

    const { genererVoix } = await import("@/lib/ai/voix");
    const { resultat } = await executerAvecReplis("voix", cles, (c) =>
      genererVoix(c, { texte, langue, voixId })
    );
    return resultat;
  } catch (e) {
    console.error("[TTS] Voix premium indisponible, repli sur Edge-TTS :", e);
    return null;
  }
}

/** Requête préalable envoyée par le navigateur avant le POST inter-origine. */
export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(req: NextRequest) {
  try {
    const {
      text,
      lang = "fr",
      voice_id,
      rate = 1,
      pitch = 1,
    } = await req.json();
    if (!text || typeof text !== "string") {
      return NextResponse.json({ error: "Texte manquant" }, { status: 400, headers: CORS_HEADERS });
    }

    const voice = voice_id || FALLBACK_VOICES[lang] || FALLBACK_VOICES.fr;
    const cleanText = text.slice(0, 5000); // limite raisonnable par leçon
    const vttEstime = buildEstimatedVtt(cleanText);

    // ── Voix premium, si une clé est enregistrée ──────────────────────────
    //
    // Réservée aux requêtes AUTHENTIFIÉES. Cette route est publique — les
    // cours exportés (paquet SCORM, HTML autonome) l'appellent depuis un
    // autre domaine, parfois depuis file://. Router ces appels anonymes vers
    // ElevenLabs laisserait n'importe qui consommer les crédits d'une
    // organisation. Eux gardent Edge-TTS, gratuit.
    const premium = await voixPremium(cleanText, lang, voice_id);
    if (premium) {
      return new NextResponse(new Uint8Array(premium.mp3), {
        headers: {
          ...CORS_HEADERS,
          "Content-Type": "audio/mpeg",
          "x-subtitles-vtt": encodeURIComponent(vttEstime).slice(0, 30_000),
          "x-voice-provider": premium.fournisseur,
          "Cache-Control": "no-store",
        },
      });
    }

    const { MsEdgeTTS, OUTPUT_FORMAT } = await import("msedge-tts");
    const tts = new MsEdgeTTS();
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);

    const streamResult: unknown = tts.toStream(cleanText, {
      rate: toPercent(rate),
      pitch: toPercent(pitch),
    });
    const resolved = await Promise.resolve(streamResult);
    const audioStream =
      resolved && typeof resolved === "object" && "audioStream" in (resolved as object)
        ? (resolved as { audioStream: NodeJS.ReadableStream }).audioStream
        : (resolved as NodeJS.ReadableStream);

    const vtt = vttEstime;

    // Diffusion au fil de l'eau : le navigateur commence à jouer dès les
    // premiers octets. Auparavant tout l'audio était accumulé en mémoire
    // avant de répondre — pour une leçon de 600 mots cela représente
    // plusieurs minutes de synthèse à attendre avant le premier son.
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        let closed = false;
        audioStream.on("data", (chunk: Buffer) => {
          if (!closed) controller.enqueue(new Uint8Array(chunk));
        });
        audioStream.on("end", () => {
          if (!closed) {
            closed = true;
            controller.close();
          }
        });
        audioStream.on("error", (err: Error) => {
          if (!closed) {
            closed = true;
            controller.error(err);
          }
        });
      },
      cancel() {
        // L'utilisateur a coupé la lecture : on arrête la synthèse
        (audioStream as NodeJS.ReadableStream & { destroy?: () => void }).destroy?.();
      },
    });

    return new NextResponse(body, {
      headers: {
        ...CORS_HEADERS,
        "Content-Type": "audio/mpeg",
        "x-subtitles-vtt": encodeURIComponent(vtt).slice(0, 30_000),
        // Pas de Content-Length : la réponse est chunkée
        "Cache-Control": "no-store",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (e) {
    console.error("tts error:", e);
    return NextResponse.json(
      { error: "Erreur TTS — vérifiez la connexion réseau du serveur" },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}

/**
 * Sous-titres WebVTT estimés : découpe en phrases, timing basé sur
 * un débit moyen de ~15 caractères/seconde (voix Edge-TTS).
 */
function buildEstimatedVtt(text: string): string {
  const sentences = text
    .replace(/\n+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const CHARS_PER_SECOND = 15;
  let cursor = 0;
  const cues: string[] = ["WEBVTT", ""];

  for (const sentence of sentences) {
    const duration = Math.max(1.5, sentence.length / CHARS_PER_SECOND);
    const start = formatTimestamp(cursor);
    const end = formatTimestamp(cursor + duration);
    cues.push(`${start} --> ${end}`, sentence, "");
    cursor += duration;
  }

  return cues.join("\n");
}

function formatTimestamp(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = (seconds % 60).toFixed(3).padStart(6, "0");
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${s}`;
}
