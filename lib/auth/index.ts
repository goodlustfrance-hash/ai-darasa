import "server-only";
import bcrypt from "bcryptjs";
import { and, eq, gt, isNull } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { getDb, schema } from "@/lib/db";
import { randomToken, sha256 } from "@/lib/crypto";
import type { DbOrganization, DbUser } from "@/lib/db/schema";

// ============================================================
// Authentification : mots de passe bcrypt + sessions à jeton
// opaque haché, stockées en base et posées en cookie httpOnly.
// ============================================================

const COOKIE = "aidarasa_session";
// Session réelle du Super Admin, mise de côté le temps d'une consultation.
const COOKIE_REEL = "aidarasa_session_reelle";
const SESSION_DAYS = 7;
const BCRYPT_ROUNDS = 12;
const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/**
 * Règles minimales de robustesse du mot de passe.
 *
 * Vérification purement locale, donc toujours disponible. Le contrôle des
 * fuites connues, qui dépend d'un service tiers, est traité séparément par
 * `motDePasseCompromis` — un service injoignable ne doit pas empêcher une
 * inscription, une règle de longueur si.
 *
 * `contexte` reçoit l'email et le nom : un mot de passe qui contient l'un ou
 * l'autre est le premier essai de qui connaît la personne, et il passait
 * jusqu'ici toutes les règles de complexité.
 */
export function validatePassword(password: string, contexte?: string[]): string | null {
  if (password.length < 10) return "Le mot de passe doit contenir au moins 10 caractères.";
  if (password.length > 200) return "Le mot de passe ne doit pas dépasser 200 caractères.";
  if (!/[a-z]/.test(password)) return "Ajoutez au moins une minuscule.";
  if (!/[A-Z]/.test(password)) return "Ajoutez au moins une majuscule.";
  if (!/[0-9]/.test(password)) return "Ajoutez au moins un chiffre.";

  const minuscule = password.toLowerCase();
  for (const brut of contexte ?? []) {
    // On ne retient que des fragments significatifs : « ai » ou « le »
    // apparaissent partout et rejetteraient des mots de passe corrects.
    for (const fragment of String(brut).toLowerCase().split(/[^a-z0-9]+/)) {
      if (fragment.length >= 4 && minuscule.includes(fragment)) {
        return "Le mot de passe ne doit pas reprendre votre nom ni votre adresse email.";
      }
    }
  }
  return null;
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: "SUPER_ADMIN" | "PRO_ADMIN" | "STUDENT";
  status: "PENDING" | "ACTIVE" | "REJECTED" | "SUSPENDED";
  orgId: string | null;
  permissions: string[];
  organization: DbOrganization | null;
}

/** Crée une session et pose le cookie httpOnly. */
export async function createSession(userId: string): Promise<void> {
  const db = getDb();
  if (!db) throw new Error("Base de données non configurée");

  const token = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000);
  const h = headers();

  await db.insert(schema.sessions).values({
    userId,
    tokenHash: sha256(token),
    expiresAt,
    userAgent: h.get("user-agent")?.slice(0, 300) ?? null,
    ipAddress: h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
  });

  cookies().set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

// ---------------------------------------------------------------
// Consultation d'un compte par le Super Admin.
//
// Il ne peut ni lire les mots de passe ni s'inventer un accès : la seule
// manière honnête d'aller voir ce que voit un formateur ou un étudiant est
// d'ouvrir une session à son nom, en mettant la sienne de côté. Chaque
// bascule est tracée dans le journal d'audit, et le retour est immédiat.
// ---------------------------------------------------------------

/** Ouvre une session au nom d'un autre compte, en gardant la sienne. */
export async function debuterConsultation(cibleId: string): Promise<void> {
  const jetonReel = cookies().get(COOKIE)?.value;
  if (!jetonReel) throw new Error("Session absente.");

  const expire = new Date(Date.now() + SESSION_DAYS * 86400_000);
  cookies().set(COOKIE_REEL, jetonReel, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expire,
  });

  // La session du Super Admin n'est pas révoquée : elle attend le retour.
  await createSession(cibleId);
}

/** Referme la consultation et rend la main au Super Admin. */
export async function finirConsultation(): Promise<boolean> {
  const jetonReel = cookies().get(COOKIE_REEL)?.value;
  if (!jetonReel) return false;

  const db = getDb();
  const jetonEmprunte = cookies().get(COOKIE)?.value;
  if (db && jetonEmprunte) {
    await db
      .update(schema.sessions)
      .set({ revokedAt: new Date() })
      .where(eq(schema.sessions.tokenHash, sha256(jetonEmprunte)));
  }

  cookies().set(COOKIE, jetonReel, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: new Date(Date.now() + SESSION_DAYS * 86400_000),
  });
  cookies().delete(COOKIE_REEL);
  return true;
}

