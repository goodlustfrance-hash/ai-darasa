import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, requireSuperAdmin } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// Réglages de la page d'accueil (habillage du héros, sections visibles).
//
// GET est public : la page d'accueil l'est aussi, et ces réglages ne
// contiennent que de la présentation. POST est réservé au Super Admin.
//
// Ils ne vivaient que dans le localStorage : l'image et les couleurs
// choisies n'étaient visibles que dans le navigateur qui les avait
// enregistrées — donc par personne d'autre que leur auteur.
// ============================================================

const CLE = "homepage_settings";

export async function GET() {
  if (!isDbConfigured()) return NextResponse.json({ settings: null });

  try {
    const [row] = await getDb()!
      .select()
      .from(schema.platformSettings)
      .where(eq(schema.platformSettings.key, CLE))
      .limit(1);

    // mysql2 peut rendre une colonne JSON sous forme de chaîne
    const brut = row ? row.value : null;
    const settings = typeof brut === "string" ? safeParse(brut) : brut;
    return NextResponse.json({ settings: settings ?? null });
  } catch (e) {
    console.error("homepage GET error:", e);
    return NextResponse.json({ settings: null });
  }
}

function safeParse(value: string): unknown {
  try {
    return JSON.parse(value);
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
    const settings = await req.json();

    const [existant] = await db
      .select({ key: schema.platformSettings.key })
      .from(schema.platformSettings)
      .where(eq(schema.platformSettings.key, CLE))
      .limit(1);

    if (existant) {
      await db
        .update(schema.platformSettings)
        .set({ value: settings, updatedAt: new Date() })
        .where(eq(schema.platformSettings.key, CLE));
    } else {
      await db.insert(schema.platformSettings).values({ key: CLE, value: settings });
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("homepage POST error:", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Enregistrement impossible." },
      { status: 500 }
    );
  }
}
