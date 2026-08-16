import type { MetadataRoute } from "next";
import { desc, eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { SITE_URL } from "@/lib/seo";
import { cheminFormation } from "@/lib/lien-formation";

// ============================================================
// /sitemap.xml
//
// Le plan du site n'existait pas. Google finit par trouver ce qui est
// maillé depuis l'accueil, mais chaque fiche de formation vivait au bout
// d'un lien posé dans une page rendue par le navigateur : rien ne garantit
// qu'un robot les découvre, ni qu'il repasse quand une formation change.
//
// Recalculé toutes les heures : une formation publiée entre dans le plan
// sans attendre le prochain déploiement.
// ============================================================

export const revalidate = 3600;

/** Pages fixes, avec leur importance relative les unes par rapport aux autres. */
const PAGES: { chemin: string; priorite: number; frequence: MetadataRoute.Sitemap[number]["changeFrequency"] }[] = [
  { chemin: "/",            priorite: 1.0,  frequence: "weekly"  },
  { chemin: "/formations",  priorite: 0.9,  frequence: "daily"   },
  { chemin: "/tarifs",      priorite: 0.8,  frequence: "monthly" },
  { chemin: "/about",       priorite: 0.5,  frequence: "monthly" },
  { chemin: "/contact",     priorite: 0.5,  frequence: "monthly" },
  { chemin: "/faq",         priorite: 0.6,  frequence: "monthly" },
  { chemin: "/register",    priorite: 0.7,  frequence: "monthly" },
  { chemin: "/terms",       priorite: 0.2,  frequence: "yearly"  },
  { chemin: "/privacy",     priorite: 0.2,  frequence: "yearly"  },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const maintenant = new Date();

  const fixes: MetadataRoute.Sitemap = PAGES.map((p) => ({
    url: `${SITE_URL}${p.chemin}`,
    lastModified: maintenant,
    changeFrequency: p.frequence,
    priority: p.priorite,
  }));

  // Une base indisponible ne doit pas faire échouer la construction : mieux
  // vaut un plan réduit aux pages fixes qu'un déploiement bloqué.
  if (!isDbConfigured()) return fixes;

  try {
    const db = getDb();
    if (!db) return fixes;

    const formations = await db
      .select({
        id: schema.courses.id,
        slug: schema.courses.slug,
        organismeSlug: schema.organizations.slug,
        updatedAt: schema.courses.updatedAt,
      })
      .from(schema.courses)
      .leftJoin(schema.organizations, eq(schema.courses.orgId, schema.organizations.id))
      .where(eq(schema.courses.isPublished, true))
      .orderBy(desc(schema.courses.updatedAt))
      .limit(5000);

    return [
      ...fixes,
      ...formations.map((f) => ({
        // L'adresse lisible quand elle existe, l'identifiant sinon —
        // `cheminFormation` tranche, et c'est la même règle partout.
        url: `${SITE_URL}${cheminFormation(f)}`,
        lastModified: f.updatedAt ?? maintenant,
        changeFrequency: "weekly" as const,
        priority: 0.7,
      })),
    ];
  } catch {
    return fixes;
  }
}
