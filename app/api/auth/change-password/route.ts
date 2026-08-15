import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, hashPassword, requireUser, validatePassword, verifyPassword } from "@/lib/auth";
import { motDePasseCompromis } from "@/lib/motdepasse-compromis";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// POST /api/auth/change-password
// Body: { current_password, new_password }
// ============================================================

export async function POST(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    const me = await requireUser();
    const body = await req.json();
    const currentPwd = String(body.current_password ?? "").trim();
    const newPwd = String(body.new_password ?? "").trim();

    if (!currentPwd || !newPwd) {
      return NextResponse.json({ error: "Les deux champs sont requis." }, { status: 400 });
    }

    const validationError = validatePassword(newPwd, [me.email, me.name]);
    if (validationError) {
      return NextResponse.json({ error: validationError }, { status: 400 });
    }

    // Même exigence qu'à l'inscription : changer de mot de passe pour un
    // autre déjà présent dans les fuites n'améliore rien.
    if (await motDePasseCompromis(newPwd)) {
      return NextResponse.json(
        {
          error:
            "Ce mot de passe figure dans des fuites de données connues. Choisissez-en un autre.",
        },
        { status: 400 }
      );
    }

    const [user] = await db
      .select({ id: schema.users.id, passwordHash: schema.users.passwordHash })
      .from(schema.users)
      .where(eq(schema.users.id, me.id))
      .limit(1);

    if (!user) {
      return NextResponse.json({ error: "Utilisateur introuvable." }, { status: 404 });
    }

    const valid = await verifyPassword(currentPwd, user.passwordHash ?? "");
    if (!valid) {
      return NextResponse.json({ error: "Mot de passe actuel incorrect." }, { status: 400 });
    }

    const newHash = await hashPassword(newPwd);
    await db
      .update(schema.users)
      .set({ passwordHash: newHash })
      .where(eq(schema.users.id, me.id));

    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof AuthError) {
      return NextResponse.json({ error: e.message }, { status: 401 });
    }
    console.error("change-password error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}
