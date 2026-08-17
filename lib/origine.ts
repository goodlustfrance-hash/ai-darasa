// ============================================================
// Adresse de référence du site, vue depuis le navigateur.
//
// POURQUOI CE MODULE. `window.location.origin` donne l'adresse de l'ONGLET,
// qui n'est pas forcément celle qui fait foi. Le site répond sur deux noms —
// `aidarasa.com` et `www.aidarasa.com` — mais depuis le 17 août 2026, `www`
// renvoie vers le nom nu par une redirection permanente, posée pour qu'un
// moteur de recherche ne voie qu'un seul site.
//
// Un navigateur suit cette redirection sans qu'on le remarque. Un SERVICE
// TIERS, non : la visionneuse Microsoft, qui va chercher le document
// elle-même pour afficher un PowerPoint, reçoit le 301 et abandonne. Un
// formateur ayant ouvert l'éditeur sur `www` voyait donc ses présentations
// refuser de s'afficher, sans le moindre message — et la cause était une
// correction de référencement, à l'autre bout du système.
//
// Le nettoyage existait déjà, recopié à la main en deux endroits et absent
// des quatre autres, dont les exports. D'où ce module : une seule règle,
// appliquée partout où une adresse absolue quitte le site.
// ============================================================

/**
 * Origine à employer pour fabriquer une adresse absolue.
 *
 * Rend `""` hors navigateur, ce que les appelants traitent déjà comme
 * « adresse relative, on ne peut pas mieux faire ».
 */
export function origineCanonique(): string {
  if (typeof window === "undefined") return "";
  return window.location.origin.replace("://www.", "://");
}
