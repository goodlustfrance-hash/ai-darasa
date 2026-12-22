import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, requireUser } from "@/lib/auth";
import { lirePosition, noterPosition } from "@/lib/db/reprise";
import { lireReprise } from "@/lib/reprise";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// GET  /api/enrollments/progression?course_id=…   l'étudiant relit le sien
// POST /api/enrollments/progression               il l'enregistre
//
// L'étudiant enregistre son propre avancement.
//
// Jusqu'ici la progression ne vivait que dans le navigateur de l'étudiant :
// `progress_percentage` était mis à 0 à l'inscription et n'était plus jamais
// touché. Le formateur voyait donc « 0 % » pour quelqu'un qui avait terminé
// la formation, et les résultats de quiz n'étaient enregistrés nulle part —
// la fonction qui devait les remonter existait dans le lecteur, mais
// personne ne l'écoutait.
//
// C'est l'étudiant qui écrit, sur SA seule inscription : les données sont
// déclaratives, comme dans tout lecteur de cours qui tourne côté navigateur.
// Le formateur reste seul à pouvoir accorder ou retirer l'accès.
// ============================================================

/** Bornage : une valeur venue du navigateur n'est jamais crue sur parole. */
function entier(v: unknown, min: number, max: number): number | null {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.max(min, Math.min(max, Math.round(n)));
}

/**
 * Ce que le serveur sait de l'avancement de l'étudiant sur une formation.
 *
 * Le lecteur gardait ses leçons terminées dans le seul navigateur : quelqu'un
 * qui commençait sur son téléphone — le lien arrive par WhatsApp — et
 * continuait sur un ordinateur y retrouvait une formation à zéro, alors que
 * son formateur le voyait à 60 %. Le lecteur relit donc ici ce qu'il avait
 * lui-même remonté.
 */
export async function GET(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    const me = await requireUser();
    const courseId = req.nextUrl.searchParams.get("course_id") ?? "";
    if (!courseId) {
      return NextResponse.json({ error: "Formation manquante." }, { status: 400 });
    }

    const [inscription] = await db
      .select({
        id: schema.enrollments.id,
        completedLessonIds: schema.enrollments.completedLessonIds,
        progressPercentage: schema.enrollments.progressPercentage,
        completed: schema.enrollments.completed,
      })
      .from(schema.enrollments)
      .where(
        and(eq(schema.enrollments.userId, me.id), eq(schema.enrollments.courseId, courseId),
          eq(schema.enrollments.status, "APPROVED"))
      )
      .limit(1);

    if (!inscription) return NextResponse.json({ inscrit: false, lecons_terminees: [] });

    return NextResponse.json({
      inscrit: true,
      reprise: await lirePosition(db, inscription.id).catch(e => {
        console.error("Lecture de la position impossible", e);
        return null;
      }),
      lecons_terminees: Array.isArray(inscription.completedLessonIds)
        ? inscription.completedLessonIds.filter((v): v is string => typeof v === "string")
        : [],
      progression: inscription.progressPercentage ?? 0,
      terminee: Boolean(inscription.completed),
    });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("enrollments/progression GET error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    const me = await requireUser();
    const body = (await req.json()) as Record<string, unknown>;

    const courseId = typeof body.course_id === "string" ? body.course_id : "";
    if (!courseId) {
      return NextResponse.json({ error: "Formation manquante." }, { status: 400 });
    }

    const [inscription] = await db
      .select({
        id: schema.enrollments.id,
        progressPercentage: schema.enrollments.progressPercentage,
        quizCorrect: schema.enrollments.quizCorrect,
        quizTotal: schema.enrollments.quizTotal,
      })
      .from(schema.enrollments)
      .where(
        and(eq(schema.enrollments.userId, me.id), eq(schema.enrollments.courseId, courseId),
          eq(schema.enrollments.status, "APPROVED"))
      )
      .limit(1);

    // Pas d'inscription : rien à enregistrer. Ce n'est pas une erreur — un
    // formateur qui relit sa propre formation passe par le même lecteur.
    if (!inscription) return NextResponse.json({ ok: true, enregistre: false });

    if ("reprise" in body) {
      const position = lireReprise(body.reprise);
      const ordre = entier(body.ordre, 1, 2147483647);
      if (!position || !ordre || typeof body.lecteur !== "string" || !/^[a-z0-9-]{1,64}$/i.test(body.lecteur)) {
        return NextResponse.json({ ok: false }, { status: 400 });
      }
      await noterPosition(db, inscription.id, position, body.lecteur, ordre);
      return NextResponse.json({ ok: true, enregistre: true });
    }

    const patch: Record<string, unknown> = { lastActiveAt: new Date() };

    const progression = entier(body.progression, 0, 100);
    if (progression !== null) {
      // La progression ne redescend pas.
      //
      // Un étudiant qui recommence une formation pour réviser repart de zéro
      // dans son navigateur ; le formateur, lui, a constaté qu'elle avait été
      // menée à son terme, et cela reste vrai.
      const atteinte = Math.max(progression, inscription.progressPercentage ?? 0);
      patch.progressPercentage = atteinte;
      patch.completed = atteinte >= 100;
    }

    if (Array.isArray(body.lecons_terminees)) {
      patch.completedLessonIds = body.lecons_terminees
        .filter((v): v is string => typeof v === "string")
        .slice(0, 500);
    }

    // Résultats de quiz : on CUMULE sur la formation entière.
    //
    // Un cours compte plusieurs quiz ; n'en garder que le dernier ferait
    // dire au tableau « 2 bonnes réponses » à quelqu'un qui en a donné
    // vingt-huit. Le lecteur envoie le total de la session en cours, calculé
    // sur l'ensemble des quiz auxquels l'étudiant a répondu.
    const justes = entier(body.quiz_justes, 0, 10_000);
    const posees = entier(body.quiz_total, 0, 10_000);
    if (justes !== null && posees !== null && posees > 0) {
      patch.quizCorrect = justes;
      patch.quizTotal = posees;
      patch.quizScore = Math.round((justes / posees) * 100);
    }

    await db
      .update(schema.enrollments)
      .set(patch)
      .where(eq(schema.enrollments.id, inscription.id));

    return NextResponse.json({ ok: true, enregistre: true });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("enrollments/progression error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}
