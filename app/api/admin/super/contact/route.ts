import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, requireSuperAdmin } from "@/lib/auth";
import { DEFAULT_CONTACT, type ContactInfo } from "@/lib/contact-info";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET  /api/admin/super/contact  → lecture
// POST /api/admin/super/contact  → mise à jour
export async function GET() {
  if (!isDbConfigured()) {
    return NextResponse.json({ contact: DEFAULT_CONTACT });
  }
  try {
    await requireSuperAdmin();
    const db = getDb()!;
    const [row] = await db
      .select()
      .from(schema.platformSettings)
      .where(eq(schema.platformSettings.key, "contact_info"))
      .limit(1);
    return NextResponse.json({ contact: row ? row.value : DEFAULT_CONTACT });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    return NextResponse.json({ contact: DEFAULT_CONTACT });
  }
}

export async function POST(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  try {
    await requireSuperAdmin();
    const db = getDb()!;
    const contact: ContactInfo = await req.json();

    const [existing] = await db
      .select({ key: schema.platformSettings.key })
      .from(schema.platformSettings)
      .where(eq(schema.platformSettings.key, "contact_info"))
      .limit(1);

    if (existing) {
      await db
        .update(schema.platformSettings)
        .set({ value: contact, updatedAt: new Date() })
        .where(eq(schema.platformSettings.key, "contact_info"));
    } else {
      await db.insert(schema.platformSettings).values({ key: "contact_info", value: contact });
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("super/contact POST error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}
