import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { decryptSecret } from "@/lib/crypto";
import { lireJsonDeModele } from "@/lib/ai/json-tolerant";

// ============================================================
// Moteur de génération multi-fournisseurs.
// Les clés sont résolues côté serveur : organisation → plateforme
// → variables d'environnement. Elles ne transitent jamais par le
// navigateur (elles sont chiffrées au repos en base).
// ============================================================

export type Provider =
  | "anthropic"
  | "openai"
  | "gemini"
  | "groq"
  | "mistral"
  | "deepseek"
  | "openrouter"
  | "perplexity";

/**
 * Ordre d'essai des fournisseurs. Gemini reste en tête : c'est le seul dont
 * les latences ont été mesurées sur ce projet et dont l'offre gratuite suffit
 * à générer un cours. OpenRouter ferme la marche — passerelle universelle,
 * elle rend accessible n'importe quel modèle avec une seule clé.
 *
 * Perplexity est placée après les modèles généralistes : elle cherche sur le
 * web avant de répondre, ce qui la rend précieuse pour un cours d'actualité
 * mais plus lente et plus bavarde qu'un modèle qui rédige de tête.
 */
export const PROVIDER_ORDER: Provider[] = [
  "gemini",
  "anthropic",
  "openai",
  "openrouter",
  "groq",
  "mistral",
  "deepseek",
  "perplexity",
];

export interface ResolvedKey {
  provider: Provider;
  apiKey: string;
  model?: string;
  source: "organization" | "platform" | "environment";
}

/** Modèles par défaut de chaque fournisseur. */
export const DEFAULT_MODELS: Record<Provider, string> = {
  anthropic: "claude-opus-5",
  openai: "gpt-4o",
  gemini: "gemini-flash-latest",
  groq: "llama-3.3-70b-versatile",
  mistral: "mistral-large-latest",
  deepseek: "deepseek-chat",
  // OpenRouter attend un identifiant préfixé du fournisseur. Ce défaut est
  // volontairement économique ; le champ « modèle » du panneau permet de
  // viser n'importe quel autre modèle du catalogue.
  openrouter: "openai/gpt-4o-mini",
  // « sonar » est le modèle d'entrée : il cherche sur le web puis rédige.
  // « sonar-pro » cite davantage de sources et raisonne plus longtemps.
  perplexity: "sonar",
};

export const PROVIDER_LABELS: Record<Provider, string> = {
  anthropic: "Anthropic Claude",
  openai: "OpenAI",
  gemini: "Google Gemini",
  groq: "Groq (Llama ultra-rapide)",
  mistral: "Mistral AI",
  deepseek: "DeepSeek",
  openrouter: "OpenRouter (passerelle multi-modèles)",
  perplexity: "Perplexity (réponses sourcées sur le web)",
};

// (résolution réelle via la fonction envKey ci-dessous)

function envKey(provider: Provider): string | undefined {
  switch (provider) {
    case "anthropic":
      return process.env.ANTHROPIC_API_KEY;
    case "openai":
      return process.env.OPENAI_API_KEY;
    case "gemini":
      return process.env.GEMINI_API_KEY;
    case "groq":
      return process.env.GROQ_API_KEY;
    case "mistral":
      return process.env.MISTRAL_API_KEY;
    case "deepseek":
      return process.env.DEEPSEEK_API_KEY;
    case "openrouter":
      return process.env.OPENROUTER_API_KEY;
    case "perplexity":
      return process.env.PERPLEXITY_API_KEY;
  }
}

/**
 * Toutes les clés utilisables, dans l'ordre de préférence.
 *
 * CLOISONNEMENT — une organisation qui a enregistré au moins une clé génère
 * exclusivement avec les siennes. Elle ne retombe jamais sur celles de la
 * plateforme : autrement le Super Admin paierait à sa place, ce qui rend
 * toute facturation impossible et masque un quota épuisé au lieu de le
 * signaler. Les clés de la plateforme ne servent donc qu'au Super Admin et
 * aux organisations qui n'en ont aucune.
 *
 * Renvoyer une liste plutôt qu'une seule clé permet de basculer sur le
 * fournisseur suivant quand l'un rend un quota dépassé ou une clé révoquée
 * — à l'intérieur d'une même provenance.
 */
