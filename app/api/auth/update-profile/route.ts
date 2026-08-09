import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    const me = await getCurrentUser();
    if (!me) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });

    const body = await req.json();
    const name  = String(body.name  ?? "").trim().slice(0, 120);
    const email = String(body.email ?? "").trim().toLowerCase().slice(0, 200);

    if (!name) return NextResponse.json({ error: "Le nom est obligatoire." }, { status: 400 });
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return NextResponse.json({ error: "Adresse email invalide." }, { status: 400 });
    }

    // Vérifier que le nouvel email n'est pas déjà pris par un autre compte
    if (email !== me.email) {
      const [clash] = await db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(eq(schema.users.email, email))
        .limit(1);
      if (clash) {
        return NextResponse.json({ error: "Cette adresse email est déjà utilisée par un autre compte." }, { status: 409 });
      }
    }

    await db
      .update(schema.users)
      .set({ name, email })
      .where(eq(schema.users.id, me.id));

    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("update-profile error:", e);
    return NextResponse.json({ error: "Erreur lors de la mise à jour." }, { status: 500 });
  }
}
