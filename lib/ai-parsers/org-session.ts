import "server-only";
import { getCurrentUser } from "@/lib/auth";

// ============================================================
// Organisation dont les clés API paient la génération.
//
// Elle vient de la SESSION, jamais du navigateur. Un identifiant venu du
// client permettrait de consommer les clés d'une autre organisation — et
// c'est exactement ce qui arrivait : le générateur recevait `org_id`, le
// sélecteur « pour quelle organisation » du Super Admin le remplissait avec
// la première organisation de la liste, et la génération partait sur la clé
// Mistral d'un client au lieu de la clé Gemini de la plateforme.
//
// Le Super Admin génère TOUJOURS avec les clés de la plateforme, même quand
// il crée un cours destiné à une organisation cliente : l'organisation
// destinataire est propriétaire du cours, elle n'est pas payeuse de la
// génération.
// ============================================================

export interface ContexteGeneration {
  /** Organisation à débiter, ou null pour la plateforme */
  orgId: string | null;
  /** Libellé affichable de la provenance des clés */
  libelle: string;
}

export async function contexteDeGeneration(): Promise<ContexteGeneration> {
  try {
    const me = await getCurrentUser();
    if (!me) return { orgId: null, libelle: "la plateforme" };
    if (me.role === "SUPER_ADMIN") return { orgId: null, libelle: "la plateforme" };
    return {
      orgId: me.orgId ?? null,
      libelle: me.organization?.name ?? "votre organisation",
    };
  } catch {
    return { orgId: null, libelle: "la plateforme" };
  }
}

/** Organisation à débiter pour la session en cours. */
export async function orgDeLaSession(): Promise<string | null> {
  return (await contexteDeGeneration()).orgId;
}
