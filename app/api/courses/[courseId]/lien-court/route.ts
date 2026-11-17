import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { AuthError, audit, requireUser } from "@/lib/auth";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { TableLiensAbsente, creerLien, effacerLiens, lienDuCours } from "@/lib/db/liens-courts";
import { cheminLienCourt } from "@/lib/lien-court";
import { estPayante } from "@/lib/paiement-formation";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// Le lien court d'une formation.
//
//   GET    → le lien existant, ou `null`
//   POST   → le crée (ou rend celui qui existe : un seul lien par formation)
//   DELETE → le désactive — l'adresse déjà envoyée ne mène plus nulle part
//
// Réservé au formateur de l'organisme qui porte la formation, et au Super
// Admin. Qui reçoit le lien lit la formation sans compte : le créer est un
// acte du formateur, consigné au journal, jamais un effet de bord.
// ============================================================

async function contexte(courseId: string) {
  const db = getDb()!;
  const me = await requireUser();
  if (me.role === "STUDENT") {
    return { refus: NextResponse.json({ error: "Réservé aux formateurs." }, { status: 403 }) } as const;
  }
  const [cours] = await db
    .select({
      id: schema.courses.id,
      orgId: schema.courses.orgId,
      title: schema.courses.title,
      contentJson: schema.courses.contentJson,
    })
    .from(schema.courses)
    .where(eq(schema.courses.id, courseId))
    .limit(1);
  // Formation d'un autre organisme : même réponse que si elle n'existait pas.
  if (!cours || (me.role === "PRO_ADMIN" && me.orgId !== cours.orgId)) {
    return { refus: NextResponse.json({ error: "Cours introuvable." }, { status: 404 }) } as const;
  }
  return { db, me, cours } as const;
}

function reponse(
  lien: { code: string; createdAt: Date } | null,
  contentJson: Record<string, unknown> | null | undefined
) {
  return NextResponse.json({
    lien: lien
      ? { code: lien.code, chemin: cheminLienCourt(lien.code), cree_le: lien.createdAt.toISOString() }
      : null,
    // L'écran le dit avant l'envoi : le lien d'une formation payante mène à
    // sa fiche d'inscription, pas à son contenu.
    payante: estPayante(contentJson),
  });
}

function erreur(e: unknown, quoi: string) {
  if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
  if (e instanceof TableLiensAbsente) {
    console.error(`lien-court ${quoi} :`, e.cause);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
  console.error(`lien-court ${quoi} :`, e);
  return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
}

const SANS_BASE = () =>
  NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });

export async function GET(_req: NextRequest, { params }: { params: { courseId: string } }) {
  if (!isDbConfigured()) return SANS_BASE();
  try {
    const c = await contexte(params.courseId);
    if ("refus" in c) return c.refus;
    return reponse(await lienDuCours(c.db, c.cours.id), c.cours.contentJson as Record<string, unknown>);
  } catch (e) {
    return erreur(e, "GET");
  }
}

export async function POST(_req: NextRequest, { params }: { params: { courseId: string } }) {
  if (!isDbConfigured()) return SANS_BASE();
  try {
    const c = await contexte(params.courseId);
    if ("refus" in c) return c.refus;

    if (!rateLimit(`lien-court:${c.me.id}`, 30, 60 * 60_000)) {
      return NextResponse.json(
        { error: "Trop de liens créés cette heure-ci. Réessayez plus tard." },
        { status: 429 }
      );
    }

    const avant = await lienDuCours(c.db, c.cours.id);
    const lien = avant ?? (await creerLien(c.db, { courseId: c.cours.id, orgId: c.cours.orgId, userId: c.me.id }));
    if (!avant) {
      // Le code ne va pas au journal : le journal se lit, le code ouvre la formation.
      await audit(c.me.id, "course.lien_court_cree", "course", c.cours.id, { title: c.cours.title });
    }
    return reponse(lien, c.cours.contentJson as Record<string, unknown>);
  } catch (e) {
    return erreur(e, "POST");
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: { courseId: string } }) {
  if (!isDbConfigured()) return SANS_BASE();
  try {
    const c = await contexte(params.courseId);
    if ("refus" in c) return c.refus;

    const avant = await lienDuCours(c.db, c.cours.id);
    if (avant) {
      await effacerLiens(c.db, c.cours.id);
      // `effacerLiens` ne lève pas : on vérifie que le lien est bien parti
      // avant de l'annoncer. Un lien qu'on croit coupé et qui ouvre encore la
      // formation est la pire des issues.
      if (await lienDuCours(c.db, c.cours.id)) {
        return NextResponse.json(
          { error: "Le lien n'a pas pu être désactivé. Réessayez." },
          { status: 500 }
        );
      }
      await audit(c.me.id, "course.lien_court_desactive", "course", c.cours.id, { title: c.cours.title });
    }
    return reponse(null, c.cours.contentJson as Record<string, unknown>);
  } catch (e) {
    return erreur(e, "DELETE");
  }
}
