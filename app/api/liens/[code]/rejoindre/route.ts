import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { audit, createSession, getCurrentUser, hashPassword, validatePassword } from "@/lib/auth";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { TableLiensAbsente, formationDuLien } from "@/lib/db/liens-courts";
import { emailVerificationAdresse } from "@/lib/email";
import { domainesActifs } from "@/lib/domaines-formateurs";
import { cheminLecteur, deciderAdhesion, deciderLien, lireCode } from "@/lib/lien-court";
import { motDePasseCompromis } from "@/lib/motdepasse-compromis";
import { estPayante } from "@/lib/paiement-formation";
import { getIp, rateLimit } from "@/lib/rate-limit";
import { preparerVerification } from "@/lib/verification-email";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// POST /api/liens/<code>/rejoindre
//
// L'apprenant qui a reçu un lien court AVEC SUIVI entre dans la formation.
//
//   · déjà connecté : son accès s'ouvre, rien à saisir ;
//   · sans compte   : { name, email, password } — le compte est créé, actif
//     tout de suite, rattaché à l'organisme de la formation, et la session
//     est ouverte dans la foulée.
//
// POURQUOI SANS VALIDATION. Partout ailleurs un compte attend qu'un formateur
// le valide, puis qu'il ouvre la formation. Ici le formateur a déjà tout dit
// en envoyant le lien : c'est lui qui l'a créé, pour cette formation, et il
// le coupe quand il veut. Lui faire revalider un par un ceux à qui il vient
// d'écrire n'ajouterait qu'une attente — il les retrouve dans « Étudiants »,
// d'où il peut toujours retirer un accès.
//
// Le lien n'ouvre QUE ce que `deciderLien` appelle « inscription » : une
// formation gratuite, publiée, d'un organisme actif. Une formation payante ne
// s'ouvre jamais par ici — son accès passe par le constat du règlement.
// ============================================================

/**
 * Inscriptions par adresse et par quart d'heure.
 *
 * Bien plus large que les cinq de l'inscription ordinaire : une salle de
 * classe entière ouvre le lien derrière la même adresse, dans la même minute.
 */
const INSCRIPTIONS_PAR_QUART_HEURE = 60;

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

type Db = NonNullable<ReturnType<typeof getDb>>;

/** Ouvre l'accès : crée l'inscription, ou valide celle qui attendait. */
async function ouvrirAcces(
  db: Db,
  opts: { userId: string; courseId: string; accordePar: string; existante: string | null }
) {
  const accord = { status: "APPROVED" as const, grantedBy: opts.accordePar, grantedAt: new Date() };
  if (opts.existante) {
    await db.update(schema.enrollments).set(accord).where(eq(schema.enrollments.id, opts.existante));
    return;
  }
  await db.insert(schema.enrollments).values({
    userId: opts.userId,
    courseId: opts.courseId,
    progressPercentage: 0,
    completed: false,
    ...accord,
  });
}

