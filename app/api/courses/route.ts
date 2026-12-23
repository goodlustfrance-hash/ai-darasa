import { domainesActifs } from "@/lib/domaines-formateurs";
import { NextRequest, NextResponse } from "next/server";
import { desc, eq, inArray } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, audit, requireUser } from "@/lib/auth";
import type { Course } from "@/lib/types";
import { reglementEnRegle } from "@/lib/paiement-formation";
import { normaliserModules } from "@/lib/normaliser-blocs";
import { messageQuotaAtteint, quotaFormations } from "@/lib/quota-formations";
import { slugPourFormation } from "@/lib/lien-formation";
import { creerFormationAvecLien } from "@/lib/db/liens-courts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// GET  /api/courses  → cours visibles par l'utilisateur courant
//        SUPER_ADMIN : tous
//        PRO_ADMIN   : ceux de son organisation
//        STUDENT     : ceux auxquels son formateur lui a donné accès
//
// POST /api/courses  → crée un cours (Admin PRO ou Super Admin)
// ============================================================

/**
 * Slugs des organisations, par identifiant.
 *
 * Chargés une fois par requête : le lien public d'une formation a besoin du
 * slug de son organisme, et le recharger cours par cours multiplierait les
 * allers-retours en base pour une table de trois lignes.
 */
type Org = { slug: string; actif: boolean };
async function slugsOrganisations(): Promise<Map<string, Org>> {
  const db = getDb();
  if (!db) return new Map();
  try {
    const lignes = await db
      .select({ id: schema.organizations.id, slug: schema.organizations.slug })
      .from(schema.organizations);
    const domaines = domainesActifs();
    return new Map(lignes.map(o => [o.id, { slug: o.slug, actif: domaines.has(o.slug) }]));
  } catch {
    return new Map();
  }
}

