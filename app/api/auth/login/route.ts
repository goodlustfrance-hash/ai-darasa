import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import {
  audit,
  createSession,
  isLocked,
  registerFailedLogin,
  registerSuccessfulLogin,
  verifyPassword,
} from "@/lib/auth";

export const runtime = "nodejs";

// ============================================================
// POST /api/auth/login
// Refuse toute connexion tant que le compte n'est pas validé.
// ============================================================

const GENERIC_ERROR = "Email ou mot de passe incorrect.";

export async function POST(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json(
      { error: "Base de données non configurée. Renseignez DATABASE_URL dans .env." },
      { status: 503 }
    );
  }
  const db = getDb()!;

  try {
    const body = await req.json();
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    if (!email || !password) {
      return NextResponse.json({ error: GENERIC_ERROR }, { status: 401 });
    }

    const [user] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, email))
      .limit(1);

    // Message identique compte inexistant / mot de passe faux : pas d'énumération
    if (!user) {
      return NextResponse.json({ error: GENERIC_ERROR }, { status: 401 });
    }

    if (isLocked(user)) {
      return NextResponse.json(
        { error: "Compte temporairement verrouillé après plusieurs échecs. Réessayez dans quelques minutes." },
        { status: 429 }
      );
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      await registerFailedLogin(user);
      return NextResponse.json({ error: GENERIC_ERROR }, { status: 401 });
    }

    if (user.status === "PENDING") {
      return NextResponse.json(
        {
          error:
            user.role === "PRO_ADMIN"
              ? "Votre compte attend la validation du Super Admin."
              : "Votre compte attend la validation de votre formateur.",
          pending: true,
        },
        { status: 403 }
      );
    }
    if (user.status === "REJECTED") {
      return NextResponse.json(
        { error: `Demande refusée${user.rejectionReason ? ` : ${user.rejectionReason}` : "."}` },
        { status: 403 }
      );
    }
    if (user.status === "SUSPENDED") {
      return NextResponse.json({ error: "Ce compte est suspendu." }, { status: 403 });
    }

    await registerSuccessfulLogin(user.id);
    await createSession(user.id);
    await audit(user.id, "user.login", "user", user.id);

    return NextResponse.json({
      ok: true,
      user: { id: user.id, name: user.name, role: user.role, orgId: user.orgId },
      redirect:
        user.role === "SUPER_ADMIN"
          ? "/admin-super"
          : user.role === "PRO_ADMIN"
            ? "/admin-pro"
            : "/student",
    });
  } catch (e) {
    console.error("login error:", e);
    return NextResponse.json({ error: "Erreur lors de la connexion." }, { status: 500 });
  }
}
