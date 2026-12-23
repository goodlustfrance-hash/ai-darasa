import "server-only";
import { and, eq, inArray, lt, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";

// ============================================================
// Ménage des fichiers importés.
//
// Supprimer une formation n'effaçait que sa ligne dans `courses`. Ses
// fichiers — images, PDF, diapositives, illustrations extraites des
// supports — restaient dans `media` POUR TOUJOURS, sans plus rien pour les
// désigner. La base grossissait à chaque essai, et rien ne redescendait
// jamais. C'est d'autant plus sensible que `media` pèse à elle seule la
// plus grande part du volume, et que la base vit sur un hébergement
// mutualisé à l'espace compté.
//
// Un fichier n'est effacé que s'il n'est cité NULLE PART ailleurs. La
// prudence n'est pas théorique : le logo d'une organisation est un média,
// et une même photo peut illustrer deux formations. Effacer sur la seule
// foi de la formation supprimée casserait l'autre.
// ============================================================

/** Les identifiants sont des UUID : 8-4-4-4-12 signes hexadécimaux. */
const REFERENCE = /\/api\/media\/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})/g;

/** Tous les identifiants de média cités dans une valeur, quelle qu'elle soit. */
export function idsMediaDans(...valeurs: unknown[]): Set<string> {
  const trouves = new Set<string>();
  for (const valeur of valeurs) {
    if (valeur == null) continue;
    const texte = typeof valeur === "string" ? valeur : JSON.stringify(valeur);
    REFERENCE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = REFERENCE.exec(texte)) !== null) trouves.add(m[1].toLowerCase());
  }
  return trouves;
}

/**
 * Tous les identifiants encore cités quelque part dans la plateforme.
 *
 * Le balayage est volontairement complet plutôt que restreint à
 * l'organisation : un média peut être cité par un réglage de la plateforme
 * ou par une page du site, et une suppression trop confiante laisserait une
 * image cassée en production. Le coût est celui d'une poignée de requêtes
 * sur des tables qui comptent quelques dizaines de lignes.
 */
export async function idsEncoreUtilises(exclure: string[] = []): Promise<Set<string>> {
  const db = getDb()!;
  const utilises = new Set<string>();

  const ajouter = (ids: Set<string>) => {
    for (const id of Array.from(ids)) utilises.add(id);
  };

  const cours = await db
    .select({
      id: schema.courses.id, contenu: schema.courses.contentJson,
      couverture: schema.courses.coverImage,
    })
    .from(schema.courses);
  for (const c of cours) if (!exclure.includes(c.id)) ajouter(idsMediaDans(c.contenu, c.couverture));

  const orgs = await db
    .select({ logo: schema.organizations.logoUrl })
    .from(schema.organizations);
  for (const o of orgs) ajouter(idsMediaDans(o.logo));

  // Réglages de la plateforme : page d'accueil, pages de contenu, vitrine.
  // Leurs blocs peuvent porter des images importées.
  const reglages = await db
    .select({ valeur: schema.platformSettings.value })
    .from(schema.platformSettings);
  for (const r of reglages) ajouter(idsMediaDans(r.valeur));

  return utilises;
}

export interface BilanMenage {
  supprimes: number;
  octets: number;
}

/**
 * Efface les fichiers devenus orphelins.
 *
 * `candidats` restreint le ménage — après la suppression d'une formation,
 * on ne s'intéresse qu'à SES fichiers. Sans lui, tous les orphelins de la
 * base sont passés en revue : c'est l'entretien manuel du Super Admin.
 *
 * L'ordre compte : on relève ce qui est encore utilisé APRÈS que la
 * formation a été supprimée, sans quoi ses propres fichiers se
 * protégeraient eux-mêmes.
 */
export async function supprimerMediasOrphelins(
  candidats?: Set<string>
): Promise<BilanMenage> {
  const db = getDb()!;

  if (candidats && candidats.size === 0) return { supprimes: 0, octets: 0 };

  const utilises = await idsEncoreUtilises();

  const enBase = await db
    .select({ id: schema.media.id, taille: schema.media.size })
    .from(schema.media);

  const aEffacer = enBase.filter((m) => {
    const id = m.id.toLowerCase();
    if (candidats && !candidats.has(id)) return false;
    return !utilises.has(id);
  });

  if (!aEffacer.length) return { supprimes: 0, octets: 0 };

  const octets = aEffacer.reduce((a, m) => a + Number(m.taille ?? 0), 0);

  // Par paquets : une liste `IN` de plusieurs milliers d'identifiants
  // dépasserait la taille maximale d'une requête.
  const PAQUET = 200;
  for (let i = 0; i < aEffacer.length; i += PAQUET) {
    const lot = aEffacer.slice(i, i + PAQUET).map((m) => m.id);
    await db.delete(schema.media).where(inArray(schema.media.id, lot));
  }

  return { supprimes: aEffacer.length, octets };
}

/**
 * Rend au système de fichiers l'espace libéré.
 *
 * InnoDB ne restitue pas l'espace d'une ligne supprimée : il le marque
 * réutilisable à l'intérieur du fichier de la table, qui ne rétrécit pas.
 * Sur un quota d'hébergeur, c'est le fichier qui est compté — supprimer
 * sans cette étape ne libère donc rien de visible.
 *
 * L'opération verrouille la table le temps de la réécriture. Elle n'est
 * lancée que par le Super Admin, jamais dans le flux d'une suppression de
 * formation, et son échec n'est pas une erreur : les lignes sont parties.
 */
export async function compacterMedias(): Promise<boolean> {
  try {
    await getDb()!.execute(sql`OPTIMIZE TABLE media`);
    return true;
  } catch {
    return false;
  }
}

/**
 * Efface les fichiers d'essais abandonnés.
 *
 * L'analyse d'un support range ses images en base DÈS LA LECTURE, avant que
 * le formateur n'ait décidé d'enregistrer le cours. C'est nécessaire — le
 * plan doit pouvoir y renvoyer par une adresse — mais chaque génération
 * essayée puis abandonnée laisse alors son lot d'images derrière elle.
 * Relevé sur la base de production : 103 fichiers orphelins pour 47 Mo,
 * 89 % du volume des médias.
 *
 * On purge donc, à chaque nouvelle analyse, ce que CE formateur a déposé il
 * y a plus d'un jour et que rien ne cite. Le délai protège le travail en
 * cours : personne ne perd les images d'un cours commencé le matin même.
 *
 * Le ménage est opportuniste — il se produit à l'occasion d'une action
 * existante, sans tâche planifiée ni service supplémentaire à surveiller.
 */
export async function purgerBrouillons(
  auteur: string,
  heures = 24
): Promise<BilanMenage> {
  const db = getDb()!;
  const limite = new Date(Date.now() - heures * 3600 * 1000);

  const anciens = await db
    .select({ id: schema.media.id })
    .from(schema.media)
    .where(and(eq(schema.media.createdBy, auteur), lt(schema.media.createdAt, limite)));

  if (!anciens.length) return { supprimes: 0, octets: 0 };

  return supprimerMediasOrphelins(new Set(anciens.map((m) => m.id.toLowerCase())));
}
