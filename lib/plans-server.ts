import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { CATALOGUE_DEFAUT, normaliserCatalogue, type Catalogue } from "@/lib/plans";

// Le catalogue publié, lu côté serveur. Indispensable pour valider une
// souscription : les formules sont modifiables, et un identifiant créé par
// le Super Admin n'existe pas dans le code.

const CLE = "pricing_plans";

export async function catalogueServeur(): Promise<Catalogue> {
  const db = getDb();
  if (!db) return CATALOGUE_DEFAUT;
  try {
    const [row] = await db
      .select()
      .from(schema.platformSettings)
      .where(eq(schema.platformSettings.key, CLE))
      .limit(1);
    if (!row) return CATALOGUE_DEFAUT;
    const brut = typeof row.value === "string" ? JSON.parse(row.value) : row.value;
    return normaliserCatalogue(brut);
  } catch {
    return CATALOGUE_DEFAUT;
  }
}
