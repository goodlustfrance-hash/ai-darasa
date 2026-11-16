import "server-only";
import { callGeminiJsonWithKeys, DelaiGeminiError } from "./gemini-edge";
import { modelesTextePour, noterSansCredits } from "@/lib/ai/openrouter-catalogue";
import type { Tache } from "@/lib/ai/openrouter-aiguillage";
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
  /**
   * Ce qu'on demande au modèle. Sert à OpenRouter, qui choisit un modèle
   * différent selon qu'il faut un plan vite fait ou une leçon bien écrite.
   */
  tache?: Tache;
  /**
   * Temps total accordé, tous fournisseurs confondus. Passé ce délai, on
   * répond « personne n'a répondu à temps » avec le détail — la requête ne
   * doit jamais rester pendue jusqu'à ce qu'un serveur intermédiaire la
   * coupe et rende une page d'erreur à la place d'un message.
   */
  delaiMs?: number;
  /**
   * Fournisseurs à essayer EN DERNIER — ceux qui viennent de dépasser le
   * délai sur ce même appel. Le navigateur les renvoie quand il réessaie :
   * sans cela, le nouvel essai repartirait du même fournisseur lent, et
   * échouerait de la même façon.
   */
  eviter?: string[];
}

/** Temps accordé par défaut à un appel de génération. */
const DELAI_DEFAUT_MS = 100_000;

/** En dessous, inutile de solliciter un fournisseur de plus : il n'aurait pas le temps de répondre. */
const RESTE_UTILE_MS = 12_000;

/**
 * Aucun fournisseur n'a répondu dans le temps imparti.
 *
 * `lents` nomme ceux qui ont fait attendre : la route les rend au
 * navigateur, qui les fera passer en dernier à l'essai suivant.
 */
export class DelaiDepasseError extends Error {
  constructor(message: string, public lents: string[]) {
    super(message);
    this.name = "DelaiDepasseError";
  }
}

