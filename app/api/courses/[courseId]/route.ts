import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, audit, getCurrentUser, requireUser } from "@/lib/auth";
import type { Course } from "@/lib/types";
import { reglementEnRegle } from "@/lib/paiement-formation";
import { normaliserModules } from "@/lib/normaliser-blocs";
import { slugPourFormation } from "@/lib/lien-formation";
import { idsMediaDans, supprimerMediasOrphelins } from "@/lib/db/menage-medias";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// GET    /api/courses/[courseId]  → lecture (droits vérifiés)
// PUT    /api/courses/[courseId]  → mise à jour (formateur propriétaire)
// DELETE /api/courses/[courseId]  → suppression
// ============================================================

function toCourse(row: typeof schema.courses.$inferSelect): Course {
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
    price: (content.price as number) ?? undefined,
    currency: (content.currency as string) ?? undefined,
    is_published: row.isPublished,
    created_at: row.createdAt.toISOString(),
    modules: normaliserModules((content.modules as Course["modules"]) ?? []),
  };
}

export async function GET(
  _req: NextRequest,
  { params }: { params: { courseId: string } }
) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    const [row] = await db
      .select()
      .from(schema.courses)
      .where(eq(schema.courses.id, params.courseId))
      .limit(1);
    if (!row) return NextResponse.json({ error: "Cours introuvable." }, { status: 404 });

    const me = await getCurrentUser();

    // Un cours publié est lisible par l'iframe d'intégration (sans session)
    if (!me) {
      if (!row.isPublished) {
        return NextResponse.json({ error: "Cours introuvable." }, { status: 404 });
      }
      return NextResponse.json({ course: toCourse(row) });
    }

    if (me.role === "SUPER_ADMIN") return NextResponse.json({ course: toCourse(row) });

    if (me.role === "PRO_ADMIN") {
      if (me.orgId !== row.orgId) {
        return NextResponse.json({ error: "Cours introuvable." }, { status: 404 });
      }
      return NextResponse.json({ course: toCourse(row) });
    }

    // Étudiant : seulement si son formateur a approuvé son inscription
    const [grant] = await db
      .select({
        id: schema.enrollments.id,
        status: schema.enrollments.status,
        paymentConfirmedAt: schema.enrollments.paymentConfirmedAt,
      })
      .from(schema.enrollments)
      .where(
        and(
          eq(schema.enrollments.userId, me.id),
          eq(schema.enrollments.courseId, row.id)
        )
      )
      .limit(1);
    if (!grant || grant.status !== "APPROVED" || !row.isPublished) {
      return NextResponse.json(
        { error: "Vous n'avez pas accès à cette formation." },
        { status: 403 }
      );
    }

    // Dernier verrou, et le seul qui compte vraiment : le prix est relu sur la
    // formation, pas sur l'inscription. Une ligne APPROVED créée avant cette
    // règle, ou par une validation de compte, n'ouvre donc rien tant que le
    // règlement n'est pas constaté.
    if (!reglementEnRegle(row.contentJson, grant.paymentConfirmedAt)) {
      return NextResponse.json(
        {
          error:
            "Cette formation est payante : votre accès s'ouvre dès que votre organisme constate le règlement.",
          awaiting_payment: true,
        },
        { status: 402 }
      );
    }
    return NextResponse.json({ course: toCourse(row) });
  } catch (e) {
    console.error("course GET error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: { courseId: string } }
) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    const me = await requireUser();
    if (me.role === "STUDENT") {
      return NextResponse.json({ error: "Réservé aux formateurs." }, { status: 403 });
    }

    const [existing] = await db
      .select()
      .from(schema.courses)
      .where(eq(schema.courses.id, params.courseId))
      .limit(1);
    if (!existing) return NextResponse.json({ error: "Cours introuvable." }, { status: 404 });

    if (me.role === "PRO_ADMIN") {
      if (me.orgId !== existing.orgId) {
        return NextResponse.json({ error: "Accès refusé à ce cours." }, { status: 403 });
      }
      if (!me.permissions.includes("courses:write")) {
        return NextResponse.json(
          { error: "Le Super Admin ne vous a pas accordé la modification des cours." },
          { status: 403 }
        );
      }
    }

    const body = (await req.json()) as { course?: Course };
    const course = body.course;
    if (!course?.title) {
      return NextResponse.json({ error: "Cours invalide." }, { status: 400 });
    }

    // Publier peut demander un droit distinct
    const wantsPublish = course.is_published && !existing.isPublished;
    if (
      wantsPublish &&
      me.role === "PRO_ADMIN" &&
      !me.permissions.includes("courses:publish")
    ) {
      return NextResponse.json(
        { error: "Le Super Admin ne vous a pas accordé la publication des cours." },
        { status: 403 }
      );
    }

    // Le Super Admin peut confier le cours à une autre organisation.
    let orgCible = existing.orgId;
    if (me.role === "SUPER_ADMIN" && course.org_id && course.org_id !== existing.orgId) {
      const [org] = await db
        .select({ id: schema.organizations.id })
        .from(schema.organizations)
        .where(eq(schema.organizations.id, course.org_id))
        .limit(1);
      if (org) orgCible = org.id;
    }

    // Slug d'adresse.
    //
    // Il n'est calculé QUE s'il manque — formation créée avant l'existence
    // des adresses lisibles, ou confiée à une autre organisation où son
    // ancien slug pourrait être déjà pris. Jamais recalculé sur un simple
    // changement de titre : un lien déjà partagé, envoyé par email ou
    // indexé ne doit pas mourir parce qu'on a corrigé une faute de frappe.
    const slugAEcrire =
      !existing.slug || orgCible !== existing.orgId
        ? await slugPourFormation(orgCible, course.title, existing.id)
        : existing.slug;

    await db
      .update(schema.courses)
      .set({
        orgId: orgCible,
        slug: slugAEcrire,
        title: course.title,
        description: course.description ?? "",
        objectives: course.objectives ?? [],
        coverImage: course.cover_image ?? null,
        coverGradient: course.cover_gradient ?? null,
        level: course.level ?? null,
        isPublished: course.is_published ?? false,
        contentJson: {
          modules: course.modules ?? [],
          category: course.category ?? null,
          badge_color: course.badge_color ?? null,
          theme: course.theme ?? null,
          voice: course.voice ?? null,
          price: course.price ?? null,
          currency: course.currency ?? null,
        },
        updatedAt: new Date(),
      })
      .where(eq(schema.courses.id, params.courseId));

    const [updated] = await db.select().from(schema.courses).where(eq(schema.courses.id, params.courseId)).limit(1);

    await audit(me.id, "course.updated", "course", updated.id, {
      published: updated.isPublished,
    });
    return NextResponse.json({ course: toCourse(updated) });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("course PUT error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { courseId: string } }
) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    const me = await requireUser();
    if (me.role === "STUDENT") {
      return NextResponse.json({ error: "Réservé aux formateurs." }, { status: 403 });
    }

    const [existing] = await db
      .select()
      .from(schema.courses)
      .where(eq(schema.courses.id, params.courseId))
      .limit(1);
    if (!existing) return NextResponse.json({ error: "Cours introuvable." }, { status: 404 });

    if (me.role === "PRO_ADMIN" && me.orgId !== existing.orgId) {
      return NextResponse.json({ error: "Accès refusé à ce cours." }, { status: 403 });
    }

    // Les fichiers de la formation, relevés AVANT de l'effacer : après, plus
    // rien ne permettrait de les retrouver.
    const candidats = idsMediaDans(existing.contentJson, existing.coverImage);

    await db.delete(schema.courses).where(eq(schema.courses.id, params.courseId));

    // Puis le ménage, une fois la formation partie — sinon ses propres
    // fichiers se protégeraient eux-mêmes. Ceux qu'une autre formation, un
    // logo d'organisation ou un réglage cite encore sont conservés.
    //
    // Un échec ici ne doit pas faire croire que la suppression a échoué :
    // la formation, elle, est bien supprimée.
    let menage = { supprimes: 0, octets: 0 };
    try {
      menage = await supprimerMediasOrphelins(candidats);
    } catch (err) {
      console.error("menage medias apres suppression:", err);
    }

    await audit(me.id, "course.deleted", "course", params.courseId, {
      title: existing.title,
      medias_supprimes: menage.supprimes,
      octets_liberes: menage.octets,
    });
    return NextResponse.json({ ok: true, medias: menage });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("course DELETE error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}
