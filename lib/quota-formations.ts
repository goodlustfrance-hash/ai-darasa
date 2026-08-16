import "server-only";
import { and, eq, gte } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { catalogueServeur } from "@/lib/plans-server";

// ============================================================
// Combien de formations une organisation peut-elle encore créer ce mois-ci ?
//
// Les formules annoncent un nombre de formations depuis toujours, mais rien
// ne le faisait respecter : une organisation à 29 € pouvait en créer mille.
// Le chiffre affiché sur la page de tarifs n'était donc qu'une indication.
//
// Le quota est MENSUEL et se recharge au premier jour du mois. Un plafond
// définitif aurait condamné un client fidèle à passer à la formule
// supérieure ou à s'arrêter, alors qu'il paie chaque mois.
//
// Deux sources, dans cet ordre :
//   1. le plafond fixé à la main par le Super Admin sur l'organisation —
//      il l'emporte toujours, y compris pour l'ouvrir en grand ;
//   2. à défaut, celui de la formule effectivement souscrite.
//
// Une organisation SANS abonnement actif n'est pas bloquée : elle reçoit le
// plafond de la formule la plus basse. Couper la création à un client dont
// le virement n'est pas encore validé serait le punir d'un délai bancaire.
// ============================================================

export interface Quota {
  /** null = sans limite */
  limite: number | null;
  utilisees: number;
  /** null = sans limite */
  reste: number | null;
  /** D'où vient le plafond, pour l'expliquer à l'utilisateur */
  origine: "override" | "formule" | "defaut";
  nomFormule: string;
}

/** Premier instant du mois en cours. */
function debutDuMois(): Date {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0);
}

export async function quotaFormations(orgId: string): Promise<Quota> {
  const db = getDb();
  const illimite: Quota = {
    limite: null,
    utilisees: 0,
    reste: null,
    origine: "defaut",
    nomFormule: "—",
  };
  if (!db) return illimite;

  // ── 1. Plafond imposé par le Super Admin ────────────────────────────────
  const [org] = await db
    .select({ limite: schema.organizations.coursesLimit, nom: schema.organizations.name })
    .from(schema.organizations)
    .where(eq(schema.organizations.id, orgId))
    .limit(1);

  // ── 2. Formule souscrite ────────────────────────────────────────────────
  const [abo] = await db
    .select({ plan: schema.subscriptions.plan })
    .from(schema.subscriptions)
    .where(
      and(
        eq(schema.subscriptions.orgId, orgId),
        eq(schema.subscriptions.status, "ACTIVE")
      )
    )
    .limit(1);

  const catalogue = await catalogueServeur();
  const formule = abo ? catalogue.plans.find((p) => p.id === abo.plan) : undefined;

  // Sans abonnement actif, on retient la formule la plus généreuse parmi les
  // plus basses — c'est-à-dire la première du catalogue, celle d'entrée.
  const repli = catalogue.plans[0];

  let limite: number | null;
  let origine: Quota["origine"];

  if (typeof org?.limite === "number") {
    limite = org.limite;
    origine = "override";
  } else if (formule) {
    limite = formule.formations;
    origine = "formule";
  } else {
    limite = repli?.formations ?? null;
    origine = "defaut";
  }

  // ── 3. Consommation du mois ─────────────────────────────────────────────
  let utilisees = 0;
  if (limite !== null) {
    const lignes = await db
      .select({ id: schema.courses.id })
      .from(schema.courses)
      .where(
        and(eq(schema.courses.orgId, orgId), gte(schema.courses.createdAt, debutDuMois()))
      );
    utilisees = lignes.length;
  }

  return {
    limite,
    utilisees,
    reste: limite === null ? null : Math.max(0, limite - utilisees),
    origine,
    nomFormule: formule?.nom ?? repli?.nom ?? "—",
  };
}

/** Message adressé au formateur quand le quota est atteint. */
export function messageQuotaAtteint(q: Quota): string {
  const base = `Vous avez atteint votre plafond de ${q.limite} formation${
    (q.limite ?? 0) > 1 ? "s" : ""
  } pour ce mois-ci.`;

  // Le geste à faire n'est pas le même selon l'origine du plafond : inutile
  // de proposer une montée en gamme à qui a reçu un plafond sur mesure.
  const suite =
    q.origine === "override"
      ? " Ce plafond a été fixé sur mesure pour votre organisation — contactez-nous pour le relever."
      : ` Votre formule ${q.nomFormule} se recharge le 1er du mois prochain. Pour créer davantage dès maintenant, passez à la formule supérieure.`;

  return base + suite;
}
