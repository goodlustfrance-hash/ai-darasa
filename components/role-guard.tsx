"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { useServerRole } from "@/lib/role";

// ============================================================
// Chaque espace à son rôle.
//
// Rien n'empêchait un étudiant d'ouvrir /admin-pro/approvals ou
// /admin-super/clients : les pages du tableau de bord se contentaient
// d'appeler leurs API. Certaines répondaient — la file de validation en
// particulier — et l'étudiant se retrouvait devant l'écran de son formateur.
//
// Les API refusent désormais ces appels ; ce garde-fou évite en plus
// d'afficher une page qui n'aurait, de toute façon, rien à montrer.
//
// La redirection n'a lieu qu'une fois le rôle CONFIRMÉ par le serveur : en
// mode démo, ou tant que la réponse se fait attendre, on ne touche à rien.
// ============================================================

function autorise(pathname: string, role: string): boolean {
  if (pathname.startsWith("/admin-super")) return role === "SUPER_ADMIN";
  // Le Super Admin dispose aussi de tous les outils PRO (Course Builder,
  // marque blanche, analytics…) : son menu y renvoie directement.
  if (pathname.startsWith("/admin-pro")) return role === "SUPER_ADMIN" || role === "PRO_ADMIN";
  return true;
}

/** Où renvoyer quelqu'un qui n'a rien à faire ici. */
function accueilDe(role: string): string {
  if (role === "SUPER_ADMIN") return "/admin-super";
  if (role === "PRO_ADMIN") return "/admin-pro";
  return "/student";
}

export function RoleGuard() {
  const pathname = usePathname();
  const router = useRouter();
  const role = useServerRole();

  React.useEffect(() => {
    if (!role) return;
    if (autorise(pathname, role)) return;
    router.replace(accueilDe(role));
  }, [pathname, role, router]);

  return null;
}
