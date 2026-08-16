import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { catalogueServeur } from "@/lib/plans-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// GET /api/public/lifetime-seats — licences à vie encore disponibles.
//
// Le décompte est CALCULÉ, jamais saisi : le Super Admin fixe le nombre de
// places mises en vente dans le catalogue, et la page publique en soustrait
// les licences réellement actives. Un « plus que 42 places » figé dans le
// code serait une allégation invérifiable sur une page commerciale — le
// genre d'affirmation qui vaut une mise en demeure de la DGCCRF.
//
// Sans nombre de places défini, la route répond `total: null` et la page
// n'affiche aucun compteur. C'est le comportement par défaut : on ne
// prétend rien tant que le chiffre n'existe pas.
//
// Route publique et anonyme : elle ne divulgue qu'un agrégat, jamais
// l'identité des acheteurs.
// ============================================================

export async function GET() {
  const vide = NextResponse.json({ total: null, vendues: 0, restantes: null });
  if (!isDbConfigured()) return vide;

  try {
    const catalogue = await catalogueServeur();
    const total = catalogue.lifetime.places;
    if (!catalogue.lifetime.actif || typeof total !== "number" || total <= 0) return vide;

    const lignes = await getDb()!
      .select({ id: schema.subscriptions.id })
      .from(schema.subscriptions)
      .where(
        and(
          eq(schema.subscriptions.period, "lifetime"),
          // Seules les licences payées comptent : une souscription en
          // attente de virement peut ne jamais aboutir, et retirer une
          // place pour rien fabriquerait une rareté qui n'existe pas.
          eq(schema.subscriptions.status, "ACTIVE")
        )
      );

    const vendues = lignes.length;
    return NextResponse.json({
      total,
      vendues,
      restantes: Math.max(0, total - vendues),
    });
  } catch (e) {
    console.error("lifetime-seats error:", e);
    // En cas de panne, on n'affiche pas de compteur plutôt qu'un chiffre faux.
    return vide;
  }
}
