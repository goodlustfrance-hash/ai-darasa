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

/** Règles minimales de robustesse du mot de passe. */
export function validatePassword(password: string): string | null {
  if (password.length < 10) return "Le mot de passe doit contenir au moins 10 caractères.";
  if (!/[a-z]/.test(password)) return "Ajoutez au moins une minuscule.";
  if (!/[A-Z]/.test(password)) return "Ajoutez au moins une majuscule.";
  if (!/[0-9]/.test(password)) return "Ajoutez au moins un chiffre.";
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

/** Utilisateur courant, ou null. Ne lève jamais. */
export async function getCurrentUser(): Promise<SessionUser | null> {
  const db = getDb();
  if (!db) return null;

  const token = cookies().get(COOKIE)?.value;
  if (!token) return null;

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