export async function resolveAllKeys(orgId: string | null): Promise<ResolvedKey[]> {
  const db = getDb();
  const organisation: ResolvedKey[] = [];
  const plateforme: ResolvedKey[] = [];
  const environnement: ResolvedKey[] = [];

  if (db) {
    let lignes: (typeof schema.apiKeys.$inferSelect)[] = [];
    try {
      lignes = await db
        .select()
        .from(schema.apiKeys)
        .where(eq(schema.apiKeys.isActive, true));
    } catch {
      // Base indisponible : il reste les variables d'environnement
    }

    for (const provider of PROVIDER_ORDER) {
      for (const ligne of lignes) {
        if (ligne.provider !== provider) continue;
        const propreALOrg = orgId != null && ligne.orgId === orgId;
        if (!propreALOrg && ligne.orgId != null) continue; // clé d'une autre organisation
        try {
          const cle: ResolvedKey = {
            provider,
            apiKey: decryptSecret(ligne.encryptedKey),
            model: ligne.model ?? undefined,
            source: propreALOrg ? "organization" : "platform",
          };
          (propreALOrg ? organisation : plateforme).push(cle);
        } catch {
          // Clé indéchiffrable (ENCRYPTION_KEY changée) : on passe à la suivante
        }
      }
    }
  }

  // L'organisation se suffit à elle-même dès qu'elle a une clé.
  if (organisation.length > 0) return organisation;

  for (const provider of PROVIDER_ORDER) {
    const fromEnv = envKey(provider);
    if (fromEnv) environnement.push({ provider, apiKey: fromEnv, source: "environment" });
  }

  return [...plateforme, ...environnement];
}

// ============================================================
// Génération de texte — interface unique pour les trois fournisseurs
// ============================================================

export interface GenerateOptions {
  system: string;
  prompt: string;
  maxTokens?: number;
  /**
   * Instant (ms depuis 1970) après lequel la réponse ne sert plus à rien.
   *
   * Chaque appel au fournisseur — y compris le second, quand la première
   * réponse est coupée — reçoit le temps qu'il RESTE, pas un délai fixe.
   * Sans cela, deux appels de deux minutes s'enchaînaient derrière une
   * requête que plus personne n'attendait.
   */
  echeance?: number;
  /**
   * OpenRouter seulement : modèles à essayer si le premier échoue.
   * OpenRouter fait lui-même la bascule, dans la même requête.
   */
  secours?: string[];
  /** OpenRouter seulement : demander une réflexion courte aux modèles qui raisonnent. */
  reflexionCourte?: boolean;
}

/** Temps laissé à un appel : ce qu'il reste avant l'échéance, borné. */
function delaiPour(options: GenerateOptions): number {
  if (!options.echeance) return PROVIDER_TIMEOUT_MS;
  return Math.max(4_000, Math.min(PROVIDER_TIMEOUT_MS, options.echeance - Date.now()));
}

/**
 * Délai laissé à un fournisseur pour répondre.
 *
 * Il valait 50 s, par marge sous la limite de 60 s des fonctions Vercel. La
 * plateforme tourne maintenant sur un serveur qui n'impose plus cette durée —
 * Nginx laisse 300 s — et un gros modèle a besoin de plus : mistral-large met
 * 40 s pour une leçon dense. Rester à 50 s condamnait le rattrapage par
 * budget doublé avant même qu'il ait servi.
 */
const PROVIDER_TIMEOUT_MS = 120_000;

export async function generateText(
  key: ResolvedKey,
  options: GenerateOptions
): Promise<string> {
  const model = key.model || DEFAULT_MODELS[key.provider];
  switch (key.provider) {
    case "anthropic":
      return generateWithClaude(key.apiKey, model, options);
    case "openai":
      return generateWithOpenAI(key.apiKey, model, options);
    case "gemini":
      return generateWithGemini(key.apiKey, model, options);
    case "groq":
      return generateWithOpenAICompat(key.apiKey, model, options, "https://api.groq.com/openai/v1");
    case "mistral":
      return generateWithOpenAICompat(key.apiKey, model, options, "https://api.mistral.ai/v1");
    case "deepseek":
      return generateWithOpenAICompat(key.apiKey, model, options, "https://api.deepseek.com/v1");
    case "openrouter":
      return generateWithOpenAICompat(
        key.apiKey,
        model,
        options,
        "https://openrouter.ai/api/v1",
        // OpenRouter attribue les requêtes à une application via ces en-têtes
        { "HTTP-Referer": "https://aidarasa.com", "X-Title": "AI Darasa" }
      );
    case "perplexity":
      return generateWithOpenAICompat(key.apiKey, model, options, "https://api.perplexity.ai");
  }
}

