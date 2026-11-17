import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { decryptSecret } from "@/lib/crypto";
import {
  MODALITES,
  estOperationnel,
  fournisseur,
  fournisseursPour,
  modeleDefaut,
  type Modalite,
} from "@/lib/ai/catalogue";

// ============================================================
// Routeur « best-of-breed ».
//
// Le problème : un administrateur enregistre plusieurs clés — Claude pour la
// rédaction, Flux pour les visuels, ElevenLabs pour la voix. Rien ne servait
// à rien : la génération prenait la première clé de texte trouvée et ignorait
// les autres, faute de savoir ce que chacune sait faire.
//
// Le routeur répond à une seule question : « pour CETTE modalité, quelles
// clés essayer, et dans quel ordre ? » Il ne génère rien lui-même — chaque
// modalité a son exécuteur. Cette séparation permet d'ajouter un fournisseur
// sans toucher au classement, et de changer le classement sans toucher aux
// appels réseau.
//
// L'ordre, du plus fort au plus faible :
//   1. la provenance — une organisation qui a ses propres clés ne consomme
//      jamais celles de la plateforme (sinon le Super Admin paie à sa place)
//   2. la clé marquée « principale » par l'administrateur, si elle sert
//      cette modalité — son choix explicite passe avant notre avis
//   3. la priorité qu'il a éventuellement imposée
//   4. le classement de qualité du catalogue
// ============================================================

export interface CleRoutee {
  provider: string;
  apiKey: string;
  /** Modèle retenu : celui saisi, sinon le défaut de la modalité */
  model: string;
  source: "organization" | "platform" | "environment";
  estPrincipale: boolean;
  /** Rang choisi pour CETTE modalité ; 0 = pas d avis */
  rangModalite: number;
  /** Rang imposé par l'administrateur ; 0 = laisser le catalogue décider */
  priorite: number;
  /** Le libellé lisible, pour les messages d'erreur */
  label: string;
}

function cleEnvironnement(id: string): string | undefined {
  // Lu à chaque appel : sur Vercel, les variables changent d'un déploiement
  // à l'autre sans que le module soit rechargé.
  switch (id) {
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
    case "elevenlabs":
      return process.env.ELEVENLABS_API_KEY;
    case "replicate":
      return process.env.REPLICATE_API_TOKEN;
    case "stability":
      return process.env.STABILITY_API_KEY;
    default:
      // Les fournisseurs sans variable dédiée se configurent en base.
      return undefined;
  }
}

/**
 * Toutes les clés utilisables pour une modalité, dans l'ordre d'essai.
 *
 * `exigerOperationnel` écarte les fournisseurs déclarés mais dont la
 * génération n'est pas encore branchée : ils restent testables dans le
 * panneau, sans être proposés à un appel qui échouerait à coup sûr.
 */
export async function clesPour(
  modalite: Modalite,
  orgId: string | null,
  options: { exigerOperationnel?: boolean } = {}
): Promise<CleRoutee[]> {
  const exigerOperationnel = options.exigerOperationnel !== false;
  const db = getDb();

  const organisation: CleRoutee[] = [];
  const plateforme: CleRoutee[] = [];

  if (db) {
    let lignes: (typeof schema.apiKeys.$inferSelect)[] = [];
    try {
      lignes = await db.select().from(schema.apiKeys).where(eq(schema.apiKeys.isActive, true));
    } catch {
      // Base indisponible : il reste les variables d'environnement
    }

    for (const ligne of lignes) {
      const f = fournisseur(ligne.provider);
      if (!f?.aptitudes[modalite]) continue;
      if (exigerOperationnel && !estOperationnel(ligne.provider, modalite)) continue;

      const propreALOrg = orgId != null && ligne.orgId === orgId;
      // Clé d'une AUTRE organisation : jamais.
      if (!propreALOrg && ligne.orgId != null) continue;

      let enClair: string;
      try {
        enClair = decryptSecret(ligne.encryptedKey);
      } catch {
        // ENCRYPTION_KEY changée depuis l'enregistrement : clé illisible.
        continue;
      }

      const cle: CleRoutee = {
        provider: ligne.provider,
        apiKey: enClair,
        // Le modèle saisi ne vaut que pour la modalité à laquelle il se
        // rapporte : « flux-1.1-pro » n'a rien à faire dans un appel texte.
        model: modeleUtile(ligne.model, ligne.provider, modalite),
        source: propreALOrg ? "organization" : "platform",
        estPrincipale: ligne.isPrimary,
        priorite: ligne.priority,
        rangModalite: Number(ligne.modalityRanks?.[modalite] ?? 0) || 0,
        label: f.label,
      };
      (propreALOrg ? organisation : plateforme).push(cle);
    }
  }

  // L'organisation se suffit à elle-même dès qu'elle a une clé pour cette
  // modalité. Sinon seulement, la plateforme prend le relais.
  const retenues = organisation.length > 0 ? organisation : plateforme;
  const triees = trier(retenues, modalite);

  if (triees.length > 0) return triees;

  // Dernier recours : les variables d'environnement du serveur.
  const environnement: CleRoutee[] = [];
  const candidats = fournisseursPour(modalite).filter(
    (f) => !exigerOperationnel || estOperationnel(f.id, modalite)
  );
  for (const f of candidats) {
    const brute = cleEnvironnement(f.id);
    if (!brute) continue;
    environnement.push({
      provider: f.id,
      apiKey: brute,
      model: modeleDefaut(f.id, modalite),
      source: "environment",
      estPrincipale: false,
      priorite: 0,
      rangModalite: 0,
      label: f.label,
    });
  }
  return environnement;
}

