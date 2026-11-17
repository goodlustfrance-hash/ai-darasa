import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, audit, requireProAdmin } from "@/lib/auth";
import { TableExercicesAbsente, garantirTableExercices, ligneVersEnvoi } from "@/lib/db/exercices";
import { emailExerciceCorrige } from "@/lib/email";
import { nettoyerReponse } from "@/lib/exercices";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// PATCH /api/admin/exercices/[id]
// Body : { statut: "VALIDATED" | "TO_REVISE", correction?: string }
//
// Le formateur valide une réponse, ou demande à l'apprenant de la reprendre.
// Sa correction part avec — et un courriel prévient l'apprenant, qui la
// retrouve sous l'exercice, dans la leçon.
//
// L'organisation est vérifiée sur la RÉPONSE elle-même : sans cela, un Admin
// PRO pourrait corriger — donc lire — les réponses d'un autre organisme en
// devinant un identifiant.
// ============================================================

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    const me = await requireProAdmin();
    const body = (await req.json()) as Record<string, unknown>;

    const statut = body.statut === "VALIDATED" || body.statut === "TO_REVISE" ? body.statut : null;
    if (!statut) return NextResponse.json({ error: "Décision manquante." }, { status: 400 });

    const correction = nettoyerReponse(body.correction);
    // Demander une reprise sans dire quoi reprendre laisse l'apprenant devant
    // sa propre réponse, sans savoir ce qui ne va pas.
    if (statut === "TO_REVISE" && !correction) {
      return NextResponse.json(
        { error: "Indiquez à l'apprenant ce qu'il doit reprendre." },
        { status: 400 }
      );
    }

    await garantirTableExercices(db);
    const t = schema.exerciseSubmissions;
    const [ligne] = await db.select().from(t).where(eq(t.id, params.id)).limit(1);

    // 404 dans les deux cas : on ne confirme pas qu'une réponse existe chez
    // un autre organisme.
    if (!ligne || (me.role !== "SUPER_ADMIN" && ligne.orgId !== me.orgId)) {
      return NextResponse.json({ error: "Réponse introuvable." }, { status: 404 });
    }

    const maintenant = new Date();
    const patch = {
      status: statut as "VALIDATED" | "TO_REVISE",
      feedback: correction || null,
      reviewedBy: me.id,
      reviewedAt: maintenant,
    };
    await db.update(t).set(patch).where(eq(t.id, ligne.id));
    await audit(me.id, "exercice.corrige", "exercise_submission", ligne.id, { statut });

    try {
      const [[apprenant], [cours]] = await Promise.all([
        db
          .select({ email: schema.users.email, name: schema.users.name, status: schema.users.status })
          .from(schema.users)
          .where(eq(schema.users.id, ligne.userId))
          .limit(1),
        db
          .select({ title: schema.courses.title })
          .from(schema.courses)
          .where(eq(schema.courses.id, ligne.courseId))
          .limit(1),
      ]);
      // Un compte supprimé garde une adresse factice : rien à lui écrire.
      if (apprenant && apprenant.status === "ACTIVE") {
        await emailExerciceCorrige({
          to: apprenant.email,
          name: apprenant.name || apprenant.email,
          courseId: ligne.courseId,
          courseTitle: cours?.title ?? "votre formation",
          lessonTitle: ligne.lessonTitle,
          valide: statut === "VALIDATED",
          feedback: correction,
        });
      }
    } catch (err) {
      console.error("[EMAIL] Échec de la notification de correction", err);
    }

    return NextResponse.json({ ok: true, envoi: ligneVersEnvoi({ ...ligne, ...patch }) });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    if (e instanceof TableExercicesAbsente) {
      console.error("admin/exercices :", e.cause);
      return NextResponse.json({ error: e.message }, { status: 500 });
    }
    console.error("admin/exercices PATCH error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}
