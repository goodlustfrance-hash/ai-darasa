import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/public/contact → infos de contact publiques (DB ou défaut)
export async function GET() {
  if (!isDbConfigured()) {
    return NextResponse.json({ contact: null });
  }
  try {
    const db = getDb()!;
    const [row] = await db
      .select()
      .from(schema.platformSettings)
      .where(eq(schema.platformSettings.key, "contact_info"))
      .limit(1);
    if (!row) return NextResponse.json({ contact: null });
    return NextResponse.json({ contact: normalizeJson(row.value) });
  } catch {
    return NextResponse.json({ contact: null });
  }
}

/**
 * Selon la configuration de mysql2, une colonne JSON revient soit en objet
 * soit en chaîne. Sans cette normalisation la page contact reçoit une
 * chaîne, plante silencieusement sur `contact.emails` et retombe sur les
 * valeurs par défaut — invisible sur desktop (le localStorage masque le
 * problème) mais bien visible sur mobile.
 */
function normalizeJson(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}
