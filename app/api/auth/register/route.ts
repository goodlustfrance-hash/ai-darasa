import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { audit, hashPassword, validatePassword } from "@/lib/auth";
import { motDePasseCompromis } from "@/lib/motdepasse-compromis";
import { slugify } from "@/lib/utils";
import { segmentDisponible } from "@/lib/slug";
import {
  emailCompteEnAttente,
  emailDemandeAbonnement,
  emailNouvelleInscription,
  emailVerificationAdresse,
} from "@/lib/email";
import { preparerVerification } from "@/lib/verification-email";
import { getIp, rateLimit } from "@/lib/rate-limit";
import { formaterMontant, montant, planParId, type Devise, type Periode } from "@/lib/plans";
import { catalogueServeur } from "@/lib/plans-server";

export const runtime = "nodejs";

// ---------------------------------------------------------------
// Formule choisie avant l'inscription.
//
// Le montant vient TOUJOURS du catalogue serveur : un prix envoyé par le
// navigateur se négocierait tout seul. La ligne naît en PENDING — rien n'est
// encaissé, le Super Admin l'active à réception du paiement.
// ---------------------------------------------------------------

const LIBELLE_PERIODE: Record<Periode, string> = {
  monthly: "Mensuel",
  yearly: "Annuel",
  lifetime: "Licence à vie",
};

interface FormuleEnregistree {
  nom: string;
  montant: number;
  devise: Devise;
  periode: Periode;
}

async function enregistrerFormule(
  db: NonNullable<ReturnType<typeof getDb>>,
  opts: {
    orgId: string;
    userId: string;
    plan: string;
    period: string;
    currency: string;
    orgName: string;
    demandeur: string;
  }
): Promise<FormuleEnregistree | null> {
  const periode = opts.period as Periode;
  const devise = opts.currency as Devise;
  if (!["monthly", "yearly", "lifetime"].includes(periode)) return null;
  if (!["EUR", "USD", "XOF"].includes(devise)) return null;

  try {
    const catalogue = await catalogueServeur();
    const plan = planParId(opts.plan, catalogue.plans);
    if (!plan) return null;
    if (periode === "lifetime" && !catalogue.lifetime.actif) return null;

    const prix = montant(plan, periode, devise, catalogue.lifetime.prix);
    await db.insert(schema.subscriptions).values({
      id: crypto.randomUUID(),
      orgId: opts.orgId,
      plan: plan.id,
      period: periode,
      status: "PENDING",
      amount: prix,
      currency: devise,
      // Le moyen de paiement se choisit plus tard, depuis « Mon abonnement ».
      method: "transfer",
      createdBy: opts.userId,
    });

    // La plateforme est prévenue tout de suite : sans cet envoi, la demande
    // dormait en base jusqu'à ce que quelqu'un pense à ouvrir « Abonnements ».
    await emailDemandeAbonnement({
      orgName: opts.orgName,
      plan: periode === "lifetime" ? catalogue.lifetime.nom : plan.nom,
      periode: LIBELLE_PERIODE[periode],
      montant: formaterMontant(prix, devise),
      moyen: "transfer",
      demandeur: opts.demandeur,
      aLInscription: true,
    }).catch((e) => console.error("[REGISTER] Email abonnement", e));

    return {
      nom: periode === "lifetime" ? catalogue.lifetime.nom : plan.nom,
      montant: prix,
      devise,
      periode,
    };
  } catch (e) {
    // L'inscription ne doit jamais échouer pour cette raison.
    console.error("[REGISTER] Formule non enregistrée", e);
    return null;
  }
}

// ============================================================
// POST /api/auth/register
//
// Toute inscription crée un compte en statut PENDING :
//  - Un futur Admin PRO attend la validation du Super Admin
//  - Un étudiant attend la validation de l'Admin PRO de son organisation
// Aucun compte ne peut se connecter avant validation.
// ============================================================

