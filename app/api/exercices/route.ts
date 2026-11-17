import { NextRequest, NextResponse } from "next/server";
import { and, asc, desc, eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, requireUser } from "@/lib/auth";
import { accesAuCours, ligneVersCours } from "@/lib/db/acces-cours";
import { TableExercicesAbsente, garantirTableExercices, ligneVersEnvoi } from "@/lib/db/exercices";
import { emailExerciceRendu } from "@/lib/email";
import { REPONSE_MIN, exercicesDuCours, nettoyerReponse, suiteAttendue } from "@/lib/exercices";
import { destinatairesOrg } from "@/lib/org-contacts";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// /api/exercices — les réponses d'un apprenant à ses exercices.
//
// GET  ?course_id=…   ses envois pour une formation, corrections comprises
// POST { course_id, block_id, reponse }   il rend — ou corrige — une réponse
//
// L'apprenant n'écrit que SES réponses, sur une formation à laquelle il a
// accès, et sur un bloc qui est réellement un exercice de cette formation :
// la consigne enregistrée est relue dans le cours, jamais reçue du
// navigateur.
// ============================================================

function erreur(e: unknown) {
  if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
  if (e instanceof TableExercicesAbsente) {
    console.error("exercices :", e.cause);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
  console.error("exercices error:", e);
  return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
}

export async function GET(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    const me = await requireUser();

    // Un formateur qui relit sa formation passe par le même lecteur : il n'a
    // rien à envoyer, et le lecteur lui montre l'exercice tel que
    // l'apprenant le verra.
    if (me.role !== "STUDENT") return NextResponse.json({ role: "formateur", envois: [] });

    const courseId = req.nextUrl.searchParams.get("course_id") ?? "";
    if (!courseId) return NextResponse.json({ error: "Formation manquante." }, { status: 400 });

    await garantirTableExercices(db);
    const lignes = await db
      .select()
      .from(schema.exerciseSubmissions)
      .where(
        and(
          eq(schema.exerciseSubmissions.userId, me.id),
          eq(schema.exerciseSubmissions.courseId, courseId)
        )
      )
      .orderBy(asc(schema.exerciseSubmissions.attempt));

    return NextResponse.json({ role: "apprenant", envois: lignes.map(ligneVersEnvoi) });
  } catch (e) {
    return erreur(e);
  }
}

export async function POST(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    const me = await requireUser();
    if (me.role !== "STUDENT") {
      return NextResponse.json(
        { error: "Seuls les apprenants envoient une réponse à un exercice." },
        { status: 403 }
      );
    }

    // Vingt envois en dix minutes : assez pour reprendre une réponse plusieurs
    // fois, pas assez pour inonder la boîte d'un formateur.
    if (!rateLimit(`exercice:${me.id}`, 20, 10 * 60 * 1000)) {
      return NextResponse.json(
        { error: "Trop d'envois à la suite. Réessayez dans quelques minutes." },
        { status: 429 }
      );
    }

    const body = (await req.json()) as Record<string, unknown>;
    const courseId = typeof body.course_id === "string" ? body.course_id : "";
    const blockId = typeof body.block_id === "string" ? body.block_id : "";
    const reponse = nettoyerReponse(body.reponse);

    if (!courseId || !blockId) {
      return NextResponse.json({ error: "Exercice manquant." }, { status: 400 });
    }
    if (reponse.length < REPONSE_MIN) {
      return NextResponse.json({ error: "Écrivez votre réponse avant de l'envoyer." }, { status: 400 });
    }

    const [ligneCours] = await db
      .select()
      .from(schema.courses)
      .where(eq(schema.courses.id, courseId))
      .limit(1);
    if (!ligneCours) return NextResponse.json({ error: "Formation introuvable." }, { status: 404 });

    const acces = await accesAuCours(me, ligneCours);
    if (!acces.ok) return NextResponse.json({ error: acces.message }, { status: acces.statut });

    const exercice = exercicesDuCours(ligneVersCours(ligneCours)).find((x) => x.blockId === blockId);
    if (!exercice) {
      return NextResponse.json(
        { error: "Cet exercice n'existe plus dans la leçon. Rechargez la page." },
        { status: 404 }
      );
    }

    await garantirTableExercices(db);
    const [dernier] = await db
      .select()
      .from(schema.exerciseSubmissions)
      .where(
        and(
          eq(schema.exerciseSubmissions.userId, me.id),
          eq(schema.exerciseSubmissions.courseId, courseId),
          eq(schema.exerciseSubmissions.blockId, blockId)
        )
      )
      .orderBy(desc(schema.exerciseSubmissions.attempt))
      .limit(1);

    const suite = suiteAttendue(dernier ? { statut: dernier.status } : null);
    if (suite === "termine") {
      return NextResponse.json(
        { error: "Votre formateur a déjà validé cet exercice." },
        { status: 409 }
      );
    }

    const maintenant = new Date();

    // Pas encore lue : l'apprenant corrige sa réponse sur place. Aucun
    // courriel ne repart — le formateur a déjà été prévenu de cet exercice,
    // et il lira la dernière version.
    if (suite === "modifier" && dernier) {
      await db
        .update(schema.exerciseSubmissions)
        .set({
          answer: reponse,
          prompt: exercice.consigne,
          lessonTitle: exercice.lessonTitle,
          updatedAt: maintenant,
        })
        .where(eq(schema.exerciseSubmissions.id, dernier.id));

      return NextResponse.json({
        ok: true,
        envoi: ligneVersEnvoi({
          ...dernier,
          answer: reponse,
          prompt: exercice.consigne,
          lessonTitle: exercice.lessonTitle,
          updatedAt: maintenant,
        }),
      });
    }

    const nouvelle = {
      id: crypto.randomUUID(),
      orgId: ligneCours.orgId,
      courseId,
      lessonId: exercice.lessonId,
      blockId,
      userId: me.id,
      attempt: (dernier?.attempt ?? 0) + 1,
      lessonTitle: exercice.lessonTitle,
      prompt: exercice.consigne,
      answer: reponse,
      status: "SUBMITTED" as const,
      feedback: null,
      reviewedBy: null,
      reviewedAt: null,
      createdAt: maintenant,
      updatedAt: maintenant,
    };
    await db.insert(schema.exerciseSubmissions).values(nouvelle);

    // Le courriel ne conditionne pas l'envoi : la réponse est enregistrée et
    // figure dans « Exercices à corriger », que le message parte ou non.
    try {
      const contacts = await destinatairesOrg(db, ligneCours.orgId);
      await emailExerciceRendu({
        to: contacts.emails,
        studentName: me.name || me.email,
        courseTitle: ligneCours.title,
        lessonTitle: exercice.lessonTitle,
        answer: reponse,
        attempt: nouvelle.attempt,
      });
    } catch (err) {
      console.error("[EMAIL] Échec de la notification d'exercice rendu", err);
    }

    return NextResponse.json({ ok: true, envoi: ligneVersEnvoi(nouvelle) });
  } catch (e) {
    return erreur(e);
  }
}
