import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { demoCourses } from "@/lib/demo-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// GET /api/public/courses
// Cours publiés accessibles sans authentification (page d'accueil).
// Retourne uniquement le minimum pour l'affichage public.
// ============================================================

export async function GET() {
  if (!isDbConfigured()) {
    // Mode démo : retourne les cours de démonstration avec une org fictive
    return NextResponse.json({
      orgs: [
        {
          id: "demo",
          name: "AI Darasa Démo",
          primary_color: "#8b5cf6",
          courses: demoCourses
            .filter((c) => c.is_published)
            .map((c) => ({
              id: c.id,
              title: c.title,
              description: c.description,
              cover_image: c.cover_image,
              cover_gradient: c.cover_gradient,
              modules: c.modules.length,
              lessons: c.modules.reduce((a, m) => a + m.lessons.length, 0),
            })),
        },
      ],
    });
  }

  const db = getDb()!;

  const [courses, orgs] = await Promise.all([
    db
      .select({
        id: schema.courses.id,
        orgId: schema.courses.orgId,
        slug: schema.courses.slug,
        title: schema.courses.title,
        description: schema.courses.description,
        coverImage: schema.courses.coverImage,
        coverGradient: schema.courses.coverGradient,
        contentJson: schema.courses.contentJson,
        createdAt: schema.courses.createdAt,
      })
      .from(schema.courses)
      .where(and(eq(schema.courses.isPublished, true)))
      .orderBy(desc(schema.courses.createdAt)),
    db
      .select({
        id: schema.organizations.id,
        name: schema.organizations.name,
        logoUrl: schema.organizations.logoUrl,
        primaryColor: schema.organizations.primaryColor,
        slug: schema.organizations.slug,
      })
      .from(schema.organizations)
      .where(eq(schema.organizations.status, "ACTIVE")),
  ]);

  type CourseRow = typeof courses[0];
  type ModuleShape = { lessons?: unknown[] };

  // Groupe par organisation
  const orgMap = new Map(orgs.map((o) => [o.id, o]));
  const grouped = new Map<string, { org: typeof orgs[0]; courses: CourseRow[] }>();

  for (const course of courses) {
    if (!orgMap.has(course.orgId)) continue;
    if (!grouped.has(course.orgId)) {
      grouped.set(course.orgId, { org: orgMap.get(course.orgId)!, courses: [] });
    }
    grouped.get(course.orgId)!.courses.push(course);
  }

  const result = Array.from(grouped.values()).map(({ org, courses: orgCourses }) => ({
    id: org.id,
    name: org.name,
    logo_url: org.logoUrl,
    primary_color: org.primaryColor,
    slug: org.slug,
    courses: orgCourses.map((c) => {
      const content = (c.contentJson ?? {}) as Record<string, unknown>;
      const modules: ModuleShape[] = (content.modules as ModuleShape[]) ?? [];
      return {
        id: c.id,
        // Le slug voyage avec la formation : c'est lui qui permet au
        // catalogue de pointer vers l'adresse lisible plutôt que vers
        // l'identifiant. Nul quand la formation est antérieure aux slugs.
        slug: c.slug,
        title: c.title,
        description: c.description,
        cover_image: c.coverImage,
        cover_gradient: c.coverGradient,
        category: (content.category as string) ?? undefined,
        badge_color: (content.badge_color as string) ?? undefined,
        price: (content.price as number) ?? undefined,
        currency: (content.currency as string) ?? undefined,
        modules: modules.length,
        lessons: modules.reduce((a: number, m: ModuleShape) => a + (m.lessons?.length ?? 0), 0),
      };
    }),
  }));

  return NextResponse.json({ orgs: result });
}