/** Le modèle enregistré s'applique-t-il à cette modalité ? */
function modeleUtile(
  enregistre: string | null,
  provider: string,
  modalite: Modalite
): string {
  const defaut = modeleDefaut(provider, modalite);
  if (!enregistre?.trim()) return defaut;
  // OpenRouter sert maintenant le texte et les images, mais son champ
  // « modèle » a toujours désigné un modèle de TEXTE. Il garde ce sens : le
  // choix du formateur continue de s'appliquer à la rédaction, et les
  // images sont aiguillées par la plateforme.
  if (provider === "openrouter") return modalite === "texte" ? enregistre.trim() : defaut;
  // Un fournisseur mono-modalité n'a qu'un champ « modèle » : il vaut pour
  // elle, sans ambiguïté.
  const f = fournisseur(provider);
  const nbModalites = f ? Object.keys(f.aptitudes).length : 0;
  return nbModalites <= 1 ? enregistre.trim() : defaut;
}

function trier(cles: CleRoutee[], modalite: Modalite): CleRoutee[] {
  return [...cles].sort((a, b) => {
    // 1. Le rang choisi POUR CETTE MODALITÉ — le plus précis l'emporte.
    //
    // Il passe devant la clé principale, qui vaut pour tout le portefeuille :
    // un fournisseur excellent en rédaction peut être médiocre en
    // illustration, et l'inverse. Dire « celui-ci d'abord, pour les images »
    // doit primer sur « celui-là d'abord, en général ».
    if (a.rangModalite !== b.rangModalite) {
      if (a.rangModalite === 0) return 1;
      if (b.rangModalite === 0) return -1;
      return a.rangModalite - b.rangModalite;
    }

    // 2. Le choix explicite de l'administrateur.
    if (a.estPrincipale !== b.estPrincipale) return a.estPrincipale ? -1 : 1;

    // 3. La priorité qu'il a imposée (0 = pas d'avis, donc en dernier).
    if (a.priorite !== b.priorite) {
      if (a.priorite === 0) return 1;
      if (b.priorite === 0) return -1;
      return a.priorite - b.priorite;
    }

    // 4. Le classement de qualité du catalogue.
    const ra = fournisseur(a.provider)?.aptitudes[modalite]?.rang ?? 99;
    const rb = fournisseur(b.provider)?.aptitudes[modalite]?.rang ?? 99;
    return ra - rb;
  });
}

// ============================================================
// Repli
// ============================================================

/**
 * Échecs qui justifient d'essayer la clé suivante plutôt que d'abandonner.
 *
 * La distinction est ce qui sépare un repli utile d'un gâchis : un quota
 * épuisé se contourne en changeant de fournisseur, une réponse illisible
 * non — la relancer ailleurs coûterait une requête payante pour rien.
 */
export const ECHEC_RECUPERABLE =
  /quota|rate.?limit|429|401|402|403|invalid.*key|api.?key|unauthenticated|permission denied|502|503|unavailable|overloaded|insufficient|credit|billing|not found|404/i;

export class AucuneCleError extends Error {
  constructor(public modalite: Modalite, message: string) {
    super(message);
    this.name = "AucuneCleError";
  }
}

const CONSEIL_PAR_MODALITE: Record<Modalite, string> = {
  texte:
    "Ajoutez une clé dans Clés API — Gemini suffit, son offre gratuite couvre la génération d'un cours.",
  image:
    "Ajoutez une clé Replicate, OpenAI, Gemini ou Stability AI dans Clés API pour illustrer vos leçons.",
  video:
    "La génération vidéo demande une clé Runway, HeyGen, Replicate ou kie.ai dans Clés API.",
  voix: "Sans clé ElevenLabs ou OpenAI, la voix off utilise Edge-TTS, gratuit.",
};

/**
 * Essaie chaque clé jusqu'à ce que l'une aboutisse.
 *
 * Chaque échec est retenu : le message final nomme ce qui a été tenté et
 * pourquoi cela a échoué, au lieu d'un « erreur serveur » qui laisse
 * l'administrateur sans piste.
 */
export async function executerAvecReplis<T>(
  modalite: Modalite,
  cles: CleRoutee[],
  action: (cle: CleRoutee) => Promise<T>
): Promise<{ resultat: T; cle: CleRoutee; tentatives: string[] }> {
  const tentatives: string[] = [];

  if (cles.length === 0) {
    throw new AucuneCleError(
      modalite,
      `Aucune clé disponible pour « ${modalite} ». ${CONSEIL_PAR_MODALITE[modalite]}`
    );
  }

  for (const cle of cles) {
    try {
      const resultat = await action(cle);
      return { resultat, cle, tentatives };
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      // Assez long pour garder le remède : coupé à cent caractères, un refus
      // s'arrêtait au milieu de sa phrase, avant de dire quoi faire.
      tentatives.push(`${cle.label} — ${cle.model} (${message.slice(0, 420)})`);
      // Une erreur qui ne vient pas de la clé se reproduirait à l'identique
      // sur la suivante : on remonte tout de suite.
      if (!ECHEC_RECUPERABLE.test(message)) throw e;
    }
  }

  throw new Error(
    `Aucune clé n'a abouti pour « ${modalite} ». Tenté : ${tentatives.join(" · ")}`
  );
}

/** Ce que le routeur choisirait, en clair — pour l'écran Clés API. */
export async function itineraire(
  orgId: string | null
): Promise<Record<Modalite, string[]>> {
  const resultat = {} as Record<Modalite, string[]>;
  for (const m of MODALITES) {
    const cles = await clesPour(m, orgId);
    resultat[m] = cles.map(
      (c) =>
        `${c.label} — ${c.model}${c.estPrincipale ? " (principale)" : ""} (${
          c.source === "organization"
            ? "votre organisation"
            : c.source === "platform"
              ? "la plateforme"
              : "le serveur"
        })`
    );
  }
  return resultat;
}
