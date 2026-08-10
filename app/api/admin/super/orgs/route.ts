import { NextResponse } from "next/server";
import { desc, eq, sql } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, requireSuperAdmin } from "@/lib/auth";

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

    const [orgs, admins, courseCounts] = await Promise.all([
      db
        .select({
          id: schema.organizations.id,
          name: schema.organizations.name,
          slug: schema.organizations.slug,
          primaryColor: schema.organizations.primaryColor,
          logoUrl: schema.organizations.logoUrl,
          status: schema.organizations.status,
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
          count: sql<number>`count(*)::int`,
        })
        .from(schema.courses)
        .groupBy(schema.courses.orgId),
    ]);

    const adminsByOrg = new Map<string, typeof admins>();
    for (const a of admins) {
      if (!a.orgId) continue;
      const arr = adminsByOrg.get(a.orgId) ?? [];
      arr.push(a);
      adminsByOrg.set(a.orgId, arr);
    }

    const countByOrg = new Map(courseCounts.map((c) => [c.orgId, c.count]));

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
        created_at: org.createdAt,
        course_count: countByOrg.get(org.id) ?? 0,
        admins: (adminsByOrg.get(org.id) ?? []).map((a) => ({
          id: a.id,
          name: a.name,
          email: a.email,
          status: a.status,
        })),
      })),
      // PRO_ADMIN sans organisation liée
      ...orphanAdmins.map((a) => ({
        id: a.id,
        name: a.name || a.email,
        slug: null,
        primary_color: "#6366f1",
        logo_url: null,
        status: "ORPHAN",
        created_at: a.createdAt,
        course_count: 0,
        admins: [{ id: a.id, name: a.name ?? "", email: a.email, status: a.status }],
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
