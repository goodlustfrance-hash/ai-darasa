import { domainesActifs } from "@/lib/domaines-formateurs";
import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { AuthError, audit, requireUser } from "@/lib/auth";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { TableLiensAbsente, lienDuCours } from "@/lib/db/liens-courts";
import { courrielConfigure, emailInvitationFormation } from "@/lib/email";
import {
  DESTINATAIRES_MAX,
  MESSAGE_INVITATION_MAX,
  lireDestinataires,
} from "@/lib/lien-court";
import { estPayante } from "@/lib/paiement-formation";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Trente messages, cinq à la fois : quelques secondes, parfois davantage.
export const maxDuration = 60;

// ============================================================
// POST { destinataires, message? } — le site envoie le lien court aux
// apprenants, à la place du formateur.
//
// Le bouton d'origine ouvrait la messagerie du poste (`mailto:`) : sans
// messagerie réglée sur l'appareil, il ne se passait rien, et rien ne le
// disait. Ici l'envoi part du serveur, et l'écran apprend ce qu'il est advenu
// de chaque adresse.
//
// C'est un envoi de courriels à des adresses choisies par quelqu'un : la
// porte est donc étroite. Réservé au formateur de la formation ; trente
// adresses par envoi, cinq envois par heure ; le texte libre est court,
// échappé, et le seul lien du message est celui de la formation.
// ============================================================

/** Envois par formateur et par heure. */
const ENVOIS_PAR_HEURE = 5;

export async function POST(req: NextRequest, { params }: { params: { courseId: string } }) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    const me = await requireUser();
    if (me.role === "STUDENT") {
      return NextResponse.json({ error: "Réservé aux formateurs." }, { status: 403 });
    }

    const [cours] = await db
      .select({
        id: schema.courses.id,
        slug: schema.courses.slug,
        orgId: schema.courses.orgId,
        title: schema.courses.title,
        isPublished: schema.courses.isPublished,
        contentJson: schema.courses.contentJson,
      })
      .from(schema.courses)
      .where(eq(schema.courses.id, params.courseId))
      .limit(1);
    // Formation d'un autre organisme : même réponse que si elle n'existait pas.
    if (!cours || (me.role === "PRO_ADMIN" && me.orgId !== cours.orgId)) {
      return NextResponse.json({ error: "Cours introuvable." }, { status: 404 });
    }

    const body = (await req.json().catch(() => ({}))) as { destinataires?: unknown; message?: unknown };
    const { adresses, refusees } = lireDestinataires(
      typeof body.destinataires === "string" ? body.destinataires.slice(0, 20_000) : ""
    );
    const message = (typeof body.message === "string" ? body.message : "")
      .trim()
      .slice(0, MESSAGE_INVITATION_MAX);

    if (adresses.length === 0) {
      return NextResponse.json(
        { error: "Indiquez au moins une adresse e-mail valide.", refusees },
        { status: 400 }
      );
    }
    if (adresses.length > DESTINATAIRES_MAX) {
      return NextResponse.json(
        { error: "Trente adresses au plus par envoi. Envoyez les suivantes dans un second envoi." },
        { status: 400 }
      );
    }

    const lien = await lienDuCours(db, cours.id);
    if (!lien) {
      return NextResponse.json({ error: "Cette formation n'a pas de lien court." }, { status: 404 });
    }

    const payante = estPayante(cours.contentJson as Record<string, unknown> | null);
    const suivi = Boolean(lien.suivi) && !payante;
    // Inviter à une page qui répond « pas encore ouverte », c'est perdre
    // l'apprenant au premier message.
    if (suivi && !cours.isPublished) {
      return NextResponse.json(
        { error: "Publiez la formation avant d'inviter vos apprenants : le lien ne s'ouvre pas encore pour eux." },
        { status: 409 }
      );
    }

    if (!courrielConfigure()) {
      return NextResponse.json(
        { error: "L'envoi de courriels n'est pas réglé sur ce site. Copiez le lien et envoyez-le vous-même." },
        { status: 500 }
      );
    }

    if (!rateLimit(`lien-envoi:${me.id}`, ENVOIS_PAR_HEURE, 60 * 60_000)) {
      return NextResponse.json(
        { error: "Trop d'envois cette heure-ci. Réessayez plus tard, ou copiez le lien." },
        { status: 429 }
      );
    }

    const [organisme] = await db
      .select({ name: schema.organizations.name, slug: schema.organizations.slug })
      .from(schema.organizations)
      .where(eq(schema.organizations.id, cours.orgId))
      .limit(1);

    const { envoyes, echecs } = await emailInvitationFormation({
      to: adresses,
      courseTitle: cours.title,
      organisme: organisme?.name ?? null,
      formateur: me.name || organisme?.name || "Votre formateur",
      repondreA: me.email || null,
      formation: {
        id: cours.id, slug: cours.slug, org_slug: organisme?.slug,
        domaine_actif: !!organisme && domainesActifs().has(organisme.slug),
      },
      code: lien.code,
      message,
      suivi,
    });

    // Ni le code ni les adresses au journal d'audit : le premier ouvre la
    // formation, les secondes figurent déjà, une à une, au journal des envois.
    await audit(me.id, "course.lien_court_envoye", "course", cours.id, {
      title: cours.title,
      envoyes: envoyes.length,
      echecs: echecs.length,
    });

    if (envoyes.length === 0) {
      return NextResponse.json(
        { error: "Aucun courriel n'a pu partir. Réessayez dans quelques minutes, ou copiez le lien.", echecs, refusees },
        { status: 500 }
      );
    }
    return NextResponse.json({ envoyes: envoyes.length, echecs, refusees });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    if (e instanceof TableLiensAbsente) {
      console.error("lien-court envoyer :", e.cause);
      return NextResponse.json({ error: e.message }, { status: 500 });
    }
    console.error("lien-court envoyer :", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}
