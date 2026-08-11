import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { CLE_TRADUCTION } from "@/lib/ui-translations-key";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Dictionnaire d'interface d'une langue. Public : l'interface l'est aussi.

export async function GET(req: NextRequest) {
  const lang = (req.nextUrl.searchParams.get("lang") ?? "").slice(0, 5);
  if (!/^[a-z]{2}$/.test(lang)) {
    return NextResponse.json({ dictionary: {} });
  }
  if (!isDbConfigured()) return NextResponse.json({ dictionary: {} });

  try {
    const [row] = await getDb()!
      .select()
      .from(schema.platformSettings)
      .where(eq(schema.platformSettings.key, CLE_TRADUCTION(lang)))
      .limit(1);

    const brut = row ? row.value : null;
    const dico = typeof brut === "string" ? JSON.parse(brut) : brut;
    return NextResponse.json({ dictionary: dico ?? {} });
  } catch (e) {
    console.error("ui-translations GET error:", e);
    return NextResponse.json({ dictionary: {} });
  }
}
