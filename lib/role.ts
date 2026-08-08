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

/** Hook : rôle actif, résolu après montage (évite les écarts SSR). */
export function useRole(): UserRole {
  const [role, setRoleState] = React.useState<UserRole>("PRO_ADMIN");
  React.useEffect(() => setRoleState(getRole()), []);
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
