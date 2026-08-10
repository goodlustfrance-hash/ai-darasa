import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, requireSuperAdmin } from "@/lib/auth";
import { type ContactInfo } from "@/lib/contact-info";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET  /api/admin/super/contact  → lecture
// POST /api/admin/super/contact  → mise à jour
export async function GET() {
  if (!isDbConfigured()) {
    return NextResponse.json({ contact: null }); // client utilise localStorage
  }
  try {
    await requireSuperAdmin();
    const db = getDb()!;
    const [row] = await db
      .select()
      .from(schema.platformSettings)
      .where(eq(schema.platformSettings.key, "contact_info"))
      .limit(1);
    // mysql2 peut renvoyer une colonne JSON sous forme de chaîne
    const value = row ? row.value : null;
    const contact =
      typeof value === "string" ? (safeParse(value) as unknown) : value;
    return NextResponse.json({ contact });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    return NextResponse.json({ contact: null });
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

    // Route réservée au Super Admin : on remonte l'erreur réelle plutôt
    // qu'un « Erreur serveur » opaque, seul moyen de diagnostiquer sans
    // accès aux journaux Vercel.
    const raw = e instanceof Error ? e.message : String(e);
    const hint = /doesn't exist|no such table|ER_NO_SUCH_TABLE|Unknown table/i.test(raw)
      ? " — la table platform_settings est absente : lancez `npm run db:push` pour mettre la base à jour."
      : /Unknown column/i.test(raw)
        ? " — colonne manquante : lancez `npm run db:push` pour mettre la base à jour."
        : "";

    return NextResponse.json({ error: `${raw}${hint}` }, { status: 500 });
  }
}
