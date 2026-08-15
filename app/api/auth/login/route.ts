import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import {
  audit,
  createSession,
  isLocked,
  registerFailedLogin,
  registerSuccessfulLogin,
  verifyPassword,
} from "@/lib/auth";
import { getIp, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

// ============================================================
// POST /api/auth/login
// Refuse toute connexion tant que le compte n'est pas validé.
// ============================================================

const GENERIC_ERROR = "Email ou mot de passe incorrect.";

// ── Limites de tentatives ───────────────────────────────────────────────
//
// Le verrouillage par compte existait déjà : 5 échecs, puis 15 minutes de
// blocage. Il protège UN compte visé, mais pas la plateforme — rien
// n'empêchait de tester un même mot de passe très répandu sur des milliers
// d'adresses, chacune restant sous son propre seuil de 5.
//
// Deux limites par adresse IP viennent donc s'y ajouter :
//   • 10 échecs en 15 minutes, quel que soit le compte visé ;
//   • 30 tentatives en 15 minutes au total, réussites comprises, pour
//     couvrir aussi l'énumération d'adresses.
//
// Les seuils laissent largement la place à quelqu'un qui cherche lequel de
// ses mots de passe il a utilisé, tout en rendant le balayage inopérant.
// Le compteur vit en mémoire du processus : un redémarrage le remet à zéro,
// et le verrouillage par compte, lui, est en base — les deux se complètent.
const ECHECS_PAR_IP = 10;
const TENTATIVES_PAR_IP = 30;
const FENETRE_MS = 15 * 60_000;

export async function POST(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json(
      { error: "Base de données non configurée. Renseignez DATABASE_URL dans .env." },
      { status: 503 }
    );
  }
  const db = getDb()!;

  const ip = getIp(req);
  if (!rateLimit(`login-total:${ip}`, TENTATIVES_PAR_IP, FENETRE_MS)) {
    await audit(null, "user.login_throttled", "user", undefined, { ip, motif: "volume" });
    return NextResponse.json(
      { error: "Trop de tentatives depuis cette adresse. Réessayez dans quelques minutes." },
      { status: 429 }
    );
  }

  /** Consomme un jeton d'échec ; `false` quand le seuil est atteint. */
  const echecAutorise = () => rateLimit(`login-echec:${ip}`, ECHECS_PAR_IP, FENETRE_MS);

  try {
    const body = await req.json();
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    if (!email || !password) {
      return NextResponse.json({ error: GENERIC_ERROR }, { status: 401 });
    }

    const [user] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, email))
      .limit(1);

    // Message identique compte inexistant / mot de passe faux : pas d'énumération
    //
    // Le journal, lui, distingue les deux : c'est ce qui permet de voir la
    // différence entre une personne qui se trompe d'adresse et un balayage de
    // comptes. Seul le succès était tracé jusqu'ici — une attaque par force
    // brute ne laissait donc aucune trace, et seule sa réussite se voyait.
    if (!user) {
      await audit(null, "user.login_failed", "user", undefined, {
        email,
        raison: "compte inconnu",
      });
      if (!echecAutorise()) {
        return NextResponse.json(
          { error: "Trop d'échecs depuis cette adresse. Réessayez dans quelques minutes." },
          { status: 429 }
        );
      }
      return NextResponse.json({ error: GENERIC_ERROR }, { status: 401 });
    }

    if (isLocked(user)) {
      await audit(user.id, "user.login_blocked", "user", user.id, {
        email,
        raison: "compte verrouillé après échecs répétés",
      });
      return NextResponse.json(
        { error: "Compte temporairement verrouillé après plusieurs échecs. Réessayez dans quelques minutes." },
        { status: 429 }
      );
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      await registerFailedLogin(user);
      await audit(user.id, "user.login_failed", "user", user.id, {
        email,
        raison: "mot de passe invalide",
      });
      if (!echecAutorise()) {
        return NextResponse.json(
          { error: "Trop d'échecs depuis cette adresse. Réessayez dans quelques minutes." },
          { status: 429 }
        );
      }
      return NextResponse.json({ error: GENERIC_ERROR }, { status: 401 });
    }

    // Adresse non confirmée : la barrière passe AVANT celle du statut.
    //
    // Elle répond à une question différente de la validation par un
    // formateur : celle-ci dit « cette personne a sa place ici », la
    // confirmation dit « cette adresse est bien la sienne ». Un compte ouvert
    // au nom d'un tiers franchissait la seconde sans jamais franchir la
    // première. Les comptes antérieurs à cette mesure ont été marqués
    // vérifiés — la règle ne vaut que pour les inscriptions nouvelles.
    if (!user.emailVerifiedAt) {
      await audit(user.id, "user.login_refused", "user", user.id, {
        email,
        raison: "adresse email non confirmée",
      });
      return NextResponse.json(
        {
          error:
            "Confirmez d'abord votre adresse email. Le lien vous a été envoyé à l'inscription ; vous pouvez en demander un nouveau.",
          unverified: true,
        },
        { status: 403 }
      );
    }

    if (user.status === "PENDING") {
      return NextResponse.json(
        {
          error:
            user.role === "PRO_ADMIN"
              ? "Votre compte attend la validation du Super Admin."
              : "Votre compte attend la validation de votre formateur.",
          pending: true,
        },
        { status: 403 }
      );
    }
    if (user.status === "REJECTED") {
      return NextResponse.json(
        { error: `Demande refusée${user.rejectionReason ? ` : ${user.rejectionReason}` : "."}` },
        { status: 403 }
      );
    }
    // Mot de passe JUSTE sur un compte suspendu : c'est le signal le plus net
    // qu'un identifiant en circulation a été repris. Il mérite une trace.
    if (user.status === "SUSPENDED") {
      await audit(user.id, "user.login_refused", "user", user.id, {
        email,
        statut: "SUSPENDED",
        note: "mot de passe correct sur un compte suspendu",
      });
      return NextResponse.json({ error: "Ce compte est suspendu." }, { status: 403 });
    }

    await registerSuccessfulLogin(user.id);
    await createSession(user.id);
    await audit(user.id, "user.login", "user", user.id);

    return NextResponse.json({
      ok: true,
      user: { id: user.id, name: user.name, role: user.role, orgId: user.orgId },
      redirect:
        user.role === "SUPER_ADMIN"
          ? "/admin-super"
          : user.role === "PRO_ADMIN"
            ? "/admin-pro"
            : "/student",
    });
  } catch (e) {
    console.error("login error:", e);
    return NextResponse.json({ error: "Erreur lors de la connexion." }, { status: 500 });
  }
}
