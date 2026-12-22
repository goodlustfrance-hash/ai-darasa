// ============================================================
// Fabrication des identifiants d'adresse.
//
// Un lien de partage doit se lire, se dicter au téléphone et se retenir.
// « /ai-darasa/securite-piste-aeroportuaire » dit de quoi il s'agit avant
// même d'être ouvert ; « /share/fb4f90ae-307f-4fa7-b5ae-ed9aa65ef4f0 » ne
// dit rien, et se recopie mal.
// ============================================================

/**
 * Longueur maximale d'un slug de formation.
 *
 * Les intitulés générés par l'IA sont longs — « Co-activité et Métiers Clés
 * en Milieu Aéroportuaire : Maîtriser l'Orchestration des Opérations » fait
 * 94 signes. Au-delà d'une centaine, l'adresse cesse d'être lisible et se
 * fait tronquer dans les résultats de recherche comme dans les messageries.
 * On coupe donc, mais toujours sur un mot entier.
 */
export const LONGUEUR_MAX_SLUG = 80;

/**
 * Transforme un texte libre en segment d'adresse.
 *
 * `normalize("NFD")` sépare chaque lettre de son accent ; la plage retirée
 * ne contient QUE ces signes, si bien que « é » devient « e » et « ç »
 * devient « c » sans qu'aucune autre lettre ne bouge. Tout ce qui n'est ni
 * lettre ni chiffre devient un tiret, et les tirets consécutifs fusionnent.
 */
export function versSlug(texte: string, longueurMax = LONGUEUR_MAX_SLUG): string {
  const base = texte
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    // L'apostrophe disparaît sans laisser de tiret : « l'orchestration »
    // donne « lorchestration » et non « l-orchestration ».
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (base.length <= longueurMax) return base;

  // Couper au dernier tiret avant la limite : un mot tranché en deux se lit
  // plus mal qu'une adresse un peu plus courte.
  const coupe = base.slice(0, longueurMax);
  const dernier = coupe.lastIndexOf("-");
  return (dernier > longueurMax * 0.5 ? coupe.slice(0, dernier) : coupe).replace(/-+$/, "");
}

/**
 * Segments d'adresse que le site utilise déjà à sa racine.
 *
 * La fiche vit à `/<organisation>/<formation>` : une organisation qui
 * s'appellerait « Formations » ou « Contact » entrerait en collision avec
 * une page du site. Next donne toujours la priorité au segment fixe, si
 * bien que l'organisation deviendrait simplement inatteignable — une panne
 * silencieuse. On refuse donc ces noms au moment de les attribuer.
 */
export const SEGMENTS_RESERVES = new Set([
  "about", "admin-pro", "admin-super", "api", "contact", "embed", "faq",
  "formations", "l", "login", "preview", "privacy", "register", "robots.txt",
  "settings", "share", "sitemap.xml", "student", "tarifs", "terms",
  "verify-email", "_next", "public",
]);

/** Ce segment peut-il servir de nom d'organisation dans une adresse ? */
export function segmentDisponible(slug: string): boolean {
  return slug.length > 0 && !SEGMENTS_RESERVES.has(slug);
}

// Services DNS existants et noms d'infrastructure non attribuables.
const SERVICES = new Set([
  "www", "formation", "autodiscover", "autoconfig", "mail", "smtp", "imap",
  "pop", "pop3", "webmail", "ftp", "admin", "ns1", "ns2", "support", "cdn",
]);

export function nomDomaineValide(slug: string): boolean {
  return slug.length <= 63 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
    && segmentDisponible(slug) && !SERVICES.has(slug);
}

// Garder assez de place pour les suffixes en cas d'homonymie.
export function slugOrganisme(nom: string, existants: Iterable<string>): string {
  const base = versSlug(nom, 48) || "organisation";
  return slugUnique(nomDomaineValide(base) ? base : base + "-org", existants);
}

/**
 * Adresse lisible d'une formation, avec repli sur l'identifiant.
 *
 * Une formation sans slug — créée avant leur introduction, ou rattachée à
 * une organisation qui n'en a pas — reste accessible par `/share/<id>`.
 * Mieux vaut une adresse laide qu'un lien mort.
 *
 * Volontairement placée dans ce module sans dépendance : elle sert autant
 * au serveur (plan du site, redirections) qu'au navigateur (catalogue,
 * tableau de bord, bouton « Copier le lien »).
 */
export function cheminFormation(f: {
  id: string;
  slug?: string | null;
  organismeSlug?: string | null;
}): string {
  if (f.slug && f.organismeSlug) return `/${f.organismeSlug}/${f.slug}`;
  return `/share/${f.id}`;
}

/**
 * Rend un slug unique au sein d'un ensemble, en suffixant au besoin.
 *
 * Deux formations d'un même organisme peuvent porter le même intitulé —
 * une reprise d'année, un doublon de travail. La seconde devient « …-2 ».
 */
export function slugUnique(souhaite: string, deja: Iterable<string>): string {
  const pris = new Set(deja);
  const base = souhaite || "formation";
  if (!pris.has(base)) return base;
  for (let n = 2; n < 500; n++) {
    const essai = `${base}-${n}`;
    if (!pris.has(essai)) return essai;
  }
  // Filet de dernier recours : on n'y arrive qu'avec 500 titres identiques.
  return `${base}-${Date.now().toString(36)}`;
}
