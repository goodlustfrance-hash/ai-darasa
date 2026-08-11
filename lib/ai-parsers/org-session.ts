import "server-only";
import { getCurrentUser } from "@/lib/auth";

// ============================================================
// Organisation à créditer pour une génération.
//
// Elle vient de la SESSION, jamais du navigateur. L'ancien code lisait
// `org_id` dans le corps de la requête, alimenté par le localStorage :
// tant que la session n'était pas résolue il valait « org-acme », valeur
// de démonstration qui ne correspond à aucune organisation — les clés de
// l'Admin PRO n'étaient donc jamais trouvées et la génération retombait
// sur celles du Super Admin. Un identifiant venu du client permettrait
// en outre de consommer les clés d'une autre organisation.
//
// Seul le Super Admin peut viser une organisation précise, puisqu'il
// crée des cours pour n'importe laquelle.
// ============================================================

export async function orgDeLaSession(orgIdDuClient: unknown): Promise<string | null> {
  try {
    const me = await getCurrentUser();
    if (!me) return null;
    if (me.role === "SUPER_ADMIN") {
      const demande = typeof orgIdDuClient === "string" ? orgIdDuClient.trim() : "";
      return demande || me.orgId || null;
    }
    return me.orgId ?? null;
  } catch {
    return null;
  }
}
