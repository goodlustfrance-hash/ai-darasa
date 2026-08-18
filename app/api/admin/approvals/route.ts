import { NextRequest, NextResponse } from "next/server";
import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, audit, requireUser } from "@/lib/auth";
import { PRO_PERMISSIONS, isValidPermission } from "@/lib/permissions";
import { emailCompteValide, emailCompteRefuse } from "@/lib/email";
import { estPayante, prixFormation } from "@/lib/paiement-formation";

// ============================================================
// Une demande d'accès reste visible tant qu'il reste quelque chose à faire.
//
// Le panneau ne montrait que les inscriptions PENDING. Une formation payante
// approuvée sans que le règlement soit constaté sortait donc de la file en
// restant fermée à l'étudiant : il lisait « En attente de validation », et
// l'organisme n'avait plus aucun écran pour l'ouvrir. On les rappelle ici.
// ============================================================

/** Reste-t-il quelque chose à faire sur cette inscription ? */
function aTraiter(d: {
  status: string;
  paymentConfirmedAt: Date | null;
  contenu: Record<string, unknown> | null;
}): boolean {
  if (d.status === "PENDING") return true;
  return d.status === "APPROVED" && estPayante(d.contenu) && !d.paymentConfirmedAt;
}

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// Validation des comptes.
//
// GET  → liste des demandes que l'utilisateur courant peut traiter :
//        Super Admin  → tous les comptes PRO_ADMIN en attente
//        Admin PRO    → les étudiants en attente de SON organisation
//
// POST → décision : { user_id, decision: "approve" | "reject",
//                     reason?, permissions?, course_ids? }
// ============================================================

