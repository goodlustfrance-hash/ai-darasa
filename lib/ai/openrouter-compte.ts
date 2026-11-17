// ============================================================
// À quel compte OpenRouter appartient une clé ?
//
// Le cas qui a motivé ce fichier : un formateur achète des crédits, lance une
// image, et lit « crédits insuffisants ». Il a raison, et OpenRouter aussi —
// la clé enregistrée ici a été créée sur un AUTRE compte (ou hors de
// l'organisation créditée) que celui où les crédits ont été achetés. Rien à
// l'écran ne permettait de le voir : une clé ne dit pas d'où elle vient.
//
// OpenRouter, lui, le sait. `GET /api/v1/key` décrit la clé présentée : son
// libellé masqué, si elle appartient à un compte personnel ou à une
// organisation, si ce compte a déjà acheté des crédits, ce qu'elle a dépensé
// et son plafond. Format relevé dans la spécification publique d'OpenRouter
// (openrouter.ai/openapi.json) le 17 novembre 2026.
//
// Le SOLDE, lui, n'est pas lisible avec une clé ordinaire : `GET /credits`
// exige désormais une clé de gestion. On ne l'annonce donc jamais.
//
// Rien ici ne lève d'erreur : ce diagnostic accompagne un refus, il ne doit
// pas le remplacer par une autre panne.
// ============================================================

const BASE = "https://openrouter.ai/api/v1";

