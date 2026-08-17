import { NextRequest, NextResponse } from "next/server";
import { desc, eq, sql } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, audit, requireSuperAdmin } from "@/lib/auth";
import { slugify } from "@/lib/utils";
import { segmentDisponible } from "@/lib/slug";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// GET /api/admin/super/orgs
// Retourne toutes les organisations avec leurs admins PRO et
// le nombre de cours associés — réservé au Super Admin.
// ============================================================

export async function GET() {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    await requireSuperAdmin();

    const [orgs, admins, courseCounts, etudiants] = await Promise.all([
      db
        .select({
          id: schema.organizations.id,
          name: schema.organizations.name,
          slug: schema.organizations.slug,
          primaryColor: schema.organizations.primaryColor,
          logoUrl: schema.organizations.logoUrl,
          status: schema.organizations.status,
          address: schema.organizations.address,
          country: schema.organizations.country,
          phone: schema.organizations.phone,
          contactEmail: schema.organizations.contactEmail,
          coursesLimit: schema.organizations.coursesLimit,
          adminsLimit: schema.organizations.adminsLimit,
          createdAt: schema.organizations.createdAt,
        })
        .from(schema.organizations)
        .orderBy(desc(schema.organizations.createdAt)),

      db
        .select({
          id: schema.users.id,
          orgId: schema.users.orgId,
          name: schema.users.name,
          email: schema.users.email,
          role: schema.users.role,
          status: schema.users.status,
          createdAt: schema.users.createdAt,
        })
        .from(schema.users)
        .where(eq(schema.users.role, "PRO_ADMIN")),

      db
        .select({
          orgId: schema.courses.orgId,
          count: sql<number>`count(*)`,
        })
        .from(schema.courses)
        .groupBy(schema.courses.orgId),

      // Les étudiants validés n'apparaissaient nulle part côté client : la
      // fiche ne montrait que l'Admin PRO et le nombre de cours. On les
      // remonte ici, avec leur statut, pour que la validation se voie.
      db
        .select({
          id: schema.users.id,
          orgId: schema.users.orgId,
          name: schema.users.name,
          email: schema.users.email,
          status: schema.users.status,
          createdAt: schema.users.createdAt,
        })
        .from(schema.users)
        .where(eq(schema.users.role, "STUDENT")),
    ]);

    const adminsByOrg = new Map<string, typeof admins>();
    for (const a of admins) {
      if (!a.orgId) continue;
      const arr = adminsByOrg.get(a.orgId) ?? [];
      arr.push(a);
      adminsByOrg.set(a.orgId, arr);
    }

    const countByOrg = new Map(courseCounts.map((c) => [c.orgId, c.count]));

    // Les comptes anonymisés (SUSPENDED) sont écartés : ils gonflaient le
    // total avec des personnes parties depuis longtemps.
    const etudiantsParOrg = new Map<string, typeof etudiants>();
    for (const e of etudiants) {
      if (!e.orgId || e.status === "SUSPENDED") continue;
      const arr = etudiantsParOrg.get(e.orgId) ?? [];
      arr.push(e);
      etudiantsParOrg.set(e.orgId, arr);
    }

    const fiche = (orgId: string) => {
      const liste = (etudiantsParOrg.get(orgId) ?? []).sort(
        (a, b) => Number(new Date(b.createdAt)) - Number(new Date(a.createdAt))
      );
      return {
        student_count: liste.length,
        student_pending: liste.filter((s) => s.status === "PENDING").length,
        // Les plus récents seulement : la fiche n'est pas la page
        // « Comptes & progressions », qui les liste tous.
        students: liste.slice(0, 6).map((s) => ({
          id: s.id,
          name: s.name,
          email: s.email,
          status: s.status,
        })),
      };
    };

    const orgIds = new Set(orgs.map((o) => o.id));
    const orphanAdmins = admins.filter((a) => !a.orgId || !orgIds.has(a.orgId));

    const result = [
      ...orgs.map((org) => ({
        id: org.id,
        name: org.name,
        slug: org.slug,
        primary_color: org.primaryColor,
        logo_url: org.logoUrl,
        status: org.status,
        address: org.address ?? null,
        country: org.country ?? null,
        phone: org.phone ?? null,
        contact_email: org.contactEmail ?? null,
        courses_limit: org.coursesLimit ?? null,
        admins_limit: org.adminsLimit ?? null,
        created_at: org.createdAt,
        course_count: countByOrg.get(org.id) ?? 0,
        admins: (adminsByOrg.get(org.id) ?? []).map((a) => ({
          id: a.id,
          name: a.name,
          email: a.email,
          status: a.status,
        })),
        ...fiche(org.id),
      })),
      // PRO_ADMIN sans organisation liée
      ...orphanAdmins.map((a) => ({
        id: a.id,
        name: a.name || a.email,
        slug: null,
        primary_color: "#6366f1",
        logo_url: null,
        status: "ORPHAN",
        address: null,
        country: null,
        phone: null,
        contact_email: null,
        courses_limit: null,
        admins_limit: null,
        created_at: a.createdAt,
        course_count: 0,
        admins: [{ id: a.id, name: a.name ?? "", email: a.email, status: a.status }],
        student_count: 0,
        student_pending: 0,
        students: [],
      })),
    ];

    return NextResponse.json({ orgs: result });
  } catch (e) {
    if (e instanceof AuthError) {
      return NextResponse.json({ error: e.message }, { status: 401 });
    }
    console.error("super/orgs error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}

// ============================================================
// POST /api/admin/super/orgs
//
// Création d'une organisation par le Super Admin — pour monter un jeu
// d'essai, ou enregistrer un client qui n'est pas passé par le formulaire
// public. Le bouton « Nouveau client » n'écrivait jusqu'ici que dans le
// navigateur : l'organisation n'existait pour personne d'autre.
//
// Adresse et pays sont exigés : une organisation qui facture et délivre des
// attestations doit être localisable.
// ============================================================

const COULEUR = /^#[0-9a-f]{6}$/i;

export async function POST(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    const me = await requireSuperAdmin();
    const body = await req.json();

    const name = String(body.name ?? "").trim().slice(0, 120);
    const address = String(body.address ?? "").trim().slice(0, 400);
    const country = String(body.country ?? "").trim().slice(0, 80);
    const phone = String(body.phone ?? "").trim().slice(0, 40);
    const contactEmail = String(body.contact_email ?? "").trim().toLowerCase().slice(0, 255);

    if (!name) {
      return NextResponse.json({ error: "Nom de l'organisation obligatoire." }, { status: 400 });
    }
    if (!address) {
      return NextResponse.json({ error: "Adresse obligatoire." }, { status: 400 });
    }
    if (!country) {
      return NextResponse.json({ error: "Pays obligatoire." }, { status: 400 });
    }
    if (contactEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contactEmail)) {
      return NextResponse.json({ error: "Adresse email de contact invalide." }, { status: 400 });
    }

    // Le code d'inscription doit rester unique : il identifie l'organisme
    // auprès des étudiants.
    let slug = slugify(name) || "organisation";
    const [collision] = await db
      .select({ id: schema.organizations.id })
      .from(schema.organizations)
      .where(eq(schema.organizations.slug, slug))
      .limit(1);
    if (collision) slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
    // Le slug ouvre aussi l'adresse publique des formations
    // (`/<organisation>/<formation>`). Un slug qui heurterait une page du
    // site — « formations », « contact », « login » — rendrait l'organisation
    // inatteignable sans la moindre erreur, Next servant toujours le segment
    // fixe en priorité. On le décale d'un suffixe avant que cela n'arrive.
    if (!segmentDisponible(slug)) slug = `${slug}-org`;

    const orgId = crypto.randomUUID();
    await db.insert(schema.organizations).values({
      id: orgId,
      name,
      slug,
      address,
      country,
      phone: phone || null,
      contactEmail: contactEmail || null,
      primaryColor: COULEUR.test(String(body.primary_color)) ? body.primary_color : "#8b5cf6",
      secondaryColor: COULEUR.test(String(body.secondary_color)) ? body.secondary_color : "#06b6d4",
      // Créée par le Super Admin : il n'y a personne d'autre à consulter.
      status: "ACTIVE",
    });

    await audit(me.id, "organization.created", "organization", orgId, { name, slug });

    return NextResponse.json({ ok: true, org: { id: orgId, name, slug } });
  } catch (e) {
    if (e instanceof AuthError) {
      return NextResponse.json({ error: e.message }, { status: 401 });
    }
    console.error("super/orgs POST error:", e);
    return NextResponse.json({ error: "Création impossible." }, { status: 500 });
  }
}

