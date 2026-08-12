import "server-only";
import type { CleRoutee } from "@/lib/ai/router";

// ============================================================
// Génération d'illustrations.
//
// Chaque fournisseur a son protocole ; le reste de l'application n'en sait
// rien et reçoit toujours la même chose : une image encodée en data:URL,
// directement insérable dans une leçon sans passer par un stockage.
//
// Les images sont volumineuses : la couverture d'un cours dépassait déjà la
// limite de `text` en base, d'où la colonne `longtext` côté cours. On reste
// donc sur des formats compacts et une seule image par appel.
// ============================================================

export interface ImageDemandee {
  prompt: string;
  /** Format demandé — respecté au mieux, chaque service a ses tailles */
  format?: "carre" | "paysage" | "portrait";
}

export interface ImageProduite {
  dataUrl: string;
  fournisseur: string;
  modele: string;
}

const DELAI_MS = 50_000;

/** Abandonne avant que la plateforme ne tue la fonction (60 s sur Vercel). */
async function fetchAvecDelai(url: string, init: RequestInit): Promise<Response> {
  const controle = new AbortController();
  const minuteur = setTimeout(() => controle.abort(), DELAI_MS);
  try {
    return await fetch(url, { ...init, signal: controle.signal });
  } finally {
    clearTimeout(minuteur);
  }
}

const TAILLES_OPENAI: Record<string, string> = {
  carre: "1024x1024",
  paysage: "1536x1024",
  portrait: "1024x1536",
};

const RATIOS: Record<string, string> = {
  carre: "1:1",
  paysage: "16:9",
  portrait: "9:16",
};

/** Génère une illustration avec la clé fournie par le routeur. */
export async function genererImage(
  cle: CleRoutee,
  demande: ImageDemandee
): Promise<ImageProduite> {
  const format = demande.format ?? "paysage";
  switch (cle.provider) {
    case "openai":
      return viaOpenAI(cle, demande, format);
    case "gemini":
      return viaGemini(cle, demande);
    case "stability":
      return viaStability(cle, demande, format);
    case "replicate":
      return viaReplicate(cle, demande, format);
    default:
      throw new Error(`${cle.label} ne sait pas produire d'image ici.`);
  }
}

async function viaOpenAI(
  cle: CleRoutee,
  demande: ImageDemandee,
  format: string
): Promise<ImageProduite> {
  const res = await fetchAvecDelai("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cle.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: cle.model,
      prompt: demande.prompt,
      n: 1,
      size: TAILLES_OPENAI[format] ?? "1024x1024",
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message ?? `OpenAI a répondu ${res.status}.`);
  }
  const b64 = data?.data?.[0]?.b64_json;
  const url = data?.data?.[0]?.url;
  if (b64) {
    return { dataUrl: `data:image/png;base64,${b64}`, fournisseur: cle.label, modele: cle.model };
  }
  if (url) {
    return { dataUrl: await enDataUrl(url), fournisseur: cle.label, modele: cle.model };
  }
  throw new Error("OpenAI n'a renvoyé aucune image.");
}

/**
 * Google expose DEUX protocoles d'image, et le choix dépend du modèle :
 *   - « imagen-4.* » répond à `:predict`, image en `bytesBase64Encoded`
 *   - « gemini-*-image » répond à `:generateContent`, image en `inlineData`
 *
 * Appeler le mauvais rend « model not found », un message qui accuse le nom
 * du modèle alors que c'est le point d'entrée qui ne convient pas.
 */
