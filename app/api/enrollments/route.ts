import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, requireUser } from "@/lib/auth";
import { emailDemandeFormation } from "@/lib/email";
import { prixFormation } from "@/lib/paiement-formation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// POST /api/enrollments
// L'étudiant connecté demande l'accès à un cours.
// Crée une inscription en statut PENDING — l'Admin PRO doit valider.
//
// Formation payante : l'étudiant déclare comment il a réglé. Rien n'est
// encaissé ici — la plateforme ne touche pas l'argent, qui va directement à
// l'organisme. C'est le formateur (ou le Super Admin) qui constate le
// paiement et ouvre l'accès. Le montant est lu sur la formation, jamais reçu
// du navigateur : un prix envoyé par le client se négocierait tout seul.
// ============================================================

const MOYENS = ["transfer", "mobile_money", "card", "paypal", "cash"];

export async function POST(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    const me = await requireUser();

    if (me.role !== "STUDENT") {
      return NextResponse.json({ error: "Seuls les étudiants peuvent demander l'accès à un cours." }, { status: 403 });
    }

    const body = await req.json();
    const courseId = String(body.courseId ?? "").trim();
    if (!courseId) {
      return NextResponse.json({ error: "courseId requis." }, { status: 400 });
    }

    // Vérifier que le cours existe et est publié
    const [course] = await db
      .select({
        id: schema.courses.id,
        orgId: schema.courses.orgId,
        title: schema.courses.title,
        isPublished: schema.courses.isPublished,
        content: schema.courses.contentJson,
      })
      .from(schema.courses)
      .where(eq(schema.courses.id, courseId))
      .limit(1);

    if (!course) {
      return NextResponse.json({ error: "Cours introuvable." }, { status: 404 });
    }
    if (!course.isPublished) {
      return NextResponse.json({ error: "Ce cours n'est pas encore disponible." }, { status: 400 });
    }

    // Vérifier s'il existe déjà une inscription (n'importe quel statut)
    const [existing] = await db
      .select({ id: schema.enrollments.id, status: schema.enrollments.status })
      .from(schema.enrollments)
      .where(and(eq(schema.enrollments.userId, me.id), eq(schema.enrollments.courseId, courseId)))
      .limit(1);

    if (existing) {
      const label = existing.status === "APPROVED" ? "déjà inscrit" : "demande déjà envoyée";
      return NextResponse.json({ ok: true, status: existing.status, message: `Vous êtes ${label} à ce cours.` });
    }

    // Formation payante : le règlement se déclare avec la demande. Sans ce
    // contrôle, une formation à 250 € s'obtenait d'un clic, et le formateur
    // validait sans savoir si quoi que ce soit avait été versé.
    const prix = prixFormation(course.content);
    const moyen = String(body.payment_method ?? "").trim();
    const reference = String(body.payment_reference ?? "").trim().slice(0, 200);

    if (prix.montant > 0 && !MOYENS.includes(moyen)) {
      return NextResponse.json(
        {
          error: "Cette formation est payante : indiquez comment vous l'avez réglée.",
          payment_required: true,
          amount: prix.montant,
          currency: prix.devise,
        },
        { status: 402 }
      );
    }

    // Créer l'inscription en PENDING
    const enrollmentId = crypto.randomUUID();
    await db.insert(schema.enrollments).values({
      id: enrollmentId,
      userId: me.id,
      courseId,
      status: "PENDING",
      progressPercentage: 0,
      completed: false,
      amount: prix.montant > 0 ? prix.montant : null,
      currency: prix.montant > 0 ? prix.devise : null,
      paymentMethod: prix.montant > 0 ? moyen : null,
      paymentReference: prix.montant > 0 && reference ? reference : null,
      paymentDeclaredAt: prix.montant > 0 ? new Date() : null,
    });

    // Prévenir les formateurs de l'organisation propriétaire du cours.
    //
    // L'attente se termine ici : sans cet email, la demande dormait dans un
    // écran que personne n'avait de raison d'ouvrir. L'envoi est attendu —
    // sur Vercel, tout ce qui suit le `return` est interrompu — mais un échec
    // ne doit jamais faire perdre la demande, déjà enregistrée.
    try {
      // L'adresse de contact de l'organisation complète la liste : une
      // organisation dont l'Admin PRO a supprimé son compte n'aurait sinon
      // aucun destinataire.
      const [formateurs, [orgDuCours], superAdmins] = await Promise.all([
        db
          .select({ email: schema.users.email })
          .from(schema.users)
          .where(
            and(
              eq(schema.users.orgId, course.orgId),
              eq(schema.users.role, "PRO_ADMIN"),
              eq(schema.users.status, "ACTIVE")
            )
          ),
        db
          .select({ contactEmail: schema.organizations.contactEmail })
          .from(schema.organizations)
          .where(eq(schema.organizations.id, course.orgId))
          .limit(1),
        // Le Super Admin est le recours quand l'organisme tarde à constater
        // un règlement : il doit voir passer la déclaration, pas la
        // découvrir en ouvrant un écran par hasard.
        db
          .select({ email: schema.users.email })
          .from(schema.users)
          .where(
            and(
              eq(schema.users.role, "SUPER_ADMIN"),
              eq(schema.users.status, "ACTIVE")
            )
          ),
      ]);
      await emailDemandeFormation({
        approvers: [
          ...formateurs.map((f) => f.email),
          orgDuCours?.contactEmail ?? "",
          ...superAdmins.map((a) => a.email),
        ].filter(Boolean),
        studentName: me.name || me.email,
        studentEmail: me.email,
        courseTitle: course.title,
        orgName: me.organization?.name ?? undefined,
        paiement:
          prix.montant > 0
            ? { montant: prix.montant, devise: prix.devise, moyen, reference: reference || null }
            : null,
      });
    } catch (err) {
      console.error("[EMAIL] Échec de la notification de demande de formation", err);
    }

    return NextResponse.json({
      ok: true,
      enrollmentId,
      status: "PENDING",
      message:
        prix.montant > 0
          ? "Demande envoyée avec votre règlement. L'accès s'ouvre dès que le paiement est constaté."
          : "Demande d'inscription envoyée. Votre formateur doit valider l'accès.",
    });
  } catch (e) {
    if (e instanceof AuthError) {
      return NextResponse.json({ error: "Session expirée — reconnectez-vous." }, { status: 401 });
    }
    console.error("enrollments POST error:", e);
    return NextResponse.json({ error: "Erreur lors de la demande d'inscription." }, { status: 500 });
  }
}
