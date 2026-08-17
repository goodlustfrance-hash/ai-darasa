import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { slugUnique, versSlug } from "@/lib/slug";

// ============================================================
// Adresse publique d'une formation.
//
// Un seul endroit sait traduire un couple de slugs en formation, et une
// formation en adresse. Les deux sens vivent ici parce qu'ils doivent
// rester d'accord : dès qu'ils divergent, on obtient des liens qui mènent
// à une page « introuvable » sur des formations bien présentes.
// ============================================================

export interface FormationPublique {
  id: string;
  titre: string;
  description: string;
  couverture: string | null;
  slug: string | null;
  objectifs: string[];
  publiee: boolean;
  misAJour: Date | null;
  creeLe: Date | null;
  orgId: string;
  organisme: string | null;
  organismeSlug: string | null;
}

// `cheminFormation` vit dans `lib/slug.ts`, qui ne dépend de rien : le
// catalogue et le tableau de bord en ont besoin CÔTÉ NAVIGATEUR, où ce
// module-ci — marqué `server-only` — ne peut pas être importé. Il est
// réexporté ici pour que le code serveur n'ait qu'un seul endroit à viser.
export { cheminFormation } from "@/lib/slug";

const CHAMPS = {
  id: schema.courses.id,
  titre: schema.courses.title,
  description: schema.courses.description,
  // Rendus côté serveur dans l'en-tête de la fiche : le corps de la page est
  // monté par le navigateur, donc invisible pour un robot qui n'exécute pas
  // le script. Sans eux, la page ne présentait aucun texte au moment où elle
  // est lue.
  objectifs: schema.courses.objectives,
  couverture: schema.courses.coverImage,
  slug: schema.courses.slug,
  publiee: schema.courses.isPublished,
  misAJour: schema.courses.updatedAt,
  creeLe: schema.courses.createdAt,
  orgId: schema.courses.orgId,
  organisme: schema.organizations.name,
  organismeSlug: schema.organizations.slug,
} as const;

/** Formation désignée par les deux segments de son adresse publique. */
export async function formationParSlugs(
  organismeSlug: string,
  formationSlug: string
): Promise<FormationPublique | null> {
  if (!isDbConfigured()) return null;
  try {
    const db = getDb();
    if (!db) return null;
    const [ligne] = await db
      .select(CHAMPS)
      .from(schema.courses)
      .innerJoin(schema.organizations, eq(schema.courses.orgId, schema.organizations.id))
      .where(
        and(
          eq(schema.organizations.slug, organismeSlug),
          eq(schema.courses.slug, formationSlug)
        )
      )
      .limit(1);
    return ligne ?? null;
  } catch {
    return null;
  }
}

/** Formation désignée par son identifiant — l'ancienne adresse. */
export async function formationParId(id: string): Promise<FormationPublique | null> {
  if (!isDbConfigured()) return null;
  try {
    const db = getDb();
    if (!db) return null;
    const [ligne] = await db
      .select(CHAMPS)
      .from(schema.courses)
      .leftJoin(schema.organizations, eq(schema.courses.orgId, schema.organizations.id))
      .where(eq(schema.courses.id, id))
      .limit(1);
    return ligne ?? null;
  } catch {
    return null;
  }
}

/**
 * Slug à attribuer à une formation, unique au sein de son organisation.
 *
 * `exclure` est l'identifiant de la formation elle-même lors d'une mise à
 * jour : sans lui, une formation entrerait en conflit avec son propre slug
 * et se verrait suffixer « -2 » à chaque enregistrement.
 */
export async function slugPourFormation(
  orgId: string,
  titre: string,
  exclure?: string
): Promise<string | null> {
  const souhaite = versSlug(titre);
  if (!souhaite) return null;

  const db = getDb();
  if (!db) return souhaite;

  try {
    const voisines = await db
      .select({ id: schema.courses.id, slug: schema.courses.slug })
      .from(schema.courses)
      .where(eq(schema.courses.orgId, orgId));

    const pris = voisines
      .filter((v) => v.id !== exclure && v.slug)
      .map((v) => v.slug as string);

    return slugUnique(souhaite, pris);
  } catch {
    return souhaite;
  }
}
