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

    // Inscription déjà existante, quel que soit son statut — et surtout :
    // le règlement a-t-il déjà été déclaré ?
    const [existing] = await db
      .select({
        id: schema.enrollments.id,
        status: schema.enrollments.status,
        paymentDeclaredAt: schema.enrollments.paymentDeclaredAt,
      })
      .from(schema.enrollments)
      .where(and(eq(schema.enrollments.userId, me.id), eq(schema.enrollments.courseId, courseId)))
      .limit(1);

    // Formation payante : le règlement se déclare avec la demande. Sans ce
    // contrôle, une formation à 250 € s'obtenait d'un clic, et le formateur
    // validait sans savoir si quoi que ce soit avait été versé.
    const prix = prixFormation(course.content);
    const moyen = String(body.payment_method ?? "").trim();
    const reference = String(body.payment_reference ?? "").trim().slice(0, 200);

    const paiementManquant = prix.montant > 0 && !MOYENS.includes(moyen);
    const refusPaiement = NextResponse.json(
      {
        error: "Cette formation est payante : indiquez comment vous l'avez réglée.",
        payment_required: true,
        amount: prix.montant,
        currency: prix.devise,
      },
      { status: 402 }
    );

    // ── Une demande existe déjà ────────────────────────────────────────────
    //
    // Toute demande existante repartait d'ici avec « demande déjà envoyée »,
    // sans rien enregistrer. Or l'inscription créée au moment où l'étudiant
    // ouvre un compte depuis la fiche d'une formation N'A PAS de règlement :
    // le formulaire d'inscription n'en demande aucun. L'étudiant revenait
    // ensuite déclarer son virement, et sa déclaration était jetée en
    // silence — montant, moyen et référence perdus, aucun email envoyé,
    // personne prévenu. C'est ce qui laissait une formation à 99 € avec
    // « amount = null » et « aucun règlement déclaré » en base.
    if (existing) {
      const dejaDeclare = Boolean(existing.paymentDeclaredAt);

      // Rien à compléter : déjà inscrit, formation gratuite, ou règlement
      // déjà annoncé. On le dit, comme avant.
      if (existing.status === "APPROVED" || prix.montant === 0 || dejaDeclare) {
        const label =
          existing.status === "APPROVED"
            ? "déjà inscrit"
            : dejaDeclare
              ? "avez déjà déclaré votre règlement"
              : "demande déjà envoyée";
        return NextResponse.json({
          ok: true,
          status: existing.status,
          declaration_faite: dejaDeclare,
          message: `Vous ${label === "déjà inscrit" ? "êtes déjà inscrit" : label === "demande déjà envoyée" ? "avez déjà envoyé votre demande" : label} à ce cours.`,
        });
      }

      // Formation payante dont le règlement n'a jamais été déclaré : c'est
      // exactement ce que l'étudiant vient faire.
      if (paiementManquant) return refusPaiement;

      await db
        .update(schema.enrollments)
        .set({
          amount: prix.montant,
          currency: prix.devise,
          paymentMethod: moyen,
          paymentReference: reference || null,
          paymentDeclaredAt: new Date(),
        })
        .where(eq(schema.enrollments.id, existing.id));

      await previenirOrganisme(db, {
        orgId: course.orgId,
        courseTitle: course.title,
        me,
        paiement: { montant: prix.montant, devise: prix.devise, moyen, reference: reference || null },
      });

      return NextResponse.json({
        ok: true,
        enrollmentId: existing.id,
        status: existing.status,
        declaration_faite: true,
        message:
          "Règlement enregistré. L'accès s'ouvre dès que votre organisme l'aura constaté.",
      });
    }

    if (paiementManquant) return refusPaiement;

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

    await previenirOrganisme(db, {
      orgId: course.orgId,
      courseTitle: course.title,
      me,
      paiement:
        prix.montant > 0
          ? { montant: prix.montant, devise: prix.devise, moyen, reference: reference || null }
          : null,
    });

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

/**
 * Prévient l'organisme — et la plateforme — d'une demande d'accès.
 *
 * Écrite à part parce qu'elle sert à DEUX moments : la création de la
 * demande, et la déclaration du règlement quand celle-ci arrive après coup.
 * Une seule copie, sinon l'un des deux chemins finit par oublier quelqu'un.
 *
 * L'envoi est attendu — sur Vercel, tout ce qui suit le `return` est
 * interrompu — mais un échec ne doit jamais faire perdre la demande, déjà
 * enregistrée.
 */
async function previenirOrganisme(
  db: NonNullable<ReturnType<typeof getDb>>,
  opts: {
    orgId: string;
    courseTitle: string;
    me: { id: string; name?: string | null; email: string; organization?: { name?: string | null } | null };
    paiement: { montant: number; devise: string; moyen: string; reference: string | null } | null;
  }
) {
  try {
    // L'adresse de contact de l'organisation complète la liste : une
    // organisation dont l'Admin PRO a supprimé son compte n'aurait sinon
    // aucun destinataire. Le Super Admin est le recours quand l'organisme
    // tarde à constater un règlement.
    const [formateurs, [orgDuCours], superAdmins] = await Promise.all([
      db
        .select({ email: schema.users.email })
        .from(schema.users)
        .where(
          and(
            eq(schema.users.orgId, opts.orgId),
            eq(schema.users.role, "PRO_ADMIN"),
            eq(schema.users.status, "ACTIVE")
          )
        ),
      db
        .select({ contactEmail: schema.organizations.contactEmail })
        .from(schema.organizations)
        .where(eq(schema.organizations.id, opts.orgId))
        .limit(1),
      db
        .select({ email: schema.users.email })
        .from(schema.users)
        .where(and(eq(schema.users.role, "SUPER_ADMIN"), eq(schema.users.status, "ACTIVE"))),
    ]);

    await emailDemandeFormation({
      approvers: [
        ...formateurs.map((f) => f.email),
        orgDuCours?.contactEmail ?? "",
        ...superAdmins.map((a) => a.email),
      ].filter(Boolean),
      studentName: opts.me.name || opts.me.email,
      studentEmail: opts.me.email,
      courseTitle: opts.courseTitle,
      orgName: opts.me.organization?.name ?? undefined,
      paiement: opts.paiement,
    });
  } catch (err) {
    console.error("[EMAIL] Échec de la notification de demande de formation", err);
  }
}