async function generateWithClaude(
  apiKey: string,
  model: string,
  options: GenerateOptions
): Promise<string> {
  const { system, prompt, maxTokens = 32000 } = options;
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  const client = new Anthropic({ apiKey, timeout: delaiPour(options), maxRetries: 0 });

  // Streaming : indispensable au-delà de ~16k tokens de sortie
  // pour ne pas heurter le délai d'expiration HTTP du SDK.
  const stream = client.beta.messages.stream({
    model,
    max_tokens: maxTokens,
    system,
    messages: [{ role: "user", content: prompt }],
    // Bascule automatique si les classificateurs de sûreté déclinent la requête
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
  } as Parameters<typeof client.beta.messages.stream>[0]);

  const message = await stream.finalMessage();

  if (message.stop_reason === "refusal") {
    throw new Error(
      "La requête a été déclinée par les filtres de sûreté du modèle. Reformulez le contenu source."
    );
  }

  return message.content
    .filter((b): b is Extract<typeof b, { type: "text" }> => b.type === "text")
    .map((b) => b.text)
    .join("");
}

async function generateWithOpenAI(
  apiKey: string,
  model: string,
  options: GenerateOptions
): Promise<string> {
  const { system, prompt, maxTokens = 16000 } = options;
  const { default: OpenAI } = await import("openai");
  const client = new OpenAI({ apiKey, timeout: PROVIDER_TIMEOUT_MS, maxRetries: 0 });

  const appeler = (budget: number) =>
    client.chat.completions.create(
      {
        model,
        max_completion_tokens: budget,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: prompt },
        ],
      },
      { timeout: delaiPour(options) }
    );

  // Même rattrapage que sur les passerelles : une réponse coupée au plafond
  // de jetons produit un JSON jamais refermé, donc illisible.
  let completion = await appeler(maxTokens);
  if (completion?.choices?.[0]?.finish_reason === "length") {
    completion = await appeler(maxTokens * 2);
  }
  if (completion?.choices?.[0]?.finish_reason === "length") {
    throw new ReponseInexploitableError(
      `Le modèle « ${model} » a atteint sa limite de longueur, même avec un budget doublé : sa réponse est coupée en cours de route. Demandez une leçon plus courte, ou choisissez un modèle capable de réponses plus longues.`,
      "coupee"
    );
  }

  const contenu = completion?.choices?.[0]?.message?.content;
  if (typeof contenu === "string" && contenu.trim()) return contenu;
  throw new Error(
    `Le modèle « ${model} » n'a rien renvoyé. Vérifiez son identifiant et le quota de la clé.`
  );
}