/** Ligne de base → entité Course du front. */
function toCourse(
  row: typeof schema.courses.$inferSelect,
  slugsOrg?: Map<string, Org>
): Course {
  const content = (row.contentJson ?? {}) as Record<string, unknown>;
  return {
    id: row.id,
    org_id: row.orgId,
    slug: row.slug ?? null,
    org_slug: slugsOrg?.get(row.orgId)?.slug ?? null,
    domaine_actif: slugsOrg?.get(row.orgId)?.actif ?? false,
    title: row.title,
    description: row.description,
    objectives: row.objectives ?? [],
    cover_image: row.coverImage ?? undefined,
    cover_gradient: row.coverGradient ?? undefined,
    level: (row.level as Course["level"]) ?? null,
    // La catégorie n'était ni lue ni écrite : choisie dans l'éditeur, elle
    // disparaissait au premier rechargement.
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

export async function GET() {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    const me = await requireUser();
    const slugsOrg = await slugsOrganisations();

    if (me.role === "SUPER_ADMIN") {
      const rows = await db.select().from(schema.courses).orderBy(desc(schema.courses.updatedAt));
      return NextResponse.json({ courses: rows.filter(r=>!r.contentJson?._trashAt).map((r) => toCourse(r, slugsOrg)) });
    }

    if (me.role === "PRO_ADMIN") {
      if (!me.orgId) return NextResponse.json({ courses: [] });
      const rows = await db
        .select()
        .from(schema.courses)
        .where(eq(schema.courses.orgId, me.orgId))
        .orderBy(desc(schema.courses.updatedAt));
      return NextResponse.json({ courses: rows.filter(r=>!r.contentJson?._trashAt).map((r) => toCourse(r, slugsOrg)) });
    }

    // Étudiant : uniquement les cours publiés dont l'inscription est APPROUVÉE.
    //
    // Le statut n'était pas filtré : une demande encore en attente apparaissait
    // dans « Mes cours », mais /api/courses/[courseId] exige APPROVED — l'ouvrir
    // renvoyait « Vous n'avez pas accès à cette formation ». Les demandes en
    // attente repartent maintenant au client à part, pour être affichées comme
    // telles au lieu de ressembler à un cours accessible.
    const grants = await db
      .select({
        courseId: schema.enrollments.courseId,
        status: schema.enrollments.status,
        lastActive: schema.enrollments.lastActiveAt,
        completedIds: schema.enrollments.completedLessonIds,
        paymentConfirmedAt: schema.enrollments.paymentConfirmedAt,
      })
      .from(schema.enrollments)
      .where(eq(schema.enrollments.userId, me.id));

    const approuves = grants.filter((g) => g.status === "APPROVED").map((g) => g.courseId);
    const enAttente = grants.filter((g) => g.status === "PENDING").map((g) => g.courseId);

    if (approuves.length === 0) {
      return NextResponse.json({ courses: [], pending_ids: enAttente });
    }

    const rows = await db
      .select()
      .from(schema.courses)
      .where(inArray(schema.courses.id, approuves));

    // Une formation payante non réglée n'a rien à faire dans « Mes cours » :
    // elle rejoint les demandes en attente, ce qu'elle est réellement.
    const constatePar = new Map(grants.map((g) => [g.courseId, g.paymentConfirmedAt]));
    const accessibles = rows.filter(
      (r) => r.isPublished && reglementEnRegle(r.contentJson, constatePar.get(r.id))
    );
    const bloquesParPaiement = rows
      .filter((r) => !accessibles.includes(r))
      .map((r) => r.id);

    const activite = new Map(grants.map(g => [g.courseId, g.lastActive?.getTime() ?? 0]));
    accessibles.sort((a,b) => (activite.get(b.id) ?? 0) - (activite.get(a.id) ?? 0));
    const courses = accessibles.map((r) => toCourse(r, slugsOrg));
    const completed = new Map(grants.map(g => [g.courseId, g.completedIds]));
    // Même dénominateur que le lecteur, même après modification du programme.
    const progress = courses.map(course => {
      const ids = completed.get(course.id);
      const done = new Set(Array.isArray(ids) ? ids : []);
      const lessons = course.modules.flatMap(m => m.lessons);
      const count = lessons.filter(l => done.has(l.id)).length;
      return [course.id, lessons.length ? Math.round(100 * count / lessons.length) : 0];
    });
    return NextResponse.json({
      progress_by_course: Object.fromEntries(progress),
      courses,
      pending_ids: [...enAttente, ...bloquesParPaiement],
      // Attendre la validation du formateur et attendre le constat d'un
      // règlement ne sont pas la même attente : « En attente de validation »
      // sur une formation déjà accordée laissait croire à un oubli.
      awaiting_payment_ids: bloquesParPaiement,
    });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("courses GET error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    const me = await requireUser();
    if (me.role === "STUDENT") {
      return NextResponse.json({ error: "Réservé aux formateurs." }, { status: 403 });
    }
    if (me.role === "PRO_ADMIN" && !me.permissions.includes("courses:write")) {
      return NextResponse.json(
        { error: "Le Super Admin ne vous a pas accordé la création de cours." },
        { status: 403 }
      );
    }

    const body = (await req.json()) as { course?: Course; org_id?: string };
    const course = body.course;
    if (!course?.title) {
      return NextResponse.json({ error: "Cours invalide." }, { status: 400 });
    }

    // Un Admin PRO ne peut créer que dans SON organisation
    const orgId = me.role === "SUPER_ADMIN" ? (body.org_id ?? me.orgId) : me.orgId;
    if (!orgId) {
      return NextResponse.json(
        { error: "Aucune organisation cible pour ce cours." },
        { status: 400 }
      );
    }

    // ── Plafond mensuel de la formule ───────────────────────────────────
    //
    // Contrôlé ICI, côté serveur, et non dans l'interface : un plafond
    // vérifié seulement par le navigateur se contourne avec deux lignes
    // dans la console. Le Super Admin en est dispensé — il intervient chez
    // ses clients, et sa main ne doit pas être arrêtée par leur formule.
    if (me.role !== "SUPER_ADMIN") {
      const quota = await quotaFormations(orgId);
      if (quota.reste !== null && quota.reste <= 0) {
        return NextResponse.json(
          { error: messageQuotaAtteint(quota), quota },
          { status: 402 }
        );
      }
    }

    const courseId = crypto.randomUUID();
    await creerFormationAvecLien(db, {
      id: courseId,
      orgId,
      createdBy: me.id,
      // Segment d'adresse lisible, fixé une bonne fois : il fait la seconde
      // moitié du lien public, et ne changera plus même si l'intitulé change.
      slug: await slugPourFormation(orgId, course.title),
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
        lang: course.lang ?? null,
        price: course.price ?? null,
        currency: course.currency ?? null,
      },
    });

    const [created] = await db.select().from(schema.courses).where(eq(schema.courses.id, courseId)).limit(1);

    await audit(me.id, "course.created", "course", created.id, { title: created.title });
    await audit(me.id, "course.lien_court_cree", "course", created.id, { automatique: true });
    return NextResponse.json({ course: toCourse(created, await slugsOrganisations()) });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("courses POST error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}
