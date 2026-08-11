import { NextResponse } from "next/server";
import { demoCourses } from "@/lib/demo-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: { courseId: string } }
) {
  const { courseId } = params;

  // Essayer d'abord la base de données si configurée
  if (process.env.DATABASE_URL) {
    try {
      const { getDb, schema } = await import("@/lib/db");
      const { eq } = await import("drizzle-orm");
      const db = getDb();
      if (db) {
        const rows = await db
          .select()
          .from(schema.courses)
          .where(eq(schema.courses.id, courseId))
          .limit(1);
        if (rows[0]) {
          const row = rows[0];
          const content = (row.contentJson ?? {}) as Record<string, unknown>;

          // Marque de l'organisation : c'est elle qui doit apparaître sur la
          // fiche PDF quand l'Admin PRO a déposé son logo.
          let brand: {
            name: string;
            logoUrl: string | null;
            primaryColor: string | null;
            secondaryColor: string | null;
          } | null = null;
          if (row.orgId) {
            try {
              const orgRows = await db
                .select({
                  name: schema.organizations.name,
                  logoUrl: schema.organizations.logoUrl,
                  primaryColor: schema.organizations.primaryColor,
                  secondaryColor: schema.organizations.secondaryColor,
                })
                .from(schema.organizations)
                .where(eq(schema.organizations.id, row.orgId))
                .limit(1);
              if (orgRows[0]) {
                brand = {
                  name: orgRows[0].name,
                  logoUrl: orgRows[0].logoUrl ?? null,
                  primaryColor: orgRows[0].primaryColor ?? null,
                  secondaryColor: orgRows[0].secondaryColor ?? null,
                };
              }
            } catch {
              // La fiche reste générable avec le logo du site
            }
          }

          return NextResponse.json({
            brand,
            course: {
              id: row.id,
              org_id: row.orgId,
              title: row.title,
              description: row.description,
              cover_image: row.coverImage,
              cover_gradient: row.coverGradient,
              is_published: row.isPublished,
              created_at: row.createdAt,
              modules: (content.modules as unknown[]) ?? [],
              objectives: (content.objectives as string[]) ?? [],
              price: (content.price as number) ?? undefined,
              currency: (content.currency as string) ?? undefined,
            },
          });
        }
      }
    } catch {
      // DB inaccessible — repli sur les données de démo ci-dessous
    }
  }

  // Mode démo : données statiques
  const course = demoCourses.find((c) => c.id === courseId);
  if (!course) return NextResponse.json({ error: "Cours introuvable." }, { status: 404 });
  return NextResponse.json({ course });
}
