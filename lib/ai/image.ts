import "server-only";
import type { CleRoutee } from "@/lib/ai/router";
import { choisirImage, rapportImage } from "@/lib/ai/openrouter-aiguillage";
import { catalogueImage } from "@/lib/ai/openrouter-catalogue";
import { compteDeLaCle, expliquerRefus, lireRefus } from "@/lib/ai/openrouter-compte";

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
  /**
   * Image de départ à MODIFIER (data:URL).
   *
   * Absente, la consigne produit une image neuve. Présente, elle décrit la
   * transformation à appliquer — « ajoute un gilet jaune », « passe le fond
   * en bleu nuit ». Tous les services ne savent pas le faire : voir
   * `SAIT_MODIFIER`.
   */
  imageSource?: string;
}

/**
 * Services capables de RETOUCHER une image existante.
 *
 * Les autres ne savent que produire à partir de texte. Les proposer pour une
 * retouche reviendrait à jeter l'image d'origine et à en fabriquer une autre
 * sans le dire — le formateur croirait avoir modifié la sienne.
 */
export const SAIT_MODIFIER = new Set(["gemini", "openai", "openrouter"]);

/** Découpe une data:URL en type MIME et données base64. */
function decouperDataUrl(url: string): { mime: string; base64: string } | null {
  const m = /^data:([^;,]+);base64,(.+)$/i.exec(url.trim());
  return m ? { mime: m[1], base64: m[2] } : null;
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
    case "openrouter":
      return viaOpenRouter(cle, demande, format);
    default:
      throw new Error(`${cle.label} ne sait pas produire d'image ici.`);
  }
}

async function viaOpenAI(
  cle: CleRoutee,
  demande: ImageDemandee,
  format: string
): Promise<ImageProduite> {
  // Retouche : OpenAI a un point d'entrée distinct, en multipart, qui prend
  // l'image d'origine. `generations` l'ignorerait purement et simplement.
  const source = demande.imageSource ? decouperDataUrl(demande.imageSource) : null;
  if (source) {
    const corps = new FormData();
    corps.append("model", cle.model);
    corps.append("prompt", demande.prompt);
    corps.append("n", "1");
    corps.append("size", TAILLES_OPENAI[format] ?? "1024x1024");
    corps.append(
      "image",
      new Blob([Uint8Array.from(atob(source.base64), (c) => c.charCodeAt(0))], {
        type: source.mime,
      }),
      "source.png"
    );

    const retouche = await fetchAvecDelai("https://api.openai.com/v1/images/edits", {
      method: "POST",
      headers: { Authorization: `Bearer ${cle.apiKey}` },
      body: corps,
    });
    const brut = await retouche.json().catch(() => ({}));
    if (!retouche.ok) {
      throw new Error(brut?.error?.message ?? `OpenAI a répondu ${retouche.status}.`);
    }
    const b64 = brut?.data?.[0]?.b64_json;
    const adresse = brut?.data?.[0]?.url;
    if (b64) {
      return { dataUrl: `data:image/png;base64,${b64}`, fournisseur: cle.label, modele: cle.model };
    }
    if (adresse) {
      return { dataUrl: await enDataUrl(adresse), fournisseur: cle.label, modele: cle.model };
    }
    throw new Error("OpenAI n'a renvoyé aucune image retouchée.");
  }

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
 * Le refus de Gemini, dit de façon à savoir quoi faire.
 *
 * « You exceeded your current quota » laisse croire à un excès passager. Pour
 * une image, c'est le plus souvent autre chose : les modèles d'image de Google
 * ne font pas partie de son offre gratuite (colonne « Free Tier : Not
 * available » de sa grille tarifaire, relevée le 17 novembre 2026). Une clé
 * d'un projet sans facturation y a donc un quota de ZÉRO, et attendre ne
 * change rien. Google le signale dans la suite de son message — la partie
 * que l'écran coupait — par le nom du compteur (« free_tier ») et sa limite.
 */
export function refusGemini(status: number, message: string, modele: string): string {
  if (status !== 429 && !/quota|RESOURCE_EXHAUSTED/i.test(message)) {
    return message || `Gemini a répondu ${status}.`;
  }
  const origine = message ? ` Réponse de Google : « ${message.slice(0, 160)} »` : "";
  if (/free_tier/i.test(message)) {
    // Un seul gabarit par message : c'est la phrase entière qui se traduit.
    return `Gemini (429) : quota nul — la clé enregistrée est sur l'offre gratuite de Google, qui ne comprend pas la production d'images (${modele}). Activez la facturation sur le projet Google de cette clé (aistudio.google.com, rubrique Clés API), ou enregistrez la clé d'un projet facturé.${origine}`;
  }
  return `Gemini (429) : quota dépassé pour ${modele}. Si la clé vient d'un projet Google sans facturation, c'est normal : la production d'images n'est pas comprise dans l'offre gratuite. Sinon, réessayez dans quelques minutes.${origine}`;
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
  const sourceGemini = demande.imageSource ? decouperDataUrl(demande.imageSource) : null;
  // Imagen ne prend que du texte : lui passer une image la ferait disparaître
  // en silence, et le formateur croirait avoir retouché la sienne.
  if (sourceGemini && parPredict) {
    throw new Error(
      "Ce modèle Imagen ne sait pas retoucher une image existante. Choisissez un modèle « gemini-…-image »."
    );
  }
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
              // L'image de départ voyage à côté de la consigne, dans les
              // mêmes `parts` : c'est ainsi que ces modèles retouchent.
              contents: [
                {
                  parts: [
                    ...(sourceGemini
                      ? [{ inlineData: { mimeType: sourceGemini.mime, data: sourceGemini.base64 } }]
                      : []),
                    { text: demande.prompt },
                  ],
                },
              ],
              generationConfig: { responseModalities: ["IMAGE"] },
            }
      ),
    }
  );

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(refusGemini(res.status, String(data?.error?.message ?? ""), cle.model));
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

