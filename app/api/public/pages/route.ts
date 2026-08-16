import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, requireSuperAdmin } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// Blocs libres des pages publiques.
//
// Ils n'étaient enregistrés que dans le stockage local du navigateur. Le
// Super Admin composait donc ses blocs, les voyait apparaître — et il était
// le SEUL au monde à les voir. Aucun visiteur n'a jamais rien reçu, sur la
// page d'accueil comme sur « À propos », la FAQ, les CGU et la
// confidentialité.
//
// Tout vit maintenant dans une seule ligne de `platform_settings`, sous la
// forme { slug: page }. Comme pour le catalogue des tarifs : un ensemble de
// documents n'a pas à devenir une table.
//
// GET est public — les pages le sont. POST est réservé au Super Admin et
// n'écrit qu'une page à la fois, pour que deux onglets ouverts en parallèle
// ne s'écrasent pas l'un l'autre.
// ============================================================

const CLE = "site_pages";

type Pages = Record<string, unknown>;

async function lire(): Promise<Pages> {
  const [row] = await getDb()!
    .select()
    .from(schema.platformSettings)
    .where(eq(schema.platformSettings.key, CLE))
    .limit(1);
  if (!row) return {};
  // mysql2 peut rendre une colonne JSON sous forme de chaîne.
  const brut = typeof row.value === "string" ? safeParse(row.value) : row.value;
  return (brut && typeof brut === "object" ? (brut as Pages) : {});
}

function safeParse(v: string): unknown {
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
}

export async function GET() {
  if (!isDbConfigured()) return NextResponse.json({ pages: {} });
  try {
    return NextResponse.json({ pages: await lire() });
  } catch (e) {
    console.error("pages GET error:", e);
    return NextResponse.json({ pages: {} });
  }
}

export async function POST(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }

  try {
    await requireSuperAdmin();
    const db = getDb()!;

    const page = (await req.json()) as { slug?: unknown };
    const slug = typeof page.slug === "string" ? page.slug.trim() : "";
    if (!slug || slug.length > 100) {
      return NextResponse.json({ error: "Identifiant de page invalide." }, { status: 400 });
    }

    // Relecture puis fusion : on ne remplace que la page visée. Écrire tout
    // l'ensemble depuis le navigateur ferait perdre les pages modifiées
    // entre-temps depuis un autre poste.
    const toutes = await lire();
    toutes[slug] = page;

    const [existant] = await db
      .select({ key: schema.platformSettings.key })
      .from(schema.platformSettings)
      .where(eq(schema.platformSettings.key, CLE))
      .limit(1);

    if (existant) {
      await db
        .update(schema.platformSettings)
        .set({ value: toutes, updatedAt: new Date() })
        .where(eq(schema.platformSettings.key, CLE));
    } else {
      await db.insert(schema.platformSettings).values({ key: CLE, value: toutes });
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("pages POST error:", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Enregistrement impossible." },
      { status: 500 }
    );
  }
}