async function viaGemini(cle: CleRoutee, demande: ImageDemandee): Promise<ImageProduite> {
  const parPredict = /^imagen/i.test(cle.model);
  const base = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    cle.model
  )}`;

  const res = await fetchAvecDelai(
    `${base}:${parPredict ? "predict" : "generateContent"}?key=${encodeURIComponent(cle.apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        parPredict
          ? { instances: [{ prompt: demande.prompt }], parameters: { sampleCount: 1 } }
          : {
              contents: [{ parts: [{ text: demande.prompt }] }],
              generationConfig: { responseModalities: ["IMAGE"] },
            }
      ),
    }
  );

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message ?? `Gemini a répondu ${res.status}.`);
  }

  if (parPredict) {
    const b64 = data?.predictions?.[0]?.bytesBase64Encoded;
    if (!b64) throw new Error("Imagen n'a renvoyé aucune image.");
    return { dataUrl: `data:image/png;base64,${b64}`, fournisseur: cle.label, modele: cle.model };
  }

  const parts: { inlineData?: { mimeType?: string; data?: string } }[] =
    data?.candidates?.[0]?.content?.parts ?? [];
  const image = parts.find((p) => p.inlineData?.data)?.inlineData;
  if (!image?.data) throw new Error("Gemini n'a renvoyé aucune image.");
  return {
    dataUrl: `data:${image.mimeType ?? "image/png"};base64,${image.data}`,
    fournisseur: cle.label,
    modele: cle.model,
  };
}

async function viaStability(
  cle: CleRoutee,
  demande: ImageDemandee,
  format: string
): Promise<ImageProduite> {
  // Stability attend un multipart, pas du JSON — y compris pour du texte seul.
  const corps = new FormData();
  corps.append("prompt", demande.prompt);
  corps.append("output_format", "png");
  corps.append("aspect_ratio", RATIOS[format] ?? "1:1");
  if (cle.model && cle.model !== "core") corps.append("model", cle.model);

  const res = await fetchAvecDelai(
    `https://api.stability.ai/v2beta/stable-image/generate/${
      cle.model === "core" ? "core" : "sd3"
    }`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${cle.apiKey}`, Accept: "application/json" },
      body: corps,
    }
  );

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.errors?.[0] ?? data?.message ?? `Stability a répondu ${res.status}.`);
  }
  if (!data?.image) throw new Error("Stability n'a renvoyé aucune image.");
  return {
    dataUrl: `data:image/png;base64,${data.image}`,
    fournisseur: cle.label,
    modele: cle.model,
  };
}

/**
 * Replicate travaille en tâche de fond : on crée une prédiction, puis on
 * l'interroge jusqu'à ce qu'elle aboutisse. L'en-tête `Prefer: wait` demande
 * au service d'attendre lui-même, ce qui évite la plupart des allers-retours
 * — mais pas tous, d'où la boucle qui suit.
 */
async function viaReplicate(
  cle: CleRoutee,
  demande: ImageDemandee,
  format: string
): Promise<ImageProduite> {
  const res = await fetchAvecDelai(
    `https://api.replicate.com/v1/models/${cle.model}/predictions`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cle.apiKey}`,
        "Content-Type": "application/json",
        Prefer: "wait=55",
      },
      body: JSON.stringify({
        input: { prompt: demande.prompt, aspect_ratio: RATIOS[format] ?? "1:1" },
      }),
    }
  );

  let data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.detail ?? `Replicate a répondu ${res.status}.`);
  }

  // Le temps restant est court : quelques sondages espacés valent mieux
  // qu'une attente qui dépasserait la limite de la fonction.
  const echeance = Date.now() + 40_000;
  while (
    (data.status === "starting" || data.status === "processing") &&
    Date.now() < echeance
  ) {
    await new Promise((r) => setTimeout(r, 2000));
    const suivi = await fetchAvecDelai(data.urls?.get ?? "", {
      headers: { Authorization: `Bearer ${cle.apiKey}` },
    });
    data = await suivi.json().catch(() => data);
  }

  if (data.status === "failed" || data.error) {
    throw new Error(String(data.error ?? "Replicate a échoué."));
  }
  const sortie = Array.isArray(data.output) ? data.output[0] : data.output;
  if (typeof sortie !== "string") {
    throw new Error("Replicate n'a pas rendu d'image dans le temps imparti.");
  }
  return { dataUrl: await enDataUrl(sortie), fournisseur: cle.label, modele: cle.model };
}

/** Rapatrie une image distante et l'encode — le lien expire, pas la leçon. */
async function enDataUrl(url: string): Promise<string> {
  const res = await fetchAvecDelai(url, {});
  if (!res.ok) throw new Error(`Image inaccessible (${res.status}).`);
  const type = res.headers.get("content-type") ?? "image/png";
  const buffer = Buffer.from(await res.arrayBuffer());
  return `data:${type};base64,${buffer.toString("base64")}`;
}