export async function GET() {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    const me = await requireUser();

    // Un étudiant n'a rien à valider. Sans ce contrôle, il tombait dans la
    // branche « organisation » ci-dessous et recevait la file d'attente de
    // son organisme : noms, adresses et formations demandées de ses
    // camarades, avec les boutons de décision par-dessus le marché.
    if (me.role !== "SUPER_ADMIN" && me.role !== "PRO_ADMIN") {
      return NextResponse.json(
        { error: "Cet écran est réservé aux formateurs." },
        { status: 403 }
      );
    }

    if (me.role === "SUPER_ADMIN") {
      // Un étudiant rattaché à un organisme est validé par son formateur.
      // Celui qui s'inscrit sans organisation — il n'en connaît aucune —
      // n'avait personne pour le valider : sa demande n'apparaissait dans
      // aucune file. Elle atterrit ici.
      const rows = await db
        .select({ user: schema.users, org: schema.organizations })
        .from(schema.users)
        .leftJoin(schema.organizations, eq(schema.organizations.id, schema.users.orgId))
        .where(
          and(
            eq(schema.users.status, "PENDING"),
            or(
              inArray(schema.users.role, ["PRO_ADMIN", "SUPER_ADMIN"]),
              and(eq(schema.users.role, "STUDENT"), isNull(schema.users.orgId))
            )
          )
        );

      // Le Super Admin valide aussi les formations payantes : il est le
      // recours quand l'organisme tarde, et l'utilisateur l'a demandé
      // explicitement. Toutes organisations confondues, donc.
      const demandesPayantes = await db
        .select({
          id: schema.enrollments.id,
          createdAt: schema.enrollments.createdAt,
          amount: schema.enrollments.amount,
          currency: schema.enrollments.currency,
          paymentMethod: schema.enrollments.paymentMethod,
          paymentReference: schema.enrollments.paymentReference,
          status: schema.enrollments.status,
          paymentConfirmedAt: schema.enrollments.paymentConfirmedAt,
          contenu: schema.courses.contentJson,
          studentName: schema.users.name,
          studentEmail: schema.users.email,
          studentStatus: schema.users.status,
          courseTitle: schema.courses.title,
          orgName: schema.organizations.name,
        })
        .from(schema.enrollments)
        .innerJoin(schema.users, eq(schema.users.id, schema.enrollments.userId))
        .innerJoin(schema.courses, eq(schema.courses.id, schema.enrollments.courseId))
        .leftJoin(schema.organizations, eq(schema.organizations.id, schema.courses.orgId))
        .where(inArray(schema.enrollments.status, ["PENDING", "APPROVED"]));

      return NextResponse.json({
        scope: "platform",
        permissions: PRO_PERMISSIONS,
        pending_enrollments: demandesPayantes
          .filter((d) => d.studentStatus === "ACTIVE" && aTraiter(d))
          .map((d) => ({
            id: d.id,
            student_name: d.studentName,
            student_email: d.studentEmail,
            course_title: d.courseTitle,
            organization: d.orgName,
            created_at: d.createdAt,
            amount: d.amount ?? (prixFormation(d.contenu).montant || null),
            currency: d.currency ?? prixFormation(d.contenu).devise,
            payment_method: d.paymentMethod,
            payment_reference: d.paymentReference,
            // Accès déjà accordé : il ne manque que le constat du règlement.
            deja_accorde: d.status === "APPROVED",
          })),
        pending: rows.map((r) => ({
          id: r.user.id,
          name: r.user.name,
          email: r.user.email,
          role: r.user.role,
          organization: r.org?.name ?? r.user.requestedOrgName,
          organization_slug: r.org?.slug ?? null,
          created_at: r.user.createdAt,
        })),
      });
    }

    // Admin PRO : uniquement les étudiants de son organisation
    if (!me.orgId) {
      return NextResponse.json({ scope: "organization", pending: [], courses: [] });
    }

    // Les demandes d'accès aux formations (table enrollments) étaient
    // invisibles ici : un étudiant déjà validé qui cliquait « Demander
    // l'accès » attendait indéfiniment, personne n'étant prévenu.
    const [pending, courses, demandes] = await Promise.all([
      db
        .select()
        .from(schema.users)
        .where(
          and(
            eq(schema.users.status, "PENDING"),
            eq(schema.users.role, "STUDENT"),
            eq(schema.users.orgId, me.orgId)
          )
        ),
      db
        .select({
          id: schema.courses.id,
          title: schema.courses.title,
          isPublished: schema.courses.isPublished,
        })
        .from(schema.courses)
        .where(eq(schema.courses.orgId, me.orgId)),
      db
        .select({
          id: schema.enrollments.id,
          userId: schema.enrollments.userId,
          courseId: schema.enrollments.courseId,
          createdAt: schema.enrollments.createdAt,
          amount: schema.enrollments.amount,
          currency: schema.enrollments.currency,
          paymentMethod: schema.enrollments.paymentMethod,
          paymentReference: schema.enrollments.paymentReference,
          status: schema.enrollments.status,
          paymentConfirmedAt: schema.enrollments.paymentConfirmedAt,
          contenu: schema.courses.contentJson,
          studentName: schema.users.name,
          studentEmail: schema.users.email,
          studentStatus: schema.users.status,
          courseTitle: schema.courses.title,
        })
        .from(schema.enrollments)
        .innerJoin(schema.users, eq(schema.users.id, schema.enrollments.userId))
        .innerJoin(schema.courses, eq(schema.courses.id, schema.enrollments.courseId))
        .where(
          and(
            inArray(schema.enrollments.status, ["PENDING", "APPROVED"]),
            eq(schema.courses.orgId, me.orgId)
          )
        ),
    ]);

    // Une demande visant un compte encore en attente est traitée avec le
    // compte lui-même : la formation demandée y est simplement précochée.
    const demandeesParCompte: Record<string, string[]> = {};
    for (const d of demandes) {
      if (d.status !== "PENDING") continue;
      (demandeesParCompte[d.userId] ??= []).push(d.courseId);
    }

    return NextResponse.json({
      scope: "organization",
      courses,
      pending: pending.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        created_at: u.createdAt,
        requested_course_ids: demandeesParCompte[u.id] ?? [],
      })),
      pending_enrollments: demandes
        .filter((d) => d.studentStatus === "ACTIVE" && aTraiter(d))
        .map((d) => ({
          id: d.id,
          student_name: d.studentName,
          student_email: d.studentEmail,
          course_title: d.courseTitle,
          created_at: d.createdAt,
          // Une ligne créée sans montant — à la validation du compte, ou
          // avant la règle du règlement — afficherait sinon une formation
          // payante comme gratuite. Le prix de la formation prend le relais.
          amount: d.amount ?? (prixFormation(d.contenu).montant || null),
          currency: d.currency ?? prixFormation(d.contenu).devise,
          payment_method: d.paymentMethod,
          payment_reference: d.paymentReference,
          deja_accorde: d.status === "APPROVED",
        })),
    });
  } catch (e) {
    if (e instanceof AuthError) {
      return NextResponse.json({ error: e.message }, { status: 401 });
    }
    console.error("approvals GET error:", e);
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
    const body = await req.json();
    const userId = String(body.user_id ?? "");
    const decision = body.decision === "approve" ? "approve" : "reject";
    const reason = String(body.reason ?? "").trim();
    const permissions: string[] = Array.isArray(body.permissions) ? body.permissions : [];
    const courseIds: string[] = Array.isArray(body.course_ids) ? body.course_ids : [];

    if (!userId) {
      return NextResponse.json({ error: "Compte cible manquant." }, { status: 400 });
    }

    const [target] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, userId))
      .limit(1);
    if (!target) {
      return NextResponse.json({ error: "Compte introuvable." }, { status: 404 });
    }
    if (target.status !== "PENDING") {
      return NextResponse.json(
        { error: "Ce compte a déjà été traité." },
        { status: 409 }
      );
    }

    // --- Contrôle d'autorisation : qui peut valider qui ---
    if (target.role === "STUDENT") {
      const allowed =
        me.role === "SUPER_ADMIN" ||
        (me.role === "PRO_ADMIN" &&
          me.orgId === target.orgId &&
          me.permissions.includes("students:approve"));
      if (!allowed) {
        return NextResponse.json(
          { error: "Vous n'êtes pas autorisé à valider ce compte étudiant." },
          { status: 403 }
        );
      }
    } else if (me.role !== "SUPER_ADMIN") {
      return NextResponse.json(
        { error: "Seul un Super Admin peut valider un compte administrateur." },
        { status: 403 }
      );
    }

    if (decision === "reject") {
      await db
        .update(schema.users)
        .set({
          status: "REJECTED",
          rejectionReason: reason || null,
          approvedBy: me.id,
          approvedAt: new Date(),
        })
        .where(eq(schema.users.id, userId));

      await audit(me.id, "user.rejected", "user", userId, { reason });

      // Email au candidat : compte refusé (await avant return pour Vercel)
      await emailCompteRefuse({
        to:     target.email,
        name:   target.name ?? target.email,
        role:   target.role,
        reason: reason || undefined,
      }).catch((err) => {
        console.error("[EMAIL] Échec email compte refusé pour", target.email, err);
      });

      return NextResponse.json({ ok: true, status: "REJECTED" });
    }

    // --- Validation ---
    const grantedPermissions =
      target.role === "PRO_ADMIN"
        ? permissions.filter(isValidPermission)
        : [];

    await db
      .update(schema.users)
      .set({
        status: "ACTIVE",
        permissions: grantedPermissions,
        approvedBy: me.id,
        approvedAt: new Date(),
        rejectionReason: null,
      })
      .where(eq(schema.users.id, userId));

    // Activer l'organisation demandée en même temps que son Admin PRO
    if (target.role === "PRO_ADMIN" && target.orgId) {
      await db
        .update(schema.organizations)
        .set({ status: "ACTIVE" })
        .where(eq(schema.organizations.id, target.orgId));
    }

    // Accorder les formations sélectionnées à l'étudiant
    const titresAccordes: string[] = [];
    const titresEnAttentePaiement: string[] = [];
    if (target.role === "STUDENT" && courseIds.length > 0 && target.orgId) {
      const orgCourses = await db
        .select({
          id: schema.courses.id,
          title: schema.courses.title,
          content: schema.courses.contentJson,
        })
        .from(schema.courses)
        .where(eq(schema.courses.orgId, target.orgId));
      const parId = new Map(orgCourses.map((c) => [c.id, c]));

      // Valider le compte ouvrait toutes les formations cochées, y compris
      // les payantes : l'étudiant suivait un cours à 99 € sans qu'un centime
      // ait été constaté. Une formation payante reste donc en attente, dans
      // la file « Demandes d'accès », jusqu'au constat du règlement.
      const gratuites: { userId: string; courseId: string }[] = [];
      const payantes: {
        userId: string;
        courseId: string;
        amount: number;
        currency: string;
      }[] = [];

      for (const id of courseIds) {
        const cours = parId.get(id);
        if (!cours) continue;
        const prix = Number((cours.content?.price as number | undefined) ?? 0);
        const devise = String((cours.content?.currency as string | undefined) ?? "EUR").slice(0, 8);
        if (Number.isFinite(prix) && prix > 0) {
          payantes.push({ userId, courseId: id, amount: Math.round(prix), currency: devise });
          titresEnAttentePaiement.push(cours.title);
        } else {
          gratuites.push({ userId, courseId: id });
          titresAccordes.push(cours.title);
        }
      }

      // L'étudiant a souvent déjà une inscription PENDING (demande faite
      // depuis le catalogue ou à l'inscription). Sans mise à jour du statut,
      // la ligne restait PENDING malgré la validation et la formation
      // affichait « Vous n'avez pas accès à cette formation ».
      if (gratuites.length > 0) {
        await db
          .insert(schema.enrollments)
          .values(
            gratuites.map((g) => ({
              ...g,
              status: "APPROVED" as const,
              grantedBy: me.id,
              grantedAt: new Date(),
            }))
          )
          .onDuplicateKeyUpdate({
            set: { status: "APPROVED", grantedBy: me.id, grantedAt: new Date() },
          });
      }

      if (payantes.length > 0) {
        // `onDuplicateKeyUpdate` ne touche ni au statut ni au règlement déjà
        // déclaré : un étudiant qui a annoncé son virement ne doit pas voir
        // sa déclaration effacée par la validation de son compte.
        await db
          .insert(schema.enrollments)
          .values(
            payantes.map((p) => ({
              ...p,
              status: "PENDING" as const,
            }))
          )
          .onDuplicateKeyUpdate({ set: { amount: sql`amount` } });
      }
    }

    await audit(me.id, "user.approved", "user", userId, {
      permissions: grantedPermissions,
      courses: courseIds.length,
    });

    // Email au candidat : compte validé (await avant return pour Vercel)
    await emailCompteValide({
      to:      target.email,
      name:    target.name ?? target.email,
      role:    target.role,
      orgName: target.requestedOrgName ?? undefined,
      courses: titresAccordes.filter(Boolean),
    }).catch((err) => {
      console.error("[EMAIL] Échec email compte validé pour", target.email, err);
    });

    return NextResponse.json({
      ok: true,
      status: "ACTIVE",
      // L'écran doit pouvoir dire pourquoi une formation cochée n'est pas
      // ouverte : sans cela, l'administrateur croirait à un bug.
      awaiting_payment: titresEnAttentePaiement,
    });
  } catch (e) {
    if (e instanceof AuthError) {
      return NextResponse.json({ error: e.message }, { status: 401 });
    }
    console.error("approvals POST error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}
