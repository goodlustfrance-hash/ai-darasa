import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import type { SessionUser } from "@/lib/auth";
import { normaliserModules } from "@/lib/normaliser-blocs";
import { reglementEnRegle } from "@/lib/paiement-formation";
import type { Course } from "@/lib/types";

// ============================================================
// Qui a le droit de lire le contenu d'une formation.
//
// Cette règle vivait dans la route /api/courses/[courseId]. La page
// d'intégration en iframe doit maintenant l'appliquer elle aussi, côté
// serveur : deux copies d'une règle d'accès finissent toujours par diverger,
// et c'est par la plus laxiste des deux qu'on entre.
// ============================================================

type LigneCours = typeof schema.courses.$inferSelect;

/** Ligne de base → entité Course du front, CONTENU COMPRIS. */
export function ligneVersCours(row: LigneCours): Course {
  const content = (row.contentJson ?? {}) as Record<string, unknown>;
  return {
    id: row.id,
    org_id: row.orgId,
    title: row.title,
    description: row.description,
    objectives: row.objectives ?? [],
    cover_image: row.coverImage ?? undefined,
    cover_gradient: row.coverGradient ?? undefined,
    level: (row.level as Course["level"]) ?? null,
    category: (content.category as string) ?? undefined,
    badge_color: (content.badge_color as string) ?? undefined,
    theme: (content.theme as Course["theme"]) ?? undefined,
    voice: (content.voice as Course["voice"]) ?? undefined,
    lang: (content.lang as Course["lang"]) ?? undefined,
    price: (content.price as number) ?? undefined,
    currency: (content.currency as string) ?? undefined,
    is_published: row.isPublished,
    created_at: row.createdAt.toISOString(),
    modules: normaliserModules((content.modules as Course["modules"]) ?? []),
  };
}

export type Acces =
  | { ok: true }
  | {
      ok: false;
      /** 404 : on ne confirme même pas que la formation existe. */
      statut: 404 | 403 | 402;
      message: string;
      attentePaiement?: boolean;
    };

/**
 * Une personne CONNECTÉE peut-elle lire cette formation ?
 *
 *   Super Admin : tout.
 *   Admin PRO   : les formations de son organisation, publiées ou non.
 *   Étudiant    : publiée, inscription approuvée, règlement constaté.
 *
 * Le cas « sans session » n'est pas traité ici, à dessein : il n'existe
 * aucune lecture anonyme du contenu par l'API. La seule porte anonyme est
 * la page d'intégration, qui décide selon le site hôte.
 */
export async function accesAuCours(me: SessionUser, row: LigneCours): Promise<Acces> {
  if(row.contentJson?._trashAt) return {ok:false,statut:404,message:"Cours introuvable."};
  // Un compte suspendu ou refusé APRÈS s'être connecté garde sa session
  // jusqu'à son expiration. La route ne regardait pas le statut : la
  // suspension coupait la connexion suivante, pas la lecture en cours.
  if (me.status !== "ACTIVE") {
    return { ok: false, statut: 403, message: "Ce compte n'est pas actif." };
  }

  if (me.role === "SUPER_ADMIN") return { ok: true };

  if (me.role === "PRO_ADMIN") {
    return me.orgId === row.orgId
      ? { ok: true }
      : { ok: false, statut: 404, message: "Cours introuvable." };
  }

  const db = getDb()!;
  const [grant] = await db
    .select({
      id: schema.enrollments.id,
      status: schema.enrollments.status,
      paymentConfirmedAt: schema.enrollments.paymentConfirmedAt,
    })
    .from(schema.enrollments)
    .where(and(eq(schema.enrollments.userId, me.id), eq(schema.enrollments.courseId, row.id)))
    .limit(1);

  if (!grant || grant.status !== "APPROVED" || !row.isPublished) {
    return { ok: false, statut: 403, message: "Vous n'avez pas accès à cette formation." };
  }

  // Dernier verrou, et le seul qui compte vraiment : le prix est relu sur la
  // formation, pas sur l'inscription. Une ligne APPROVED créée avant cette
  // règle, ou par une validation de compte, n'ouvre donc rien tant que le
  // règlement n'est pas constaté.
  if (!reglementEnRegle(row.contentJson, grant.paymentConfirmedAt)) {
    return {
      ok: false,
      statut: 402,
      message:
        "Cette formation est payante : votre accès s'ouvre dès que votre organisme constate le règlement.",
      attentePaiement: true,
    };
  }
  return { ok: true };
}
