import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, requireSuperAdmin } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// Catalogue des offres.
//
// GET est public : la page de tarifs l'est aussi. POST est réservé au Super
// Admin. Comme pour l'habillage de la page d'accueil, tout vit dans une
// seule ligne de `platform_settings` — un catalogue est un document, pas une
// table à normaliser.
// ============================================================

const CLE = "pricing_plans";

export async function GET() {
  if (!isDbConfigured()) return NextResponse.json({ catalogue: null });

  try {
    const [row] = await getDb()!
      .select()
      .from(schema.platformSettings)
      .where(eq(schema.platformSettings.key, CLE))
      .limit(1);

    // mysql2 peut rendre une colonne JSON sous forme de chaîne
    const brut = row ? row.value : null;
    const catalogue = typeof brut === "string" ? safeParse(brut) : brut;
    return NextResponse.json({ catalogue: catalogue ?? null });
  } catch (e) {
    console.error("plans GET error:", e);
    return NextResponse.json({ catalogue: null });
  }
}

function safeParse(v: string): unknown {
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }

  try {
    await requireSuperAdmin();
    const db = getDb()!;
    const catalogue = await req.json();

    const [existant] = await db
      .select({ key: schema.platformSettings.key })
      .from(schema.platformSettings)
      .where(eq(schema.platformSettings.key, CLE))
      .limit(1);

    if (existant) {
      await db
        .update(schema.platformSettings)
        .set({ value: catalogue, updatedAt: new Date() })
        .where(eq(schema.platformSettings.key, CLE));
    } else {
      await db.insert(schema.platformSettings).values({ key: CLE, value: catalogue });
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("plans POST error:", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Enregistrement impossible." },
      { status: 500 }
    );
  }
}
