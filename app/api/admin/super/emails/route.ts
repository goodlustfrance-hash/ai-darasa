import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, requireSuperAdmin } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// GET /api/admin/super/emails — journal des envois.
//
// « L'organisation n'a pas reçu le mail » n'était pas une question qu'on
// pouvait trancher : il n'existait aucune trace consultable. Chaque
// tentative d'envoi laisse maintenant une ligne, et cet écran la montre.
//
// Ce que le journal prouve, et ce qu'il ne prouve pas : une ligne
// « envoyé » signifie que le serveur SMTP a pris le message en charge pour
// cette adresse — pas qu'il est arrivé dans la boîte de réception. Un
// message accepté puis classé en indésirables apparaît ici comme envoyé.
// ============================================================

const LIMITE = 200;

export async function GET() {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    await requireSuperAdmin();

    const lignes = await db
      .select({
        id: schema.auditLog.id,
        action: schema.auditLog.action,
        destinataire: schema.auditLog.targetId,
        details: schema.auditLog.metadata,
        date: schema.auditLog.createdAt,
      })
      .from(schema.auditLog)
      .where(eq(schema.auditLog.targetType, "email"))
      .orderBy(desc(schema.auditLog.createdAt))
      .limit(LIMITE);

    return NextResponse.json({
      envois: lignes.map((l) => {
        const details = (l.details ?? {}) as Record<string, unknown>;
        return {
          id: l.id,
          // "email.envoye" → "envoye"
          resultat: l.action.replace(/^email\./, ""),
          destinataire: l.destinataire ?? "—",
          sujet: typeof details.sujet === "string" ? details.sujet : "—",
          erreur: typeof details.erreur === "string" ? details.erreur : null,
          reponse: typeof details.reponse === "string" ? details.reponse : null,
          date: l.date,
        };
      }),
    });
  } catch (e) {
    if (e instanceof AuthError) {
      return NextResponse.json({ error: e.message }, { status: 401 });
    }
    console.error("emails GET error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}
