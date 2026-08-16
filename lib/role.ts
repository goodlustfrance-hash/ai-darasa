"use client";

import * as React from "react";
import type { UserRole } from "./types";

// ============================================================
// Rôle actif de la session (mode démo). Défini depuis /login,
// il détermine l'espace d'administration et les droits affichés.
// En production → lu depuis la table `users` de Neon via lib/auth/index.ts.
// ============================================================

const KEY = "ai-darasa-role";

export function getRole(): UserRole {
  if (typeof window === "undefined") return "PRO_ADMIN";
  const v = localStorage.getItem(KEY);
  return v === "SUPER_ADMIN" || v === "PRO_ADMIN" || v === "STUDENT" ? v : "PRO_ADMIN";
}

export function setRole(role: UserRole) {
  try {
    localStorage.setItem(KEY, role);
  } catch {}
}

/** Base de l'espace d'administration correspondant au rôle. */
export function adminBaseFor(role: UserRole): string {
  return role === "SUPER_ADMIN" ? "/admin-super" : "/admin-pro";
}

/**
 * Rôle de la session serveur, mutualisé entre tous les appelants :
 * `useRole()` est monté par plusieurs composants à la fois (coque,
 * barre latérale, pages) et sans cela chacun déclencherait sa propre
 * requête vers /api/auth/me au chargement.
 */
export interface UtilisateurSession {
  role?: string;
  name?: string;
  email?: string;
  orgId?: string | null;
}

let sessionRolePromise: Promise<UtilisateurSession | null> | null = null;

/**
 * Oublie la session mémorisée.
 *
 * Cette promesse vit au niveau du module : elle survit aux navigations
 * internes de Next. Après une déconnexion suivie d'une reconnexion sans
 * rechargement complet, `useRole()` rejouait donc la réponse de l'ANCIEN
 * compte et réécrivait son rôle par-dessus le nouveau — d'où l'ancien
 * administrateur (voire le Super Admin) affiché à un étudiant.
 */
export function clearSessionCache() {
  sessionRolePromise = null;
}

/**
 * Efface ce que le navigateur garde du compte précédent.
 *
 * La marque blanche n'est PAS effacée : elle est rangée par organisation
 * (voir branding-provider) et la supprimer ferait perdre à l'Admin PRO le
 * logo et les couleurs qu'il a configurés.
 */
export function clearLocalSession() {
  clearSessionCache();
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(ORG_KEY);
  } catch {}
}

/**
 * Organisation de la session serveur — `null` si le compte n'en a pas.
 * Sans base de données (mode démo), on retombe sur l'organisation active
 * choisie localement.
 */
export async function sessionOrgId(): Promise<string | null> {
  const user = await fetchSessionUser();
  if (user) return user.orgId ?? null;
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(ORG_KEY);
  } catch {
    return null;
  }
}

/**
 * Session serveur, une seule requête pour toute la page.
 *
 * Exportée parce que l'en-tête public en a besoin lui aussi : sans le
 * partage, chaque composant qui veut savoir « qui est là » ajoute son
 * propre aller-retour vers /api/auth/me au chargement.
 */
export function fetchSessionUser(): Promise<UtilisateurSession | null> {
  if (!sessionRolePromise) {
    sessionRolePromise = fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { user?: UtilisateurSession }) => d?.user ?? null)
      .catch(() => null);
  }
  return sessionRolePromise;
}

/**
 * Hook : rôle actif, résolu après montage (évite les écarts SSR).
 *
 * Le localStorage donne un affichage instantané, mais il n'est rempli
 * qu'au passage par /login : sur un second appareil (mobile) il est vide
 * et `getRole()` retombe sur PRO_ADMIN. Un Super Admin y perdait alors
 * l'accès à ses rubriques (Clients PRO, Comptes, Pages du site,
 * Coordonnées…). On réconcilie donc avec la session serveur, qui fait foi.
 */
export function useRole(): UserRole {
  const [role, setRoleState] = React.useState<UserRole>("PRO_ADMIN");

  React.useEffect(() => {
    setRoleState(getRole()); // affichage immédiat, sans attendre le réseau

    let cancelled = false;
    fetchSessionUser().then((user) => {
      if (cancelled || !user) return; // mode démo ou session absente
      const serverRole = user.role;
      if (serverRole !== "SUPER_ADMIN" && serverRole !== "PRO_ADMIN" && serverRole !== "STUDENT") {
        return; // on garde ce que dit le localStorage
      }
      setRole(serverRole);
      setRoleState(serverRole);
      // Le Super Admin choisit son organisation à la main : ne pas l'écraser.
      // Pour les autres, l'organisation du serveur fait foi — et si le compte
      // n'en a aucune, celle du compte précédent doit disparaître.
      if (serverRole !== "SUPER_ADMIN") {
        if (user.orgId) {
          setActiveOrg(user.orgId);
        } else {
          try {
            localStorage.removeItem(ORG_KEY);
          } catch {}
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  return role;
}

/**
 * Rôle CONFIRMÉ par le serveur — `null` tant qu'il n'a pas répondu, et en
 * mode démo où il n'y a pas de session.
 *
 * `useRole()` ne convient pas pour décider d'une redirection : il affiche
 * « PRO_ADMIN » par défaut, le temps de l'aller-retour. S'y fier renverrait
 * un Super Admin hors de ses propres écrans pendant une fraction de seconde.
 */
export function useServerRole(): UserRole | null {
  const [role, setRole] = React.useState<UserRole | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    fetchSessionUser().then((user) => {
      if (cancelled || !user) return;
      const r = user.role;
      if (r === "SUPER_ADMIN" || r === "PRO_ADMIN" || r === "STUDENT") setRole(r);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return role;
}

/** Organisation active (le Super Admin peut en changer). */
const ORG_KEY = "ai-darasa-active-org";

export function getActiveOrg(): string {
  if (typeof window === "undefined") return "org-acme";
  return localStorage.getItem(ORG_KEY) ?? "org-acme";
}

export function setActiveOrg(orgId: string) {
  try {
    localStorage.setItem(ORG_KEY, orgId);
  } catch {}
}
