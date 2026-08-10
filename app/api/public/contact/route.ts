import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { DEFAULT_CONTACT } from "@/lib/contact-info";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/public/contact → infos de contact publiques (DB ou défaut)
export async function GET() {
  if (!isDbConfigured()) {
    return NextResponse.json({ contact: DEFAULT_CONTACT });
  }
  try {
    const db = getDb()!;
    const [row] = await db
      .select()
      .from(schema.platformSettings)
      .where(eq(schema.platformSettings.key, "contact_info"))
      .limit(1);
    if (!row) return NextResponse.json({ contact: DEFAULT_CONTACT });
    return NextResponse.json({ contact: row.value });
  } catch {
    return NextResponse.json({ contact: DEFAULT_CONTACT });
  }
}