export async function POST(req: NextRequest) {
  // Rate-limiting : 5 inscriptions par IP sur 15 minutes
  const ip = getIp(req);
  if (!rateLimit(`register:${ip}`, 5, 15 * 60_000)) {
    return NextResponse.json(
      { error: "Trop de tentatives. Réessayez dans quelques minutes." },
      { status: 429 }
    );
  }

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
    const name = String(body.name ?? "").trim().slice(0, 120);
    const password = String(body.password ?? "");
    const accountType = body.account_type === "PRO_ADMIN" ? "PRO_ADMIN" : "STUDENT";
    const orgSlug = String(body.org_slug ?? "").trim().toLowerCase();
    const requestedOrgName = String(body.organization_name ?? "").trim();
    // Formation à l'origine de l'inscription (lien « S'inscrire » du catalogue)
    const courseId = String(body.course_id ?? "").trim();
    // Coordonnées de l'organisme : adresse et pays exigés, le reste au choix.
    const orgAddress = String(body.organization_address ?? "").trim().slice(0, 400);
    const orgCountry = String(body.organization_country ?? "").trim().slice(0, 80);
    const orgPhone = String(body.organization_phone ?? "").trim().slice(0, 40);
    const orgContact = String(body.organization_email ?? "").trim().toLowerCase().slice(0, 255);

    if (!email || !name) {
      return NextResponse.json({ error: "Nom et email obligatoires." }, { status: 400 });
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return NextResponse.json({ error: "Adresse email invalide." }, { status: 400 });
    }
    const pwdError = validatePassword(password, [email, name]);
    if (pwdError) return NextResponse.json({ error: pwdError }, { status: 400 });

    // Un mot de passe conforme aux règles peut figurer dans des milliards de
    // comptes déjà compromis — c'est de ces listes que partent les attaques
    // par dictionnaire. Le mot de passe n'est jamais transmis : seuls les
    // cinq premiers caractères de son empreinte le sont.
    if (await motDePasseCompromis(password)) {
      return NextResponse.json(
        {
          error:
            "Ce mot de passe figure dans des fuites de données connues. Il est peut-être solide en apparence, mais il est déjà dans les dictionnaires d'attaque. Choisissez-en un autre.",
        },
        { status: 400 }
      );
    }

    // L'organisation d'un étudiant est FACULTATIVE.
    //
    // Quelqu'un qui découvre la plateforme sans passer par une formation ne
    // connaît aucun organisme : lui réclamer un code le bloquait net. Sans
    // organisation, c'est le Super Admin qui valide, et l'organisme sera
    // rattaché plus tard — à la première demande de formation.
    let orgId: string | null = null;
    let orgNameEtudiant: string | null = null;
    if (accountType === "STUDENT" && orgSlug) {
      const org = await db
        .select()
        .from(schema.organizations)
        .where(eq(schema.organizations.slug, orgSlug))
        .limit(1);
      if (!org[0]) {
        return NextResponse.json(
          { error: "Aucune organisation ne correspond à ce code." },
          { status: 404 }
        );
      }
      if (org[0].status !== "ACTIVE") {
        return NextResponse.json(
          { error: "Cette organisation n'est pas encore active." },
          { status: 403 }
        );
      }
      orgId = org[0].id;
      orgNameEtudiant = org[0].name;
    }

    if (accountType === "PRO_ADMIN") {
      if (!requestedOrgName) {
        return NextResponse.json(
          { error: "Indiquez le nom de votre organisation." },
          { status: 400 }
        );
      }
      // Une organisation qui facture et délivre des attestations doit être
      // localisable : l'adresse et le pays ne sont plus facultatifs.
      if (!orgAddress) {
        return NextResponse.json(
          { error: "Indiquez l'adresse de votre organisation." },
          { status: 400 }
        );
      }
      if (!orgCountry) {
        return NextResponse.json(
          { error: "Indiquez le pays de votre organisation." },
          { status: 400 }
        );
      }
    }

    const existing = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.email, email))
      .limit(1);
    if (existing[0]) {
      return NextResponse.json(
        { error: "Un compte existe déjà avec cette adresse email." },
        { status: 409 }
      );
    }

    // Amorçage : le tout premier compte de la plateforme devient Super Admin actif
    const [{ count } = { count: 0 }] = await db
      .select({ count: schema.users.id })
      .from(schema.users)
      .limit(1)
      .then((r) => [{ count: r.length }]);
    const isFirstAccount = count === 0;

    const userId = crypto.randomUUID();
    const userRole = isFirstAccount ? "SUPER_ADMIN" : accountType;
    const userStatus: "ACTIVE" | "PENDING" = isFirstAccount ? "ACTIVE" : "PENDING";

    await db.insert(schema.users).values({
      id: userId,
      email,
      name,
      passwordHash: await hashPassword(password),
      role: userRole,
      status: userStatus,
      orgId,
      requestedOrgName: accountType === "PRO_ADMIN" ? requestedOrgName : null,
      permissions: [],
    });

    const created = { id: userId, role: userRole, status: userStatus };
    let formuleDemandee: FormuleEnregistree | null = null;

    // L'organisation demandée est créée en attente, liée au demandeur
    if (accountType === "PRO_ADMIN" && !isFirstAccount && requestedOrgName) {
      let slug = slugify(requestedOrgName) || "organisation";
      const clash = await db
        .select({ id: schema.organizations.id })
        .from(schema.organizations)
        .where(eq(schema.organizations.slug, slug))
        .limit(1);
      if (clash[0]) slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
      // Le slug ouvre aussi l'adresse publique des formations
      // (`/<organisation>/<formation>`). Un slug qui heurterait une page du
      // site — « formations », « contact », « login » — rendrait l'organisation
      // inatteignable sans la moindre erreur, Next servant toujours le segment
      // fixe en priorité. On le décale d'un suffixe avant que cela n'arrive.
      if (!segmentDisponible(slug)) slug = `${slug}-org`;

      const orgId2 = crypto.randomUUID();
      await db.insert(schema.organizations).values({
        id: orgId2,
        name: requestedOrgName,
        slug,
        status: "PENDING",
        address: orgAddress,
        country: orgCountry,
        // L'adresse de contact vaut filet de sécurité : elle reste joignable
        // même si l'Admin PRO supprime son compte.
        phone: orgPhone || null,
        contactEmail: orgContact && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(orgContact) ? orgContact : null,
      });

      await db
        .update(schema.users)
        .set({ orgId: orgId2 })
        .where(eq(schema.users.id, created.id));

      // Formule retenue sur la grille tarifaire. Elle n'était nulle part
      // enregistrée : le prix s'affichait au formulaire puis disparaissait,
      // et ni l'organisation ni le Super Admin n'en retrouvaient trace.
      // La demande naît ici, en attente, comme une souscription ordinaire.
      formuleDemandee = await enregistrerFormule(db, {
        orgId: orgId2,
        userId: created.id,
        plan: String(body.plan ?? ""),
        period: String(body.period ?? ""),
        currency: String(body.currency ?? "EUR"),
        orgName: requestedOrgName,
        demandeur: email,
      });
    }

    // La formation d'où vient l'inscription devient une demande d'accès en
    // attente : le formateur la voit précochée au moment de valider le compte,
    // et un simple « Valider » suffit à ouvrir la formation. Sans cela, le
    // candidat obtenait un compte… sans la formation qui l'avait amené.
    let titreFormation: string | null = null;
    if (accountType === "STUDENT" && courseId && orgId) {
      try {
        const [cours] = await db
          .select({
            id: schema.courses.id,
            title: schema.courses.title,
            orgId: schema.courses.orgId,
            isPublished: schema.courses.isPublished,
          })
          .from(schema.courses)
          .where(eq(schema.courses.id, courseId))
          .limit(1);

        if (cours && cours.orgId === orgId && cours.isPublished) {
          await db.insert(schema.enrollments).values({
            userId,
            courseId: cours.id,
            status: "PENDING",
          });
          titreFormation = cours.title;
        }
      } catch (e) {
        // L'inscription ne doit jamais échouer pour cette raison
        console.error("[REGISTER] Demande de formation non enregistrée", e);
      }
    }

    await audit(created.id, "user.registered", "user", created.id, {
      role: created.role,
      status: created.status,
    });

    // ── Emails de notification (compte en attente) ──────────────────────────
    // IMPORTANT : on attend la fin de l'envoi avant de retourner la réponse.
    // Sur Vercel serverless, toute opération async abandonnée après le return
    // est annulée — les emails ne partiraient jamais en fire-and-forget.
    if (!isFirstAccount) {
      const orgName =
        accountType === "PRO_ADMIN" ? requestedOrgName : orgNameEtudiant ?? undefined;

      // Un étudiant est validé par l'Admin PRO de SON organisation. Sans cette
      // recherche, seules les adresses de la plateforme étaient prévenues et
      // la personne réellement habilitée à approuver n'était jamais notifiée.
      let approvers: string[] = [];
      // Une organisation dont l'Admin PRO a supprimé son compte n'avait plus
      // aucun destinataire : la demande partait dans le vide. L'adresse de
      // contact de l'organisation sert de second canal.
      let sansAdministrateur = false;
      if (userRole === "STUDENT" && orgId) {
        try {
          const [admins, [org]] = await Promise.all([
            db
              .select({ email: schema.users.email })
              .from(schema.users)
              .where(
                and(
                  eq(schema.users.orgId, orgId),
                  eq(schema.users.role, "PRO_ADMIN"),
                  eq(schema.users.status, "ACTIVE")
                )
              ),
            db
              .select({ contactEmail: schema.organizations.contactEmail })
              .from(schema.organizations)
              .where(eq(schema.organizations.id, orgId))
              .limit(1),
          ]);
          const actifs = admins.map((a) => a.email).filter(Boolean);
          sansAdministrateur = actifs.length === 0;
          approvers = [...actifs, org?.contactEmail ?? ""].filter(Boolean);
        } catch (e) {
          console.error("[EMAIL] Recherche des Admin PRO à notifier échouée", e);
        }
      }

      // Confirmation de l'adresse : c'est ce qui empêche de s'inscrire au nom
      // de quelqu'un d'autre. Le jeton en clair ne vit que le temps de cet
      // envoi ; seule son empreinte est conservée en base.
      const jetonVerif = await preparerVerification(created.id);

      const emailResults = await Promise.allSettled([
        jetonVerif
          ? emailVerificationAdresse({ to: email, name, token: jetonVerif })
          : Promise.resolve(),
        emailCompteEnAttente({
          to: email,
          name,
          role: userRole,
          orgName,
          // Le code sert à se réinscrire ou à retrouver son organisation :
          // il est rappelé dans l'email plutôt que laissé à mémoriser.
          orgCode: accountType === "STUDENT" ? orgSlug : undefined,
          courseTitle: titreFormation ?? undefined,
        }),
        emailNouvelleInscription({
          name,
          email,
          role: userRole,
          orgName,
          approvers,
          sansAdministrateur,
          // Un étudiant sans organisation est validé par le Super Admin :
          // le lien de l'email doit mener à SON panneau, pas à celui d'un
          // formateur qui n'existe pas.
          validationSuperAdmin: userRole !== "STUDENT" || !orgId,
        }),
      ]);
      emailResults.forEach((r, i) => {
        if (r.status === "rejected") {
          console.error(`[EMAIL] Échec email #${i} inscription`, r.reason);
        }
      });
    }

    const messagePro = formuleDemandee
      ? `Demande enregistrée avec la formule ${formuleDemandee.nom} (${formaterMontant(formuleDemandee.montant, formuleDemandee.devise)}). Un Super Admin doit valider votre compte ; vous réglerez ensuite depuis « Mon abonnement ».`
      : "Demande enregistrée. Un Super Admin doit valider votre compte avant la première connexion.";

    const messageEtudiant = titreFormation
      ? `Demande enregistrée pour « ${titreFormation} ». Votre formateur doit la valider : vous recevrez un email dès que votre accès sera ouvert.`
      : orgId
        ? "Demande enregistrée. Votre formateur doit valider votre compte avant la première connexion."
        : "Demande enregistrée. Votre compte est validé par l'équipe AI Darasa ; vous pourrez ensuite demander l'accès aux formations du catalogue.";

    return NextResponse.json({
      ok: true,
      status: created.status,
      message: isFirstAccount
        ? "Compte Super Admin créé et activé — vous êtes le propriétaire de la plateforme."
        : accountType === "PRO_ADMIN"
          ? messagePro
          : messageEtudiant,
    });
  } catch (e) {
    console.error("register error:", e);
    return NextResponse.json({ error: "Erreur lors de l'inscription." }, { status: 500 });
  }
}