// ============================================================
// PATCH — plafonds d'une organisation : formations ET comptes admin.
//
// Réservé au Super Admin. Une valeur nulle rend l'organisation à sa
// formule ; un nombre l'emporte sur elle, dans les deux sens.
//
// Les deux plafonds se règlent par la même requête, mais indépendamment :
// une clé absente du corps n'est PAS touchée. Envoyer seulement le plafond
// de formations ne doit pas remettre celui des administrateurs à zéro —
// c'est exactement ce qu'aurait fait une lecture naïve de `body.x ?? null`.
//
// Le geste est tracé : relever le plafond d'un client a une valeur
// commerciale, et il faut pouvoir dire plus tard qui l'a décidé.
// ============================================================

const PLAFOND_MAX = 100000;

/**
 * Lit un plafond du corps de la requête.
 *
 * Retourne `undefined` quand la clé est absente — « ne touche pas » —, et
 * `null` quand elle est présente mais vide — « rends-la à sa formule ».
 */
function lirePlafond(
  body: Record<string, unknown>,
  cle: string
): number | null | undefined | { erreur: string } {
  if (!(cle in body)) return undefined;
  const brut = body[cle];
  if (brut === null || brut === undefined || brut === '') return null;
  const n = Math.trunc(Number(brut));
  if (!Number.isFinite(n) || n < 0 || n > PLAFOND_MAX) {
    return { erreur: `Plafond invalide (0 à ${PLAFOND_MAX.toLocaleString('fr-FR')}).` };
  }
  return n;
}

