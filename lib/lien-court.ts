// ============================================================
// Lien court de lecture : « aidarasa.com/l/k7m2x9qtbn ».
//
// Le fichier HTML d'une formation pèse vite plusieurs dizaines de mégaoctets
// une fois la voix off embarquée : il ne passe ni par une messagerie, ni par
// WhatsApp. Le lien court envoie la même chose en vingt-six caractères —
// celui qui le reçoit ouvre la formation dans son navigateur, sans compte,
// voix off comprise.
//
// Ce module ne fait que du texte : fabriquer un code, le reconnaître, décider
// ce qu'un lien donne à voir, rédiger le message d'accompagnement. Aucune
// dépendance au serveur, pour servir à la page, à l'écran d'export et aux
// tests.
// ============================================================

/**
 * Les signes d'un code.
 *
 * Des minuscules et des chiffres seulement : la base compare les textes sans
 * tenir compte de la casse, si bien que « Ab3 » et « aB3 » y seraient le même
 * code. Sans 0, 1, i, l ni o : un lien se recopie parfois à la main, et ces
 * cinq-là se confondent.
 */
export const ALPHABET_CODE = "23456789abcdefghjkmnpqrstuvwxyz";

/**
 * Dix signes parmi trente et un : environ 8 × 10^14 codes possibles.
 *
 * Le code est la seule clé de la formation — qui le devine la lit. À cette
 * taille, un robot qui essaierait des codes au hasard n'en trouverait pas un
 * en des années, même sans le plafond de tentatives posé sur la page.
 */
export const LONGUEUR_CODE = 10;

/**
 * Tire un code. `octets` vient d'un générateur cryptographique — jamais de
 * `Math.random`, dont la suite se prédit.
 *
 * Les octets au-delà du dernier multiple de 31 sont écartés : les garder
 * ferait sortir les huit premiers signes un peu plus souvent que les autres.
 */
export function nouveauCode(octets: (n: number) => Uint8Array): string {
  const n = ALPHABET_CODE.length;
  const plafond = 256 - (256 % n);
  let code = "";
  while (code.length < LONGUEUR_CODE) {
    for (const o of Array.from(octets(LONGUEUR_CODE * 2))) {
      if (o >= plafond) continue;
      code += ALPHABET_CODE[o % n];
      if (code.length === LONGUEUR_CODE) break;
    }
  }
  return code;
}

/**
 * Le code tel qu'il doit être cherché en base, ou `null` si ce n'en est pas un.
 *
 * Tolère ce qu'une messagerie ajoute en collant un lien : majuscules,
 * espaces, point final.
 */
export function lireCode(saisie: string | null | undefined): string | null {
  const s = (saisie ?? "").trim().toLowerCase().replace(/[.,;)]+$/, "");
  if (s.length !== LONGUEUR_CODE) return null;
  for (const c of Array.from(s)) if (!ALPHABET_CODE.includes(c)) return null;
  return s;
}

/** L'adresse du lien, sans le nom du site. */
export function cheminLienCourt(code: string): string {
  return `/l/${code}`;
}

/** Ce qu'un lien court donne à voir. */
export type IssueLien =
  /** La formation, à lire. */
  | "lecture"
  /** Formation payante : sa fiche, où l'on s'inscrit — jamais son contenu. */
  | "fiche"
  /** Rien : lien désactivé, formation supprimée, organisme suspendu. */
  | "introuvable";

/**
 * Décide ce que montre un lien ouvert SANS compte.
 *
 * L'ordre compte. L'organisme d'abord : un organisme suspendu ne diffuse plus
 * rien. Puis le prix : une formation devenue payante après la création du
 * lien ne doit pas rester lisible par ceux qui l'ont gardé.
 *
 * La publication n'est pas regardée, et c'est voulu. Le lien n'existe que
 * parce que le formateur l'a créé : il vaut pour un brouillon qu'il fait
 * relire comme pour une formation en ligne, exactement comme le fichier qu'il
 * aurait envoyé à la place.
 */
export function deciderLien(etat: {
  lien: boolean;
  formation: boolean;
  organismeActif: boolean;
  payante: boolean;
}): IssueLien {
  if (!etat.lien || !etat.formation || !etat.organismeActif) return "introuvable";
  return etat.payante ? "fiche" : "lecture";
}

/** Le message qui accompagne le lien, prêt à envoyer. */
export function messageDePartage(titre: string, adresse: string): string {
  return `${titre.trim()}\n${adresse}`;
}

/** Ouvre la messagerie du poste sur un message tout prêt — le destinataire reste à saisir. */
export function lienCourriel(titre: string, adresse: string): string {
  return `mailto:?subject=${encodeURIComponent(titre.trim())}&body=${encodeURIComponent(
    messageDePartage(titre, adresse)
  )}`;
}

/** Ouvre WhatsApp sur un message tout prêt — le destinataire reste à choisir. */
export function lienWhatsApp(titre: string, adresse: string): string {
  return `https://wa.me/?text=${encodeURIComponent(messageDePartage(titre, adresse))}`;
}
