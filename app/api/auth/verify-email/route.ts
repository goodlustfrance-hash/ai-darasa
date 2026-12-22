import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { cheminLecteur } from "@/lib/lien-court";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { audit } from "@/lib/auth";
import { getIp, rateLimit } from "@/lib/rate-limit";
import { consommerVerification, preparerVerification } from "@/lib/verification-email";
import { emailVerificationAdresse } from "@/lib/email";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// POST /api/auth/verify-email   { token }   → confirme l'adresse
// PUT  /api/auth/verify-email   { email }   → renvoie un lien
//
// La confirmation est en POST et non en GET : les antivirus et les
// prévisualiseurs de messagerie suivent les liens automatiquement, et
// consommeraient le jeton avant que la personne n'ait cliqué. La page
// /verify-email appelle donc cette route depuis le navigateur.
// ============================================================

export async function POST(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  // Le jeton fait 32 octets aléatoires : le deviner est hors de portée. La
  // limite est là contre le volume, pas contre la devinette.
  if (!rateLimit(`verify:${getIp(req)}`, 20, 15 * 60_000)) {
    return NextResponse.json({ error: "Trop de tentatives. Réessayez plus tard." }, { status: 429 });
  }

  const body = await req.json().catch(() => ({}));
  const jeton = String(body.token ?? "").trim();
  if (!jeton) return NextResponse.json({ error: "Lien incomplet." }, { status: 400 });

  const r = await consommerVerification(jeton);
  if (!r.ok) {
    const messages = {
      inconnu: "Ce lien n'est pas valide. Il a peut-être déjà servi.",
      expire: "Ce lien a expiré. Demandez-en un nouveau ci-dessous.",
      deja: "Cette adresse est déjà confirmée. Vous pouvez vous connecter.",
    };
    return NextResponse.json(
      { error: messages[r.motif], motif: r.motif },
      { status: r.motif === "deja" ? 200 : 400 }
    );
  }

  const compte = { ok: true, email: r.email };
  if (r.status === "ACTIVE" && r.role === "STUDENT") {
    const { enrollments, courses, organizations } = schema;
    const acces = await getDb()!.select({ id: courses.id })
      .from(enrollments)
      .innerJoin(courses, eq(courses.id, enrollments.courseId))
      .innerJoin(organizations, eq(organizations.id, courses.orgId))
      .where(and(eq(enrollments.userId, r.userId), eq(enrollments.status, "APPROVED"),
        eq(courses.isPublished, true), eq(organizations.status, "ACTIVE")))
      .limit(2)
      // L'adresse est déjà confirmée. Une panne de lecture des cours ne doit
      // pas afficher un échec ni demander de réutiliser le jeton.
      .catch(() => []);
    if (acces.length) return NextResponse.json({
      ...compte,
      message: acces.length === 1
        ? "Vous pouvez accéder directement à votre formation. Si nécessaire, connectez-vous avec l’adresse que vous venez de confirmer."
        : "Vos formations sont disponibles dans votre espace apprenant.",
      destination: acces.length === 1 ? cheminLecteur(acces[0].id) : "/student",
    });
  }

  const message = r.status === "PENDING"
    ? "Adresse confirmée. Votre compte doit maintenant être validé avant la première connexion."
    : r.status === "ACTIVE" ? "Vous pouvez maintenant vous connecter."
    : "Pour toute question sur votre accès, contactez votre organisme de formation.";
  return NextResponse.json({ ...compte, message });
}

export async function PUT(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  // Renvoi d'un lien : plus strict, chaque appel déclenche un email.
  if (!rateLimit(`verify-renvoi:${getIp(req)}`, 3, 15 * 60_000)) {
    return NextResponse.json(
      { error: "Trop de demandes. Réessayez dans quelques minutes." },
      { status: 429 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const email = String(body.email ?? "").trim().toLowerCase();

  // Réponse identique quoi qu'il arrive : dire « adresse inconnue » ici
  // transformerait ce formulaire en outil pour savoir qui possède un compte.
  const reponse = NextResponse.json({
    ok: true,
    message: "Si un compte existe pour cette adresse et n'est pas confirmé, un lien vient d'être envoyé.",
  });
  if (!email) return reponse;

  try {
    const db = getDb()!;
    const [user] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, email))
      .limit(1);
    if (!user || user.emailVerifiedAt) return reponse;

    const jeton = await preparerVerification(user.id);
    if (jeton) {
      await emailVerificationAdresse({ to: user.email, name: user.name, token: jeton });
      await audit(user.id, "user.verification_resent", "user", user.id, { email });
    }
  } catch (e) {
    console.error("verify-email PUT error:", e);
  }
  return reponse;
}
