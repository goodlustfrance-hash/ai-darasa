// ============================================================
// Lien court d'une formation : « aidarasa.com/l/k7m2x9qtbn ».
//
// Le fichier HTML d'une formation pèse vite plusieurs dizaines de mégaoctets
// une fois la voix off embarquée : il ne passe ni par une messagerie, ni par
// WhatsApp. Le lien court tient en vingt-six caractères.
//
// Il a deux usages, au choix du formateur :
//
//   · AVEC SUIVI (le réglage d'origine) — l'apprenant donne son nom et son
//     adresse, et suit la formation dans son espace : ses réponses aux
//     exercices et aux QCM sont enregistrées, le formateur voit sa
//     progression, le certificat l'attend à la fin ;
//   · LECTURE LIBRE — qui a le lien lit la formation sans compte, et rien
//     n'est enregistré : c'est le fichier HTML, sans son poids.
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
  /** L'accueil où l'apprenant s'inscrit, puis la formation dans son espace. */
  | "inscription"
  /** La formation, à lire sans compte — rien n'est enregistré. */
  | "lecture"
  /** Lien avec suivi sur une formation pas encore publiée : on patiente. */
  | "fermee"
  /** Formation payante : sa fiche, où l'on s'inscrit — jamais son contenu. */
  | "fiche"
  /** Rien : lien désactivé, formation supprimée, organisme suspendu. */
  | "introuvable";

/**
 * Décide ce que montre un lien à qui l'ouvre.
 *
 * L'ordre compte. L'organisme d'abord : un organisme suspendu ne diffuse plus
 * rien. Puis le prix : une formation devenue payante après la création du
 * lien ne doit ni rester lisible, ni s'ouvrir d'une simple inscription.
 *
 * La publication ne compte que pour le suivi. Un apprenant inscrit suit la
 * formation dans son espace, qui ne montre que les formations publiées :
 * l'inscrire à un brouillon lui ouvrirait un compte sur une page vide. La
 * lecture libre, elle, vaut pour un brouillon que le formateur fait relire
 * comme pour une formation en ligne — exactement comme le fichier qu'il
 * aurait envoyé à la place.
 */
export function deciderLien(etat: {
  lien: boolean;
  formation: boolean;
  organismeActif: boolean;
  payante: boolean;
  /** Le formateur veut suivre ses apprenants (réglage du lien). */
  suivi: boolean;
  publiee: boolean;
}): IssueLien {
  if (!etat.lien || !etat.formation || !etat.organismeActif) return "introuvable";
  if (etat.payante) return "fiche";
  if (!etat.suivi) return "lecture";
  return etat.publiee ? "inscription" : "fermee";
}

/** Ce qu'il advient de quelqu'un de CONNECTÉ qui ouvre un lien avec suivi. */
export type Adhesion =
  /** Apprenant sans accès encore : le lien le lui ouvre. */
  | "inscrire"
  /** Il suit déjà cette formation. */
  | "deja"
  /** Le formateur lui a retiré l'accès : un lien ne le lui rend pas. */
  | "retiree"
  /** Formateur ou administrateur : il n'a rien à suivre, il relit. */
  | "formateur"
  /** Compte suspendu ou refusé. */
  | "inactif";

/**
 * Le lien vaut accord du formateur : une demande restée en attente passe,
 * une inscription neuve aussi. Il ne revient jamais sur un refus — un accès
 * retiré à la main ne se regagne pas en rouvrant un message.
 */
export function deciderAdhesion(etat: {
  role: "SUPER_ADMIN" | "PRO_ADMIN" | "STUDENT";
  compteActif: boolean;
  inscription: "PENDING" | "APPROVED" | "REVOKED" | null;
}): Adhesion {
  if (!etat.compteActif) return "inactif";
  if (etat.role !== "STUDENT") return "formateur";
  if (etat.inscription === "REVOKED") return "retiree";
  return etat.inscription === "APPROVED" ? "deja" : "inscrire";
}

/** Où l'apprenant suit sa formation, une fois inscrit. */
export function cheminLecteur(courseId: string): string {
  return `/student/player/${encodeURIComponent(courseId)}`;
}

/** Adresse de connexion qui ramène au lien une fois la session ouverte. */
export function cheminConnexionPuisLien(code: string): string {
  return `/login?next=${encodeURIComponent(cheminLienCourt(code))}`;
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

/** Une classe par envoi : au-delà, le serveur de messagerie prend l'envoi pour du démarchage. */
export const DESTINATAIRES_MAX = 30;

/** Le mot que le formateur ajoute à son invitation. */
export const MESSAGE_INVITATION_MAX = 600;

/**
 * Les adresses que le formateur a collées, telles qu'on peut leur écrire.
 *
 * Il les colle comme il les a : une par ligne, séparées par des virgules ou
 * des points-virgules, ou recopiées d'un carnet d'adresses sous la forme
 * « Nom <adresse> ». Les doublons tombent, la casse aussi. Ce qui n'est pas
 * une adresse est rendu à part : une faute de frappe doit se voir, pas
 * disparaître en silence avec l'apprenant qu'elle désignait.
 */
export function lireDestinataires(saisie: string | null | undefined): {
  adresses: string[];
  refusees: string[];
} {
  const texte = String(saisie ?? "").replace(/[^,;\n<]*<([^<>\s]+)>/g, " $1 ");
  const vues = new Set<string>();
  const adresses: string[] = [];
  const refusees: string[] = [];
  for (const brut of texte.split(/[\s,;]+/)) {
    const s = brut.replace(/^["'(]+|["').]+$/g, "").toLowerCase();
    if (!s || vues.has(s)) continue;
    vues.add(s);
    if (s.length <= 190 && /^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[a-z0-9-]{2,}$/.test(s)) adresses.push(s);
    else refusees.push(s.slice(0, 80));
  }
  return { adresses, refusees };
}

/**
 * L'erreur dit-elle « cette colonne existe déjà » ?
 *
 * MySQL répond 1060 (ER_DUP_FIELDNAME) quand on ajoute une colonne déjà
 * présente. Le pilote l'emballe parfois dans une autre erreur : on remonte
 * la chaîne des causes, sans s'y perdre.
 */
export function colonneDejaLa(e: unknown): boolean {
  let courante: unknown = e;
  for (let i = 0; courante && i < 5; i++) {
    const x = courante as { errno?: unknown; code?: unknown; message?: unknown; cause?: unknown };
    if (x.errno === 1060 || x.code === "ER_DUP_FIELDNAME") return true;
    if (typeof x.message === "string" && /duplicate column name/i.test(x.message)) return true;
    courante = x.cause;
  }
  return false;
}