async function generateWithGemini(
  apiKey: string,
  model: string,
  { system, prompt, maxTokens = 32768 }: GenerateOptions
): Promise<string> {
  const { GoogleGenerativeAI } = await import("@google/generative-ai");
  const genAI = new GoogleGenerativeAI(apiKey);

  const candidates = [model, "gemini-flash-latest", "gemini-2.5-flash", "gemini-2.0-flash"];
  let lastError: unknown = null;

  for (const candidate of candidates) {
    try {
      const gen = genAI.getGenerativeModel({
        model: candidate,
        generationConfig: {
          temperature: 0.5,
          responseMimeType: "application/json",
          maxOutputTokens: maxTokens,
        },
      });
      const result = await gen.generateContent([system, `\n\n${prompt}`]);
      return result.response.text();
    } catch (e) {
      lastError = e;
      const msg = e instanceof Error ? e.message : String(e);
      if (/api key|API_KEY_INVALID|UNAUTHENTICATED|401/i.test(msg)) {
        throw new Error("Clé API Gemini invalide.");
      }
      if (/quota|429|404|not found|deprecated/i.test(msg)) continue;
      throw e;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Gemini indisponible");
}

/**
 * Réponse d'une passerelle qui a échoué sans le dire par un code HTTP.
 *
 * OpenRouter, et plusieurs services compatibles, répondent parfois 200 en
 * glissant l'erreur dans le corps — modèle inconnu, quota du palier gratuit
 * épuisé, fournisseur en amont indisponible. `choices` est alors absent.
 */
interface ReponsePasserelle {
  choices?: {
    message?: {
      content?: string | null;
      /**
       * Modèles à raisonnement visible : la réflexion part ici, et le
       * `content` reste parfois VIDE quand le modèle a tout écrit dans son
       * raisonnement. Sans ce champ, la réponse paraissait absente.
       */
      reasoning?: string | null;
    };
    finish_reason?: string | null;
  }[];
  error?: { message?: string; code?: string | number };
}

/** Le modèle s'est-il arrêté parce qu'il a épuisé son budget de jetons ? */
function tronquee(r: ReponsePasserelle): boolean {
  return r?.choices?.[0]?.finish_reason === "length";
}

/** Le refus porte-t-il sur le mode JSON plutôt que sur la requête elle-même ? */
function refuseLeModeJson(e: unknown): boolean {
  const msg = e instanceof Error ? e.message : String(e);
  return /response_format|json_object|json mode|not supported|unsupported/i.test(msg);
}

/** Génération via API compatible OpenAI (Groq, Mistral, DeepSeek, OpenRouter…). */
async function generateWithOpenAICompat(
  apiKey: string,
  model: string,
  options: GenerateOptions,
  baseURL: string,
  defaultHeaders?: Record<string, string>
): Promise<string> {
  const { system, prompt, maxTokens = 16000 } = options;
  const { default: OpenAI } = await import("openai");
  const client = new OpenAI({
    apiKey,
    baseURL,
    defaultHeaders,
    // Abandonner AVANT que la plateforme ne tue la fonction : sinon Vercel
    // remplace la réponse par sa page HTML d'erreur, et le navigateur
    // butait sur « Unexpected token 'A' » au lieu d'un message utile.
    timeout: PROVIDER_TIMEOUT_MS,
    maxRetries: 0,
  });

  const corps = (modeJson: boolean, budget: number) => ({
    model,
    // `max_tokens` et non `max_completion_tokens` : ce dernier est propre à
    // OpenAI, les passerelles compatibles ne le comprennent pas toutes.
    max_tokens: budget,
    ...(modeJson ? { response_format: { type: "json_object" as const } } : {}),
    // Propres à OpenRouter, et envoyés à lui seul. `models` : la liste dans
    // laquelle il bascule lui-même si le premier modèle est indisponible —
    // un secours qui ne coûte ni requête ni temps de notre côté.
    // `reasoning` : les modèles récents réfléchissent avant d'écrire, et
    // cette réflexion compte dans la durée comme dans le plafond de réponse.
    ...(options.secours?.length ? { models: [model, ...options.secours].slice(0, 3) } : {}),
    ...(options.reflexionCourte ? { reasoning: { effort: "low" } } : {}),
    messages: [
      { role: "system" as const, content: system },
      { role: "user" as const, content: prompt },
    ],
  });

  const appeler = async (modeJson: boolean, budget: number) =>
    (await client.chat.completions.create(
      corps(modeJson, budget) as Parameters<typeof client.chat.completions.create>[0],
      { timeout: delaiPour(options) }
    )) as ReponsePasserelle;

  let modeJson = true;
  let completion: ReponsePasserelle;
  try {
    completion = await appeler(true, maxTokens);
  } catch (e) {
    // Beaucoup de modèles ouverts, sur OpenRouter notamment, ignorent le mode
    // JSON — et certains rejettent la requête ENTIÈRE à cause de ce seul
    // paramètre. On retente sans, quitte à s'appuyer sur l'extraction
    // tolérante de `parseJsonResponse`.
    if (!refuseLeModeJson(e)) throw e;
    modeJson = false;
    completion = await appeler(false, maxTokens);
  }

  // Réponse coupée au plafond de jetons.
  //
  // Le JSON s'arrête alors au milieu d'une chaîne et devient illisible : le
  // formateur ne voyait qu'un « Réponse du modèle illisible (JSON invalide) »
  // qui accusait le modèle à tort. Reproduit avec mistral-large-latest sur
  // une leçon — `finish_reason: "length"`, 2600 jetons pile, objet jamais
  // refermé. Gemini disposait déjà de ce rattrapage, pas les passerelles.
  if (tronquee(completion)) {
    completion = await appeler(modeJson, maxTokens * 2);
  }
  if (tronquee(completion)) {
    throw new ReponseInexploitableError(
      `Le modèle « ${model} » a atteint sa limite de longueur, même avec un budget doublé : sa réponse est coupée en cours de route. Demandez une leçon plus courte, ou choisissez un modèle capable de réponses plus longues.`,
      "coupee"
    );
  }

  const message = completion?.choices?.[0]?.message;
  const contenu = message?.content;
  if (typeof contenu === "string" && contenu.trim()) return contenu;

  // Repli sur le raisonnement : plusieurs modèles des paliers gratuits
  // d'OpenRouter y déposent la totalité de leur réponse et laissent
  // `content` vide. Le JSON s'y trouve, noyé dans la réflexion — la lecture
  // tolérante saura l'en extraire.
  const raisonnement = message?.reasoning;
  if (typeof raisonnement === "string" && raisonnement.trim()) return raisonnement;

  // Sans cette garde, l'absence de `choices` produisait « Cannot read
  // properties of undefined (reading '0') » — un message qui ne disait rien
  // de la cause réelle, laissant croire à un défaut de la plateforme.
  const detail = completion?.error?.message;
  throw new Error(
    detail
      ? `Modèle « ${model} » : ${detail}`
      : `Le modèle « ${model} » n'a rien renvoyé. Vérifiez son identifiant exact dans le catalogue du fournisseur, et qu'il reste du quota sur la clé.`
  );
}

/**
 * Signale une réponse que le modèle a rendue, mais inexploitable.
 *
 * Distincte d'une erreur ordinaire : elle ne vient ni de la clé ni du
 * réseau, mais du modèle lui-même. Le point d'entrée s'en sert pour décider
 * s'il vaut la peine d'essayer un autre fournisseur — un modèle qui ne sait
 * pas rendre du JSON ne le saura pas mieux au deuxième essai, mais son
 * voisin, si.
 */
export class ReponseInexploitableError extends Error {
  constructor(
    message: string,
    public motif: "coupee" | "illisible"
  ) {
    super(message);
    this.name = "ReponseInexploitableError";
  }
}

/** Extrait un objet JSON d'une réponse de modèle, tolérant aux enrobages. */
export function parseJsonResponse<T>(raw: string, modele?: string): T {
  const lu = lireJsonDeModele<T>(raw);
  if (lu.ok) return lu.valeur;

  const nomme = modele ? `Le modèle « ${modele} »` : "Le modèle";

  // Une réponse coupée au plafond de jetons s'arrête au milieu d'une chaîne.
  // Le message générique « JSON invalide » accusait le modèle d'être
  // défaillant alors qu'il avait simplement manqué de place — deux causes qui
  // n'appellent pas le même geste.
  if (lu.motif === "coupee") {
    throw new ReponseInexploitableError(
      `${nomme} s'est arrêté avant la fin de sa réponse : il a épuisé son budget de longueur. Demandez un contenu plus court, ou choisissez un modèle capable de réponses plus longues.`,
      "coupee"
    );
  }

  // Citer ce que le modèle a réellement dit évite le dialogue de sourds : un
  // refus poli, une excuse ou un début de prose se reconnaissent d'un coup
  // d'œil, là où « JSON invalide » ne laissait aucune piste.
  throw new ReponseInexploitableError(
    lu.extrait
      ? `${nomme} n'a pas répondu en JSON. Il a écrit : « ${lu.extrait} »`
      : `${nomme} a renvoyé une réponse vide.`,
    "illisible"
  );
}
