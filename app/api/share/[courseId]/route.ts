import { NextResponse } from "next/server";
import { demoCourses } from "@/lib/demo-data";
import { stripeConfigured } from "@/lib/stripe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Réduit les modules à leur sommaire : titres, nombre de blocs et nombre de
 * questions. Aucun texte de leçon, aucune bonne réponse de quiz — c'est ce
 * que le visiteur paie pour obtenir.
 */
function sommaire(modules: unknown): unknown[] {
  if (!Array.isArray(modules)) return [];
  return modules.map((m, mi) => {
    const mod = (m ?? {}) as Record<string, unknown>;
    const lecons = Array.isArray(mod.lessons) ? mod.lessons : [];
    return {
      id: typeof mod.id === "string" ? mod.id : `m-${mi}`,
      title: typeof mod.title === "string" ? mod.title : "",
      order: mi,
      lessons: lecons.map((l, li) => {
        const lecon = (l ?? {}) as Record<string, unknown>;
        const blocs = Array.isArray(lecon.blocks) ? lecon.blocks : [];
        return {
          id: typeof lecon.id === "string" ? lecon.id : `l-${mi}-${li}`,
          title: typeof lecon.title === "string" ? lecon.title : "",
          order: li,
          blocks_count: blocs.length,
          quiz_count: blocs.filter(
            (b) => (b as Record<string, unknown>)?.type === "quiz"
          ).length,
        };
      }),
    };
  });
}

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
        if (rows[0] && !rows[0].contentJson?._trashAt) {
          const row = rows[0];
          const content = (row.contentJson ?? {}) as Record<string, unknown>;

          // Marque de l'organisation : c'est elle qui doit apparaître sur la
          // fiche PDF quand l'Admin PRO a déposé son logo.
          let brand: {
            name: string;
            slug: string | null;
            logoUrl: string | null;
            primaryColor: string | null;
            secondaryColor: string | null;
          } | null = null;
          if (row.orgId) {
            try {
              const orgRows = await db
                .select({
                  name: schema.organizations.name,
                  // Le visiteur ne peut pas deviner quel organisme indiquer à
                  // l'inscription : le code voyage avec la fiche.
                  slug: schema.organizations.slug,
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
                  slug: orgRows[0].slug ?? null,
                  logoUrl: orgRows[0].logoUrl ?? null,
                  primaryColor: orgRows[0].primaryColor ?? null,
                  secondaryColor: orgRows[0].secondaryColor ?? null,
                };
              }
            } catch {
              // La fiche reste générable avec le logo du site
            }
          }

          let stripeEnabled = false;
          if (row.isPublished && stripeConfigured() && process.env.STRIPE_CONNECT_WEBHOOK_SECRET) {
            const [account] = await db.select({ orgId: schema.stripeAccounts.orgId }).from(schema.stripeAccounts).where(eq(schema.stripeAccounts.orgId, row.orgId)).limit(1);
            stripeEnabled = Boolean(account);
          }
          return NextResponse.json({
            stripeEnabled,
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
              // Le niveau attendu : il aide le visiteur à décider AVANT de
              // demander l'accès, ce qui est tout l'objet de cette fiche.
              level: row.level ?? null,
              // Le sommaire seul, jamais le contenu : cette route est
              // publique. Elle renvoyait les leçons entières — texte, blocs,
              // quiz avec leurs bonnes réponses — si bien qu'un visiteur
              // pouvait lire et exporter toute la formation sans s'inscrire.
              modules: sommaire(content.modules),
              // Les objectifs vivent dans leur propre colonne, pas dans le
              // JSON du cours : la fiche n'en affichait donc jamais aucun.
              objectives: row.objectives ?? [],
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
  // Même réduction qu'en base : la fiche attend partout la même forme.
  return NextResponse.json({ course: { ...course, modules: sommaire(course.modules) } });
}
