// ============================================================
// Domaines autorisés à intégrer une formation en iframe.
//
// L'écran Marque blanche promettait depuis l'origine : « L'iframe d'export
// ne fonctionnera que sur ce domaine. » Rien ne lisait ce champ. N'importe
// quel site pouvait encadrer n'importe quelle formation publiée, et — pire —
// l'adresse que l'iframe interrogeait rendait le cours entier à quiconque,
// sans compte ni iframe.
//
// Ce module ne fait que du texte : il dit ce qu'un organisme a déclaré, si
// un site donné en fait partie, et pourquoi une intégration est refusée.
// Aucune dépendance au serveur, pour pouvoir être éprouvé seul et servir
// aussi bien à l'écran de saisie qu'à la décision.
// ============================================================

/** Au-delà, ce n'est plus une liste de sites mais une porte ouverte. */
export const MAX_DOMAINES = 10;

const NOM_D_HOTE = /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/**
 * Ramène une saisie à un nom d'hôte nu, ou `null` si ce n'en est pas un.
 *
 * Un formateur colle ce qu'il a sous les yeux : « https://www.acme.fr/ »,
 * « acme.fr/formations », « ACME.FR ». Tout cela désigne le même site.
 * Le « www. » est retiré : `acme.fr` vaut pour `www.acme.fr`, et
 * l'inverse serait une surprise pour tout le monde.
 */
export function normaliserDomaine(saisie: string): string | null {
  let s = (saisie ?? "").trim().toLowerCase();
  if (!s) return null;
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, ""); // schéma
  s = s.replace(/^[^@/]*@/, ""); // identifiants éventuels
  s = s.split(/[/?#]/)[0]; // chemin, requête, ancre
  s = s.replace(/:\d+$/, ""); // port
  s = s.replace(/^\*\./, ""); // « *.acme.fr » : les sous-domaines sont déjà couverts
  s = s.replace(/^www\./, "");
  s = s.replace(/\.$/, "");
  return NOM_D_HOTE.test(s) ? s : null;
}

/**
 * Lit le champ « domaine autorisé » d'un organisme.
 *
 * Plusieurs domaines peuvent y figurer, séparés par des virgules, des
 * espaces ou des retours à la ligne. `invalides` rend ce qui n'a pas été
 * compris, pour que l'écran le dise au lieu de l'écarter en silence — un
 * domaine mal tapé qui disparaît, c'est une intégration qui ne marche pas
 * et personne pour savoir pourquoi.
 */
export function lireDomaines(brut: string | null | undefined): {
  domaines: string[];
  invalides: string[];
} {
  const domaines: string[] = [];
  const invalides: string[] = [];
  for (const morceau of (brut ?? "").split(/[\s,;]+/)) {
    if (!morceau) continue;
    const d = normaliserDomaine(morceau);
    if (!d) invalides.push(morceau.slice(0, 80));
    else if (!domaines.includes(d)) domaines.push(d);
  }
  return { domaines: domaines.slice(0, MAX_DOMAINES), invalides };
}

/** Les domaines déclarés, sans le détail des erreurs. */
export function domainesDeclares(brut: string | null | undefined): string[] {
  return lireDomaines(brut).domaines;
}

/** Forme sous laquelle la liste est enregistrée. */
export function ecrireDomaines(domaines: string[]): string {
  return domaines.join(", ");
}

/**
 * Ce site fait-il partie des domaines déclarés ?
 *
 * Le domaine lui-même, ou l'un de ses sous-domaines : déclarer `acme.fr`
 * autorise `formation.acme.fr`. La comparaison se fait sur une frontière de
 * point — `mechant-acme.fr` ne se termine pas par « .acme.fr ».
 */
export function hoteAutorise(hote: string, domaines: string[]): boolean {
  const h = normaliserDomaine(hote);
  if (!h) return false;
  return domaines.some((d) => h === d || h.endsWith(`.${d}`));
}

/** Nom d'hôte d'une adresse complète (en-tête Referer), ou `null`. */
export function hoteDe(adresse: string | null | undefined): string | null {
  if (!adresse) return null;
  try {
    const u = new URL(adresse);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return u.hostname.toLowerCase();
  } catch {
    return null;
  }
}

/** Pourquoi une intégration anonyme est refusée. */
export type MotifRefus =
  /** Formation payante : elle ne se lit qu'avec un compte et un accès ouvert. */
  | "payante"
  /** L'organisme n'a déclaré aucun domaine : l'intégration n'est pas activée. */
  | "aucun-domaine"
  /** Le navigateur n'a pas dit quel site affiche l'iframe. */
  | "origine-inconnue"
  /** Le site qui affiche l'iframe n'est pas dans la liste. */
  | "domaine-non-autorise";

/**
 * Décide d'une intégration demandée SANS session.
 *
 * L'ordre compte. Le prix d'abord : une formation payante ne doit pas
 * devenir lisible parce qu'un domaine est déclaré. Puis l'activation, puis
 * l'origine.
 *
 * `referent` est l'en-tête Referer de la requête qui charge l'iframe. Un
 * navigateur le remplit lui-même, et la page hôte ne peut pas lui en faire
 * envoyer un faux : au pire elle le fait taire, et le silence est refusé.
 * C'est ce qui rend le contrôle solide contre un site tiers qui recopierait
 * le code d'intégration. Il ne prétend pas arrêter un programme qui
 * fabrique ses propres en-têtes — celui-là n'affiche rien à personne, il
 * télécharge ce que l'organisme a choisi de montrer publiquement sur son
 * site.
 */
export function deciderIntegration(demande: {
  payante: boolean;
  domaines: string[];
  referent: string | null | undefined;
}): { autorise: true; hote: string } | { autorise: false; motif: MotifRefus; hote: string | null } {
  const hote = hoteDe(demande.referent);
  if (demande.payante) return { autorise: false, motif: "payante", hote };
  if (demande.domaines.length === 0) return { autorise: false, motif: "aucun-domaine", hote };
  if (!hote) return { autorise: false, motif: "origine-inconnue", hote: null };
  if (!hoteAutorise(hote, demande.domaines)) {
    return { autorise: false, motif: "domaine-non-autorise", hote };
  }
  return { autorise: true, hote };
}