/** Le compte affiché est-il consulté par un Super Admin ? */
export function enConsultation(): boolean {
  return Boolean(cookies().get(COOKIE_REEL)?.value);
}

/** Le Super Admin derrière une consultation, ou null. */
export async function superAdminEnConsultation(): Promise<SessionUser | null> {
  const jeton = cookies().get(COOKIE_REEL)?.value;
  if (!jeton) return null;
  return utilisateurParJeton(jeton);
}

/** Utilisateur courant, ou null. Ne lève jamais. */
export async function getCurrentUser(): Promise<SessionUser | null> {
  const db = getDb();
  if (!db) return null;

  const token = cookies().get(COOKIE)?.value;
  if (!token) return null;
  return utilisateurParJeton(token);
}

/** Résout un jeton de session en utilisateur. Ne lève jamais. */
async function utilisateurParJeton(token: string): Promise<SessionUser | null> {
  const db = getDb();
  if (!db) return null;

  try {
    const rows = await db
      .select({ user: schema.users, org: schema.organizations })
      .from(schema.sessions)
      .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
      .leftJoin(schema.organizations, eq(schema.organizations.id, schema.users.orgId))
      .where(
        and(
          eq(schema.sessions.tokenHash, sha256(token)),
          isNull(schema.sessions.revokedAt),
          gt(schema.sessions.expiresAt, new Date())
        )
      )
      .limit(1);

    const row = rows[0];
    if (!row) return null;

    return {
      id: row.user.id,
      email: row.user.email,
      name: row.user.name,
      role: row.user.role,
      status: row.user.status,
      orgId: row.user.orgId,
      permissions: row.user.permissions ?? [],
      organization: row.org ?? null,
    };
  } catch {
    return null;
  }
}

/** Révoque la session courante et efface le cookie. */
export async function destroySession(): Promise<void> {
  const db = getDb();
  const token = cookies().get(COOKIE)?.value;
  if (db && token) {
    await db
      .update(schema.sessions)
      .set({ revokedAt: new Date() })
      .where(eq(schema.sessions.tokenHash, sha256(token)));
  }
  // Se déconnecter depuis un compte consulté doit tout fermer : laisser la
  // session du Super Admin en réserve rouvrirait son accès au coup suivant.
  cookies().delete(COOKIE_REEL);
  cookies().delete(COOKIE);
}

// ---------- Protection contre le bourrage d'identifiants ----------

export function isLocked(user: DbUser): boolean {
  return Boolean(user.lockedUntil && user.lockedUntil.getTime() > Date.now());
}

export async function registerFailedLogin(user: DbUser): Promise<void> {
  const db = getDb();
  if (!db) return;
  const count = user.failedLoginCount + 1;
  await db
    .update(schema.users)
    .set({
      failedLoginCount: count,
      lockedUntil:
        count >= MAX_FAILED_LOGINS ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null,
    })
    .where(eq(schema.users.id, user.id));
}

export async function registerSuccessfulLogin(userId: string): Promise<void> {
  const db = getDb();
  if (!db) return;
  await db
    .update(schema.users)
    .set({ failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() })
    .where(eq(schema.users.id, userId));
}

// ---------- Contrôle d'accès ----------

export class AuthError extends Error {}

/** Exige un utilisateur actif. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new AuthError("Non authentifié");
  if (user.status !== "ACTIVE") throw new AuthError("Compte non validé");
  return user;
}

export async function requireSuperAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "SUPER_ADMIN") throw new AuthError("Réservé au Super Admin");
  return user;
}

/** Exige un Admin PRO (ou un Super Admin, qui a tous les droits). */
export async function requireProAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "PRO_ADMIN" && user.role !== "SUPER_ADMIN") {
    throw new AuthError("Réservé aux administrateurs");
  }
  return user;
}

/** Vérifie qu'un Admin PRO agit bien sur sa propre organisation. */
export function assertOwnsOrg(user: SessionUser, orgId: string | null): void {
  if (user.role === "SUPER_ADMIN") return;
  if (!orgId || user.orgId !== orgId) {
    throw new AuthError("Accès refusé à cette organisation");
  }
}

// ---------- Journal d'audit ----------

export async function audit(
  actorId: string | null,
  action: string,
  targetType: string,
  targetId?: string,
  metadata?: Record<string, unknown>
): Promise<void> {
  const db = getDb();
  if (!db) return;
  try {
    await db.insert(schema.auditLog).values({
      actorId,
      action,
      targetType,
      targetId: targetId ?? null,
      metadata: metadata ?? null,
      ipAddress: headers().get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
    });
  } catch {
    // Le journal ne doit jamais faire échouer l'action métier
  }
}
