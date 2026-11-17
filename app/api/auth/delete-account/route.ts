import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { effacerEnvois } from "@/lib/db/exercices";
import { getCurrentUser, destroySession, verifyPassword } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    const me = await getCurrentUser();
    if (!me) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });

    if (me.role === "SUPER_ADMIN") {
      return NextResponse.json(
        { error: "Le compte Super Admin ne peut pas être supprimé depuis cette interface. Contactez le support." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const password = String(body.password ?? "");
    if (!password) return NextResponse.json({ error: "Mot de passe requis pour confirmer." }, { status: 400 });

    // Récupérer le hash du mot de passe (non présent dans SessionUser)
    const [userRow] = await db
      .select({ passwordHash: schema.users.passwordHash })
      .from(schema.users)
      .where(eq(schema.users.id, me.id))
      .limit(1);
    if (!userRow) return NextResponse.json({ error: "Compte introuvable." }, { status: 404 });

    // Vérifier le mot de passe
    const valid = await verifyPassword(password, userRow.passwordHash);
    if (!valid) return NextResponse.json({ error: "Mot de passe incorrect." }, { status: 401 });

    // 1. Révoquer toutes les sessions actives
    await db
      .update(schema.sessions)
      .set({ revokedAt: new Date() })
      .where(eq(schema.sessions.userId, me.id));

    // 2. Anonymiser le compte (soft delete — conserve l'historique d'audit)
    //
    // `orgId` est détaché : le compte anonymisé restait sinon listé chez son
    // ancien formateur sous le nom « Compte supprimé », et réapparaissait à
    // côté du nouveau compte quand la personne se réinscrivait.
    await db
      .update(schema.users)
      .set({
        name:         "Compte supprimé",
        email:        `deleted-${me.id}@deleted.aidarasa`,
        passwordHash: "",
        status:       "SUSPENDED",
        orgId:        null,
      })
      .where(eq(schema.users.id, me.id));

    // 3. Retirer ses inscriptions : elles ne concernent plus personne et
    //    faussaient les statistiques de progression du formateur.
    await db.delete(schema.enrollments).where(eq(schema.enrollments.userId, me.id));
    // Ses réponses aux exercices sont des écrits personnels : elles partent
    // avec le compte.
    await effacerEnvois(db, { userId: me.id });

    // 4. Effacer le cookie de session
    await destroySession();

    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("delete-account error:", e);
    return NextResponse.json({ error: "Erreur lors de la suppression." }, { status: 500 });
  }
}