const EST_UN_DELAI = /timeout|timed out|aborted|ETIMEDOUT|n'a pas répondu/i;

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
  const ordonnees = souhaite
    ? [
        ...toutes.filter((c) => c.provider.toLowerCase() === souhaite),
        ...toutes.filter((c) => c.provider.toLowerCase() !== souhaite),
      ]
    : toutes;

  // Ceux qui viennent de faire attendre passent derrière — sans être
  // écartés : s'ils sont les seuls, ils restent la seule chance.
  const aEviter = new Set((params.eviter ?? []).map((p) => p.toLowerCase()));
  const cles = aEviter.size
    ? [
        ...ordonnees.filter((c) => !aEviter.has(c.provider.toLowerCase())),
        ...ordonnees.filter((c) => aEviter.has(c.provider.toLowerCase())),
      ]
    : ordonnees;

  const echeance = Date.now() + (params.delaiMs ?? DELAI_DEFAUT_MS);
  const lents: string[] = [];

  const cloisonne = cles.length > 0 && cles.every((c) => c.source === "organization");

  // Une réponse mal formée n'est pas un défaut de clé, mais elle n'est pas
  // pour autant sans recours : un modèle qui ne sait pas tenir le format
  // JSON a un voisin qui le sait. On lui laisse UNE bascule — pas davantage,
  // car si la cause tient au contenu source (une leçon trop longue pour tout
  // le monde), s'acharner brûlerait chaque clé pour le même échec.
  let replisFormat = 0;

  for (const cle of cles) {
    const nom = `${cle.label} / ${SOURCE_LABELS[cle.source]}`;

    // Le temps manque pour un fournisseur de plus : on s'arrête là, avec ce
    // qu'on sait, plutôt que de lancer un appel voué à être abandonné.
    if (tentatives.length > 0 && echeance - Date.now() < RESTE_UTILE_MS) break;

    try {
      params.surCle?.({ provider: cle.provider, label: cle.label, model: cle.model });
      if (cle.provider === "gemini") {
        return await callGeminiJsonWithKeys<T>(
          [{ source: SOURCE_LABELS[cle.source], key: cle.apiKey }],
          params.prompt,
          params.maxTokens,
          cle.model || params.model,
          { echeance }
        );
      }
      return await genererAvec<T>(cle, params, echeance);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      complets.push(message);
      tentatives.push(`${nom} (${abrege(message)})`);

      // Délai dépassé chez CE fournisseur. On le note, et on passe au
      // suivant s'il reste du temps.
      //
      // Ce cas arrêtait tout : « inutile d'essayer un autre fournisseur, il
      // ne resterait pas assez de temps ». C'était vrai quand un appel
      // pouvait durer deux minutes ; chaque appel a maintenant sa propre
      // échéance, et un fournisseur lent ne condamne plus les autres.
      if (e instanceof DelaiGeminiError || EST_UN_DELAI.test(message)) {
        lents.push(cle.provider);
        continue;
      }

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

  // Au moins un fournisseur a fait attendre jusqu'au bout : c'est un
  // dépassement de délai, pas un défaut de clé. Le navigateur réessaiera en
  // commençant par les autres.
  if (lents.length) {
    throw new DelaiDepasseError(
      `Aucun fournisseur n'a répondu à temps. Tenté : ${tentatives.join(" · ")}`,
      Array.from(new Set(lents))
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

async function genererAvec<T>(
  cle: CleRoutee,
  params: GenerateJsonParams,
  echeance: number
): Promise<T> {
  // ── OpenRouter : le modèle dépend de la tâche ────────────────────────
  //
  // Les autres fournisseurs n'ont qu'un modèle, celui de Clés API.
  // OpenRouter en a des centaines derrière une même clé : on y prend un
  // modèle vif pour le plan et le diaporama, un modèle qui écrit bien pour
  // la leçon — sauf si le formateur en a imposé un, auquel cas c'est le sien.
  let modele = cle.model;
  let secours: string[] = [];
  let aiguille = false;
  let gratuit = false;

  const choisir = async (forcerGratuit = false) => {
    const choix = await modelesTextePour(params.tache ?? "lecon", cle, { forcerGratuit });
    modele = choix.modeles[0];
    secours = choix.modeles.slice(1);
    aiguille = choix.aiguille;
    gratuit = choix.gratuit;
    if (aiguille) params.surCle?.({ provider: cle.provider, label: cle.label, model: modele });
  };
  if (cle.provider === "openrouter") await choisir();

  const appeler = () =>
    generateText(
      {
        provider: cle.provider as Provider,
        apiKey: cle.apiKey,
        model: modele,
        source: cle.source,
      },
      {
        system: SYSTEM_JSON,
        prompt: params.prompt,
        maxTokens: params.maxTokens,
        echeance,
        ...(aiguille ? { secours, reflexionCourte: true } : {}),
      }
    );

  let brut: string;
  try {
    try {
      brut = await appeler();
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      // Clé OpenRouter sans crédits sur un modèle payant : plutôt que de
      // renoncer, on refait le choix parmi les modèles gratuits — et on
      // s'en souvient, pour ne pas reposer la question à chaque leçon.
      const sansCredits = /402|insufficient|credit|payment required|billing/i.test(message);
      if (!(aiguille && !gratuit && sansCredits) || echeance - Date.now() < RESTE_UTILE_MS) throw e;
      noterSansCredits(cle.apiKey);
      await choisir(true);
      brut = await appeler();
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (EST_UN_DELAI.test(message)) {
      throw new Error(
        `${cle.label} (${modele}) n'a pas répondu à temps. Un modèle plus rapide éviterait l'attente — voir Clés API.`
      );
    }
    throw e;
  }
  if (!brut.trim()) {
    throw new Error(`Réponse vide de ${cle.label}`);
  }
  return parseJsonResponse<T>(brut, modele);
}

/** Liste lisible des clés de TEXTE utilisables, pour le panneau Clés API. */
export async function fournisseursDisponibles(orgId: string | null): Promise<string[]> {
  return (await itineraire(orgId)).texte;
}
