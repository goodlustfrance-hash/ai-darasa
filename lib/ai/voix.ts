import "server-only";
import type { CleRoutee } from "@/lib/ai/router";

// ============================================================
// Voix off.
//
// Edge-TTS reste le socle : gratuit, sans clé, il couvre tout le monde. Une
// clé ElevenLabs ou OpenAI enregistrée le remplace — c'était précisément le
// but de les saisir, et jusqu'ici rien ne les utilisait.
//
// Toutes les voix rendent le même MP3 : le lecteur, l'export HTML et le
// paquet SCORM n'ont pas à savoir laquelle a parlé.
// ============================================================

export interface VoixDemandee {
  texte: string;
  /** Voix du fournisseur ; à défaut, la voix par défaut de la langue */
  voixId?: string;
  langue: string;
}

export interface VoixProduite {
  mp3: Buffer;
  fournisseur: string;
}

const DELAI_MS = 50_000;

/** Voix par défaut d'ElevenLabs — Rachel, multilingue et neutre. */
const VOIX_ELEVENLABS_DEFAUT = "21m00Tcm4TlvDq8ikWAM";

/** Voix OpenAI par défaut, la plus posée du catalogue. */
const VOIX_OPENAI_DEFAUT = "alloy";

export async function genererVoix(
  cle: CleRoutee,
  demande: VoixDemandee
): Promise<VoixProduite> {
  switch (cle.provider) {
    case "elevenlabs":
      return viaElevenLabs(cle, demande);
    case "openai":
      return viaOpenAI(cle, demande);
    default:
      throw new Error(`${cle.label} ne sait pas produire de voix ici.`);
  }
}

async function viaElevenLabs(cle: CleRoutee, demande: VoixDemandee): Promise<VoixProduite> {
  const voix = demande.voixId?.trim() || VOIX_ELEVENLABS_DEFAUT;
  const controle = new AbortController();
  const minuteur = setTimeout(() => controle.abort(), DELAI_MS);

  try {
    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voix)}`,
      {
        method: "POST",
        headers: {
          "xi-api-key": cle.apiKey,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text: demande.texte,
          model_id: cle.model || "eleven_multilingual_v2",
          voice_settings: { stability: 0.5, similarity_boost: 0.75 },
        }),
        signal: controle.signal,
      }
    );

    if (!res.ok) {
      // ElevenLabs répond en JSON quand il refuse, en MP3 quand il accepte.
      const detail = await res.text().catch(() => "");
      throw new Error(
        res.status === 401
          ? "Clé ElevenLabs refusée."
          : `ElevenLabs a répondu ${res.status}. ${detail.slice(0, 160)}`
      );
    }

    return { mp3: Buffer.from(await res.arrayBuffer()), fournisseur: cle.label };
  } finally {
    clearTimeout(minuteur);
  }
}

async function viaOpenAI(cle: CleRoutee, demande: VoixDemandee): Promise<VoixProduite> {
  const controle = new AbortController();
  const minuteur = setTimeout(() => controle.abort(), DELAI_MS);

  try {
    const res = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cle.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: cle.model || "gpt-4o-mini-tts",
        voice: demande.voixId?.trim() || VOIX_OPENAI_DEFAUT,
        input: demande.texte,
        response_format: "mp3",
      }),
      signal: controle.signal,
    });

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data?.error?.message ?? `OpenAI a répondu ${res.status}.`);
    }

    return { mp3: Buffer.from(await res.arrayBuffer()), fournisseur: cle.label };
  } finally {
    clearTimeout(minuteur);
  }
}
