import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, requireSuperAdmin } from "@/lib/auth";
import { idsMediaDans, supprimerMediasOrphelins } from "@/lib/db/menage-medias";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// GET  /api/admin/super/courses          → toutes les formations + infos org
// DELETE /api/admin/super/courses?id=X   → supprimer une formation
// PATCH /api/admin/super/courses         → réassigner { courseId, orgId }
// ============================================================

export async function GET() {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    await requireSuperAdmin();

    const courses = await db
      .select({
        id:          schema.courses.id,
        title:       schema.courses.title,
        description: schema.courses.description,
        coverImage:  schema.courses.coverImage,
        coverGradient: schema.courses.coverGradient,
        isPublished: schema.courses.isPublished,
        createdAt:   schema.courses.createdAt,
        orgId:       schema.courses.orgId,
        orgName:     schema.organizations.name,
        orgSlug:     schema.organizations.slug,
      })
      .from(schema.courses)
      .leftJoin(schema.organizations, eq(schema.courses.orgId, schema.organizations.id))
      .orderBy(schema.courses.createdAt);

    const orgs = await db
      .select({ id: schema.organizations.id, name: schema.organizations.name })
      .from(schema.organizations)
      .orderBy(schema.organizations.name);

    return NextResponse.json({ courses, orgs });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("super/courses GET error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    await requireSuperAdmin();
    const courseId = req.nextUrl.searchParams.get("id");
    if (!courseId) return NextResponse.json({ error: "id manquant." }, { status: 400 });

    // Mêmes précautions que sur la route du formateur : on relève les
    // fichiers AVANT d'effacer la formation, et on ne supprime que ceux que
    // plus rien ne cite.
    const [avant] = await db
      .select({ contenu: schema.courses.contentJson, couverture: schema.courses.coverImage })
      .from(schema.courses)
      .where(eq(schema.courses.id, courseId))
      .limit(1);

    await db.delete(schema.courses).where(eq(schema.courses.id, courseId));

    let menage = { supprimes: 0, octets: 0 };
    if (avant) {
      try {
        menage = await supprimerMediasOrphelins(idsMediaDans(avant.contenu, avant.couverture));
      } catch (err) {
        console.error("menage medias apres suppression (super):", err);
      }
    }

    return NextResponse.json({ ok: true, medias: menage });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("super/courses DELETE error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    await requireSuperAdmin();
    const { courseId, orgId } = await req.json();
    if (!courseId || !orgId) return NextResponse.json({ error: "courseId et orgId requis." }, { status: 400 });

    await db
      .update(schema.courses)
      .set({ orgId })
      .where(eq(schema.courses.id, courseId));

    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("super/courses PATCH error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}