// ============================================================
// OpenRouter — POST /api/v1/images
//
// Vérifié dans la documentation d'OpenRouter le 16 novembre 2026 : les
// images passent par un point d'entrée À PART, synchrone, et non plus par
// l'appel de texte avec un paramètre « modalities » comme on le lit encore
// un peu partout. La réponse porte l'image en base64 dans `data[0].b64_json`,
// son type dans `media_type`.
//
// Le modèle n'est pas saisi : il est choisi dans le catalogue des
// générateurs d'images du jour (lib/ai/openrouter-aiguillage.ts), avec deux
// secours essayés tour à tour.
// ============================================================

async function viaOpenRouter(
  cle: CleRoutee,
  demande: ImageDemandee,
  format: NonNullable<ImageDemandee["format"]>
): Promise<ImageProduite> {
  const catalogue = await catalogueImage();
  const retouche = Boolean(demande.imageSource);
  const candidats = choisirImage(catalogue, { retouche });
  if (!candidats.length) {
    throw new Error(
      retouche
        ? "OpenRouter ne propose en ce moment aucun modèle capable de retoucher une image."
        : "Le catalogue d'images d'OpenRouter n'a pas pu être lu. Réessayez dans un instant."
    );
  }

  let dernier = "";
  for (const id of candidats) {
    const fiche = catalogue.find((m) => m.id === id);
    const rapport = rapportImage(fiche, format);

    const res = await fetchAvecDelai("https://openrouter.ai/api/v1/images", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cle.apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://aidarasa.com",
        "X-Title": "AI Darasa",
      },
      body: JSON.stringify({
        model: id,
        prompt: demande.prompt,
        ...(rapport ? { aspect_ratio: rapport } : {}),
        ...(retouche
          ? { input_references: [{ type: "image_url", image_url: { url: demande.imageSource } }] }
          : {}),
      }),
    });

    if (!res.ok) {
      const brut = await res.text().catch(() => "");
      const refus = lireRefus(brut);
      const detail = refus.detail || brut.slice(0, 200);
      // La clé ou les crédits : aucun autre modèle n'y changera rien. Le code
      // figure dans le message pour que l'appelant passe au fournisseur suivant.
      if (res.status === 402) {
        // « Crédits insuffisants » alors que le formateur en a acheté : c'est
        // presque toujours une clé d'un autre compte. OpenRouter sait à qui
        // elle appartient — on le lui demande, et on le dit.
        throw new Error(
          expliquerRefus("une image", await compteDeLaCle(cle.apiKey), refus, cle.source)
        );
      }
      if (res.status === 401 || res.status === 403) {
        throw new Error(`OpenRouter (${res.status}) : clé refusée. ${detail}`);
      }
      dernier = `${id} — HTTP ${res.status} ${detail}`;
      continue;
    }

    const corps = (await res.json().catch(() => null)) as {
      data?: { b64_json?: string; media_type?: string }[];
    } | null;
    const image = corps?.data?.[0];
    if (image?.b64_json) {
      return {
        dataUrl: `data:${image.media_type || "image/png"};base64,${image.b64_json}`,
        fournisseur: "OpenRouter",
        modele: id,
      };
    }
    dernier = `${id} — réponse sans image`;
  }

  throw new Error(`OpenRouter n'a produit aucune image (503). Dernier essai : ${dernier}`);
}