export async function POST(req: NextRequest, { params }: { params: { code: string } }) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  if (!rateLimit(`lien-rejoindre:${getIp(req)}`, INSCRIPTIONS_PAR_QUART_HEURE, 15 * 60_000)) {
    return NextResponse.json(
      { error: "Trop de tentatives. Réessayez dans quelques minutes." },
      { status: 429 }
    );
  }

  const invalide = () =>
    NextResponse.json({ error: "Ce lien ne mène plus à une formation." }, { status: 404 });

  try {
    const code = lireCode(params.code);
    if (!code) return invalide();

    const trouve = await formationDuLien(db, code);
    const issue = deciderLien({
      lien: Boolean(trouve),
      formation: Boolean(trouve?.cours),
      organismeActif: trouve?.organisme?.status === "ACTIVE",
      payante: trouve ? estPayante(trouve.cours.contentJson) : false,
      suivi: Boolean(trouve?.lien.suivi),
      publiee: Boolean(trouve?.cours.isPublished),
    });
    if (!trouve || issue === "introuvable") return invalide();
    if (issue === "fermee") {
      return NextResponse.json(
        { error: "Cette formation n'est pas encore ouverte. Réessayez un peu plus tard." },
        { status: 409 }
      );
    }
    // Lecture libre ou formation payante : rien à rejoindre par ici.
    if (issue !== "inscription") return invalide();

    const { lien, cours } = trouve;
    const suite = { ok: true, redirect: cheminLecteur(cours.id) };

    // ── Quelqu'un de connecté ─────────────────────────────────────────────
    const moi = await getCurrentUser();
    if (moi) {
      const [inscription] = await db
        .select({ id: schema.enrollments.id, status: schema.enrollments.status })
        .from(schema.enrollments)
        .where(and(eq(schema.enrollments.userId, moi.id), eq(schema.enrollments.courseId, cours.id)))
        .limit(1);

      const adhesion = deciderAdhesion({
        role: moi.role,
        compteActif: moi.status === "ACTIVE",
        inscription: inscription?.status ?? null,
      });

      if (adhesion === "inactif") {
        return NextResponse.json({ error: "Ce compte n'est pas actif." }, { status: 403 });
      }
      if (adhesion === "formateur") {
        return NextResponse.json(
          { error: "Ce lien s'adresse aux apprenants : un compte formateur n'a rien à y suivre." },
          { status: 403 }
        );
      }
      if (adhesion === "retiree") {
        return NextResponse.json(
          { error: "Votre accès à cette formation a été retiré. Contactez votre formateur." },
          { status: 403 }
        );
      }
      if (adhesion === "inscrire") {
        await ouvrirAcces(db, {
          userId: moi.id,
          courseId: cours.id,
          accordePar: lien.createdBy,
          existante: inscription?.id ?? null,
        });
        // Un compte ouvert sans organisme trouve ici le sien — celui dont il
        // suit la première formation. Un compte déjà rattaché ailleurs y reste.
        if (!moi.orgId) {
          await db.update(schema.users).set({ orgId: cours.orgId }).where(eq(schema.users.id, moi.id));
        }
        await audit(moi.id, "enrollment.par_lien_court", "course", cours.id, { title: cours.title });
      }
      return NextResponse.json({ ...suite, user: { role: moi.role, orgId: moi.orgId ?? cours.orgId } });
    }

    // ── Personne de connecté : ouverture du compte ────────────────────────
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const name = String(body.name ?? "").trim().slice(0, 120);
    const email = String(body.email ?? "").trim().toLowerCase().slice(0, 255);
    const password = String(body.password ?? "");

    if (!name || !email) {
      return NextResponse.json({ error: "Nom et email obligatoires." }, { status: 400 });
    }
    if (!EMAIL.test(email)) {
      return NextResponse.json({ error: "Adresse email invalide." }, { status: 400 });
    }
    const refus = validatePassword(password, [email, name]);
    if (refus) return NextResponse.json({ error: refus }, { status: 400 });

    const [connu] = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.email, email))
      .limit(1);
    if (connu) {
      // Le compte existe : son mot de passe ne se vérifie pas ici. La page de
      // connexion a ses verrous — échecs comptés, compte bloqué, adresse
      // confirmée — qu'un second guichet ouvrirait en grand.
      return NextResponse.json(
        {
          error: "Un compte existe déjà avec cette adresse. Connectez-vous : le lien vous ramènera à la formation.",
          compte_existant: true,
        },
        { status: 409 }
      );
    }

    if (await motDePasseCompromis(password)) {
      return NextResponse.json(
        {
          error:
            "Ce mot de passe figure dans des fuites de données connues. Il est peut-être solide en apparence, mais il est déjà dans les dictionnaires d'attaque. Choisissez-en un autre.",
        },
        { status: 400 }
      );
    }

    const userId = crypto.randomUUID();
    await db.insert(schema.users).values({
      id: userId,
      email,
      name,
      passwordHash: await hashPassword(password),
      role: "STUDENT",
      status: "ACTIVE",
      orgId: cours.orgId,
      // Validé par le lien : le formateur qui l'a créé en répond.
      approvedBy: lien.createdBy,
      approvedAt: new Date(),
      permissions: [],
    });
    await ouvrirAcces(db, { userId, courseId: cours.id, accordePar: lien.createdBy, existante: null });
    await createSession(userId);
    await audit(userId, "user.registered", "user", userId, {
      role: "STUDENT",
      status: "ACTIVE",
      par: "lien court",
      course: cours.id,
    });

    // L'adresse reste à confirmer : la séance en cours n'en dépend pas, mais
    // la prochaine connexion, si. Le courriel part maintenant, attendu —
    // un envoi abandonné après la réponse ne partirait jamais.
    try {
      const jeton = await preparerVerification(userId);
      if (jeton) await emailVerificationAdresse({
        to: email, name, token: jeton,
        formation: {
          id: cours.id, titre: cours.title, code: lien.code,
          slug: cours.slug, org_slug: trouve.organisme?.slug,
          domaine_actif: !!trouve.organisme && domainesActifs().has(trouve.organisme.slug),
        },
      });
    } catch (e) {
      console.error("[EMAIL] Vérification après inscription par lien", e);
    }

    return NextResponse.json({ ...suite, cree: true, user: { role: "STUDENT", orgId: cours.orgId } });
  } catch (e) {
    if (e instanceof TableLiensAbsente) {
      console.error("rejoindre :", e.cause);
      return invalide();
    }
    console.error("rejoindre error:", e);
    return NextResponse.json({ error: "L'inscription n'a pas abouti. Réessayez." }, { status: 500 });
  }
}