type Appel = (
  url: string,
  init?: { method?: string; headers?: Record<string, string>; signal?: AbortSignal }
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

export interface CompteOpenRouter {
  /** La clé telle qu'OpenRouter la désigne : « sk-or-v1-au7...890 ». */
  etiquette: string;
  /** Compte personnel, ou organisation OpenRouter. */
  proprietaire: "personnel" | "organisation";
  /** Ce compte n'a jamais acheté de crédits. */
  jamaisCredite: boolean;
  /** Dépensé avec cette clé depuis sa création, en dollars. */
  consomme: number;
  /** Plafond de dépense fixé sur la clé ; `null` = aucun. */
  plafond: number | null;
  /** Ce qu'il reste sous ce plafond ; `null` = pas de plafond. */
  plafondRestant: number | null;
}

/** D'où vient la clé, côté AI Darasa — pour dire laquelle remplacer. */
export type OrigineCle = "organization" | "platform" | "environment";

function nombre(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/** La fiche de la clé, ou `null` si OpenRouter ne la donne pas. */
export async function compteDeLaCle(
  cle: string,
  appel: Appel = fetch as unknown as Appel
): Promise<CompteOpenRouter | null> {
  try {
    const res = await appel(`${BASE}/key`, {
      headers: { Authorization: `Bearer ${cle}` },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;
    const d = ((await res.json()) as { data?: Record<string, unknown> } | null)?.data;
    if (!d || typeof d !== "object") return null;
    return {
      etiquette: typeof d.label === "string" ? d.label.slice(0, 40) : "",
      proprietaire: d.organization_id ? "organisation" : "personnel",
      jamaisCredite: d.is_free_tier === true,
      consomme: nombre(d.usage) ?? 0,
      plafond: nombre(d.limit),
      plafondRestant: nombre(d.limit_remaining),
    };
  } catch {
    return null;
  }
}

/** « 12,50 $ » — OpenRouter tient ses comptes en dollars. */
export function enDollars(usd: number): string {
  return `${usd.toFixed(2).replace(".", ",")} $`;
}

const ORIGINES: Record<OrigineCle, string> = {
  organization: "enregistrée par votre organisation dans Mes clés API",
  platform: "enregistrée par le Super Admin pour toute la plateforme",
  environment: "posée sur le serveur (fichier .env)",
};

/** « la clé sk-or-v1-au7...890 (compte personnel OpenRouter), enregistrée par… » */
function designer(compte: CompteOpenRouter | null, origine?: OrigineCle): string {
  const precisions = [
    compte?.etiquette,
    compte
      ? compte.proprietaire === "organisation"
        ? "(organisation OpenRouter)"
        : "(compte personnel OpenRouter)"
      : "",
  ]
    .filter(Boolean)
    .join(" ");
  return `la clé ${precisions ? `${precisions}, ` : ""}${ORIGINES[origine ?? "organization"]}`;
}

/** Le motif et le texte du refus, tels qu'OpenRouter les donne dans son corps d'erreur. */
export function lireRefus(corps: unknown): { detail: string; motif: string } {
  let objet = corps;
  if (typeof corps === "string") {
    try {
      objet = JSON.parse(corps);
    } catch {
      return { detail: corps.slice(0, 200), motif: "" };
    }
  }
  const e = (objet as { error?: { message?: unknown; metadata?: { limit_source?: unknown } } | string } | null)
    ?.error;
  if (typeof e === "string") return { detail: e.slice(0, 200), motif: "" };
  return {
    detail: typeof e?.message === "string" ? e.message.slice(0, 200) : "",
    motif: typeof e?.metadata?.limit_source === "string" ? e.metadata.limit_source : "",
  };
}

/**
 * Explique un refus de paiement (402) en nommant la clé en cause.
 *
 * L'essentiel vient d'abord : ce message est parfois raccourci quand
 * plusieurs services ont été essayés tour à tour.
 */
export function expliquerRefus(
  quoi: "une image" | "ce clip",
  compte: CompteOpenRouter | null,
  refus: { detail: string; motif: string },
  origine?: OrigineCle
): string {
  const laCle = designer(compte, origine);
  const citation = refus.detail ? ` Réponse d'OpenRouter : « ${refus.detail} »` : "";

  // Le plafond de la clé — une limite que le formateur a posée lui-même.
  const plafondAtteint =
    refus.motif === "openrouter_key_limit" ||
    (compte?.plafondRestant != null && compte.plafondRestant <= 0);
  if (plafondAtteint && !compte?.jamaisCredite) {
    const montant = compte?.plafond != null ? ` (${enDollars(compte.plafond)})` : "";
    // Un seul gabarit par message : c'est la phrase entière qui se traduit.
    return `OpenRouter (402) : plafond de dépense atteint${montant} sur ${laCle}. Relevez ce plafond sur openrouter.ai, rubrique Clés, ou créez une clé sans plafond.${citation}`;
  }

  // Le compte de la clé n'a jamais rien acheté : les crédits sont ailleurs.
  if (compte?.jamaisCredite || /never purchased/i.test(refus.detail)) {
    return `OpenRouter (402) : crédits introuvables — le compte auquel appartient ${laCle} n'a jamais acheté de crédits. Si vous en avez acheté, ils sont sur un autre compte OpenRouter ou dans une organisation : connectez-vous à openrouter.ai avec le compte crédité, créez-y une clé, puis remplacez celle-ci dans Mes clés API.${citation}`;
  }

  return `OpenRouter (402) : solde insuffisant pour produire ${quoi} avec ${laCle}. Rechargez ce compte sur openrouter.ai, ou vérifiez que vos crédits ne sont pas sur un autre compte ou une autre organisation.${citation}`;
}

/**
 * À dire AVANT une dépense, quand on sait déjà qu'elle sera refusée.
 * `null` : rien à signaler.
 */
export function alerteAvantDepense(
  compte: CompteOpenRouter | null,
  origine?: OrigineCle
): string | null {
  if (!compte) return null;
  if (compte.jamaisCredite) {
    return `Le compte OpenRouter auquel appartient ${designer(compte, origine)} n'a jamais acheté de crédits : les images et les clips, payants, seront refusés. Si vous avez des crédits, ils sont sur un autre compte ou dans une organisation OpenRouter — créez une clé depuis ce compte-là et remplacez celle-ci dans Mes clés API.`;
  }
  if (compte.plafondRestant != null && compte.plafondRestant <= 0) {
    return `Le plafond de dépense de ${designer(compte, origine)} est atteint : relevez-le sur openrouter.ai avant de lancer.`;
  }
  return null;
}