export async function PATCH(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: 'Base de données non configurée.' }, { status: 503 });
  }
  try {
    const me = await requireSuperAdmin();
    const db = getDb()!;
    const body = (await req.json()) as Record<string, unknown>;

    const orgId = typeof body.org_id === 'string' ? body.org_id : '';
    if (!orgId) return NextResponse.json({ error: 'Organisation manquante.' }, { status: 400 });

    const formations = lirePlafond(body, 'courses_limit');
    const admins = lirePlafond(body, 'admins_limit');

    for (const v of [formations, admins]) {
      if (v && typeof v === 'object') {
        return NextResponse.json({ error: v.erreur }, { status: 400 });
      }
    }

    const patch: {
      coursesLimit?: number | null;
      adminsLimit?: number | null;
      name?: string;
    } = {};
    if (formations !== undefined) patch.coursesLimit = formations as number | null;
    if (admins !== undefined) patch.adminsLimit = admins as number | null;

    // Renommer une organisation.
    //
    // La route n'acceptait que les plafonds : le Super Admin n'avait aucun
    // moyen de corriger un nom. Le formulaire d'édition qui semblait le
    // permettre n'écrivait que dans le navigateur, et il ne s'affiche même
    // pas quand la base est branchée.
    //
    // Le `slug` n'est PAS recalculé : c'est l'adresse publique des fiches de
    // formation, déjà partagée et peut-être indexée. La changer casserait
    // tous les liens en circulation pour un simple ajustement de casse.
    if (typeof body.name === 'string') {
      const nom = body.name.trim().slice(0, 120);
      if (!nom) {
        return NextResponse.json({ error: "Le nom de l'organisation est obligatoire." }, { status: 400 });
      }
      patch.name = nom;
    }

    if (Object.keys(patch).length === 0) {
      return NextResponse.json({ error: 'Rien à modifier.' }, { status: 400 });
    }

    await db
      .update(schema.organizations)
      .set(patch)
      .where(eq(schema.organizations.id, orgId));

    await audit(
      me.id,
      patch.name !== undefined ? 'organization.updated' : 'organization.limits',
      'organization',
      orgId,
      patch
    );

    return NextResponse.json({
      ok: true,
      name: patch.name,
      courses_limit: patch.coursesLimit,
      admins_limit: patch.adminsLimit,
    });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error('super/orgs PATCH error:', e);
    return NextResponse.json({ error: 'Modification impossible.' }, { status: 500 });
  }
}
