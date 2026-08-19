import "server-only";
import { callGeminiJsonWithKeys } from "./gemini-edge";
import {
  generateText,
  parseJsonResponse,
  ReponseInexploitableError,
  type Provider,
} from "@/lib/ai/providers";
import { clesPour, itineraire, type CleRoutee } from "@/lib/ai/router";

// ============================================================
// Point d'entrée unique de la génération de cours.
//
// Ordre d'essai :
//   1. clés propres à SON organisation
//   2. clés de la plateforme (Super Admin)
//   3. variables d'environnement du serveur
//
// Aucune clé ne peut être imposée par l'appelant. Le navigateur pouvait en
// joindre une à sa requête, et elle primait sur toutes les autres : une
// valeur déposée dans le stockage local du poste suffisait donc à décider
// avec quelle clé la plateforme allait générer. L'organisation vient de la
// session, la clé de la base.
//
// Le classement par provenance compte autant que celui des fournisseurs :
// une organisation ayant sa propre clé doit générer avec ELLE, et non
// consommer celle du Super Admin.
//
// Gemini garde sa logique éprouvée (repli de modèle, budget de tokens
// doublé quand la réponse est tronquée) ; les autres fournisseurs passent
// par le moteur commun.
// ============================================================

const SYSTEM_JSON =
  "Tu es un ingénieur pédagogique expert. Tu réponds UNIQUEMENT avec un objet JSON valide, sans commentaire, sans backticks et sans texte autour.";

/** Erreurs qui justifient d'essayer la clé suivante plutôt qu'échouer. */
const RECUPERABLE =
  /quota|rate.?limit|429|401|403|invalid.*key|api.?key|unauthenticated|permission denied|503|unavailable|overloaded|insufficient|credit|billing/i;

const SOURCE_LABELS: Record<CleRoutee["source"], string> = {
  organization: "votre organisation",
  platform: "la plateforme",
  environment: "le serveur",
};

export interface GenerateJsonParams {
  /** Organisation du formateur — déterminée par la SESSION, jamais par le client */
  orgId: string | null;
  /** Modèle Gemini demandé par le client */
  model?: string;
  prompt: string;
  maxTokens: number;
  /**
   * Fournisseur souhaité — « anthropic », « openai »…
   *
   * Le client nomme une IA, il n'en fournit pas la clé : celle-ci reste lue
   * en base à partir de la session. Un nom inconnu, ou dont l'organisation
   * n'a pas la clé, est simplement ignoré — on retombe sur le classement
   * habituel plutôt que d'échouer.
   *
   * Le choix passe DEVANT, sans écarter les autres : si le fournisseur
   * demandé tombe en panne, la génération aboutit quand même, et
   * `surCle` dit avec quoi.
   */
  provider?: string;
  /** Appelé avec le fournisseur qui a réellement répondu. */
  surCle?: (info: { provider: string; label: string; model: string }) => void;
}

/**
 * Abrège un message technique sans le rendre incompréhensible.
 *
 * La coupure tombait au signe près, en plein milieu d'un mot. On coupe
 * désormais sur une frontière de mot, et plus tard : 80 signes ne suffisent
 * pas à contenir une phrase de fournisseur, or c'est cette phrase que
 * l'Admin PRO doit pouvoir lire pour comprendre ce qui s'est passé.
 */
const LONGUEUR_DETAIL = 300;

function abrege(message: string): string {
  const propre = message.trim();
  if (propre.length <= LONGUEUR_DETAIL) return propre;
  const coupe = propre.slice(0, LONGUEUR_DETAIL);
  const espace = coupe.lastIndexOf(" ");
  return `${(espace > LONGUEUR_DETAIL * 0.6 ? coupe.slice(0, espace) : coupe).trimEnd()}…`;
}

export async function generateCourseJson<T>(params: GenerateJsonParams): Promise<T> {
  const tentatives: string[] = [];
  // Les messages ENTIERS, non coupés.
  //
  // Le conseil final est choisi en cherchant un motif — « budget doublé »,
  // « quota », « 402 » — dans ce que les fournisseurs ont répondu. Il était
  // cherché dans la version tronquée à 80 signes : « …même avec un budg ».
  // La coupure détruisait donc le motif qu'elle devait faire reconnaître, et
  // le conseil, pourtant écrit, ne s'affichait jamais.
  const complets: string[] = [];

  // ── Clés enregistrées, classées par le routeur : clé principale
  // d'abord, puis priorité imposée, puis qualité du catalogue. Une
  // organisation qui a les siennes ne reçoit QUE les siennes — pas de report
  // silencieux sur celles de la plateforme.
  const toutes = await clesPour("texte", params.orgId);

  // Le fournisseur demandé passe en tête ; les autres restent en secours.
  const souhaite = (params.provider ?? "").trim().toLowerCase();
  const cles = souhaite
    ? [
        ...toutes.filter((c) => c.provider.toLowerCase() === souhaite),
        ...toutes.filter((c) => c.provider.toLowerCase() !== souhaite),
      ]
    : toutes;

  const cloisonne = cles.length > 0 && cles.every((c) => c.source === "organization");

  // Une réponse mal formée n'est pas un défaut de clé, mais elle n'est pas
  // pour autant sans recours : un modèle qui ne sait pas tenir le format
  // JSON a un voisin qui le sait. On lui laisse UNE bascule — pas davantage,
  // car si la cause tient au contenu source (une leçon trop longue pour tout
  // le monde), s'acharner brûlerait chaque clé pour le même échec.
  let replisFormat = 0;

  for (const cle of cles) {
    const nom = `${cle.label} / ${SOURCE_LABELS[cle.source]}`;
    try {
      params.surCle?.({ provider: cle.provider, label: cle.label, model: cle.model });
      if (cle.provider === "gemini") {
        return await callGeminiJsonWithKeys<T>(
          [{ source: SOURCE_LABELS[cle.source], key: cle.apiKey }],
          params.prompt,
          params.maxTokens,
          cle.model || params.model
        );
      }
      return await genererAvec<T>(cle, params);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      complets.push(message);
      tentatives.push(`${nom} (${abrege(message)})`);

      if (e instanceof ReponseInexploitableError) {
        // Le modèle a bien répondu : réessayer LE MÊME donnerait le même
        // résultat. Un autre, en revanche, a de bonnes chances d'aboutir —
        // c'est exactement le relais que l'écran de génération annonce.
        if (replisFormat >= 1) throw e;
        replisFormat++;
        continue;
      }

      // Le reste — délai dépassé, réponse vide, erreur de la passerelle — ne
      // vient pas de la clé : changer de fournisseur n'y changerait rien et
      // coûterait une requête payante.
      if (!RECUPERABLE.test(message)) throw e;
    }
  }

  if (!tentatives.length) {
    throw new Error(
      "Aucune clé API configurée. Ajoutez-en une dans Clés API — Gemini, Anthropic, OpenAI, OpenRouter, Groq, Mistral ou DeepSeek."
    );
  }

  // Le détail technique ne dit pas quoi FAIRE : on ajoute la marche à suivre
  // correspondant au motif d'échec dominant.
  const tout = complets.join(" ");
  let conseil = "";
  if (/402|insufficient|credit|billing/i.test(tout)) {
    conseil =
      " → Le compte du fournisseur n'a pas de crédits. Approvisionnez-le (openrouter.ai/credits pour OpenRouter), ou ajoutez une clé Gemini : son offre gratuite suffit à générer un cours.";
  } else if (/quota|rate.?limit|429/i.test(tout)) {
    conseil =
      " → Quota atteint. Attendez quelques minutes, ou ajoutez la clé d'un autre fournisseur dans Clés API.";
  } else if (/401|403|invalid|refus|unauthenticated|permission/i.test(tout)) {
    conseil =
      " → Clé refusée par le fournisseur. Vérifiez qu'elle est active et recopiée en entier dans Clés API.";
  } else if (/limite de longueur|budget doublé/i.test(tout)) {
    // Distinct du cas suivant : ici le modèle tient le format, mais sa
    // réponse est plafonnée trop bas pour une leçon entière. Conseiller un
    // « modèle plus solide » ne dit pas ce qu'il faut regarder — c'est la
    // longueur de réponse autorisée, pas la qualité du modèle.
    conseil =
      " → Ce modèle ne peut pas produire une réponse assez longue pour une leçon complète. Choisissez-en un à réponse longue dans Clés API (google/gemini-2.0-flash ou openai/gpt-4o-mini sur OpenRouter), ou demandez une leçon plus courte. Vérifiez aussi que l'identifiant du modèle est exact : un identifiant inconnu est servi par un modèle de repli très limité.";
  } else if (/pas répondu en JSON|avant la fin de sa réponse/i.test(tout)) {
    // Les modèles des paliers gratuits tiennent mal le format demandé. Le
    // dire évite de chercher la panne du côté de la clé, qui fonctionne.
    conseil =
      " → Le modèle répond, mais pas au format attendu. C'est courant sur les modèles gratuits : indiquez un modèle plus solide dans Clés API (par exemple openai/gpt-4o-mini ou mistralai/mistral-small sur OpenRouter), ou ajoutez une clé Gemini.";
  }

  // Sans cette précision, un Admin PRO attend un secours de la plateforme
  // qui ne viendra pas — et cherche la panne au mauvais endroit.
  const cloisonnement = cloisonne
    ? " Votre organisation génère avec ses propres clés : celles de la plateforme ne prennent pas le relais."
    : "";

  throw new Error(
    `Aucune clé n'a abouti. Tenté : ${tentatives.join(" · ")}${conseil}${cloisonnement}`
  );
}

async function genererAvec<T>(cle: CleRoutee, params: GenerateJsonParams): Promise<T> {
  let brut: string;
  try {
    brut = await generateText(
      {
        provider: cle.provider as Provider,
        apiKey: cle.apiKey,
        model: cle.model,
        source: cle.source,
      },
      {
        system: SYSTEM_JSON,
        prompt: params.prompt,
        maxTokens: params.maxTokens,
      }
    );
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    // Le délai est dépassé : inutile d'essayer un autre fournisseur, il ne
    // resterait pas assez de temps avant que la plateforme n'interrompe la
    // fonction. On nomme le coupable et on propose un modèle plus rapide.
    if (/timeout|timed out|aborted|ETIMEDOUT/i.test(message)) {
      throw new Error(
        `${cle.label} (${cle.model}) n'a pas répondu en moins de 2 minutes. Choisissez un modèle plus rapide dans Clés API — par exemple mistral-small-latest, llama-3.3-70b-versatile ou gemini-flash-latest.`
      );
    }
    throw e;
  }
  if (!brut.trim()) {
    throw new Error(`Réponse vide de ${cle.label}`);
  }
  return parseJsonResponse<T>(brut, cle.model);
}

/** Liste lisible des clés de TEXTE utilisables, pour le panneau Clés API. */
export async function fournisseursDisponibles(orgId: string | null): Promise<string[]> {
  return (await itineraire(orgId)).texte;
}
