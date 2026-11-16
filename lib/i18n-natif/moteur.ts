// ============================================================
// Moteur de traduction de l'interface — sans navigateur, sans réseau.
//
// Il reçoit un dictionnaire « phrase française → traduction » et répond à une
// seule question : comment se dit ce texte ? Deux sortes d'entrées :
//
//   · les phrases fixes       "Créer une formation" → "Create a course"
//   · les MODÈLES, à trous    "{0#} leçon{1:s|} sur {2}" → "{0} of {2} lessons"
//
// Un trou tient la place d'une valeur calculée à l'affichage. Sa notation, dans
// la CLÉ, dit ce que l'on sait de cette valeur :
//
//   {0}      n'importe quel texte
//   {0#}     un nombre
//   {0:s|}   l'un des mots listés — ici « s », ou rien
//
// Plus le trou est précis, moins le modèle risque de s'appliquer à tort : un
// titre de cours « Mes leçons » ne doit pas être pris pour « {0#} leçons ».
// La traduction, elle, écrit simplement {0}, {1}… dans l'ordre que sa langue
// demande, et peut en omettre : un « s » de pluriel n'a pas de sens en arabe.
//
// Les clés sont produites par scripts/i18n-extraire.cjs, jamais à la main.
// ============================================================

const TROU_DE_CLE = /\{(\d+)(#|:[^{}]*)?\}/g;
/** Sans drapeau `g` : un test ne doit laisser aucune position en mémoire. */
const A_UN_TROU = /\{\d+(#|:[^{}]*)?\}/;
const TROU_DE_SORTIE = /\{(\d+)\}/g;

interface Modele {
  re: RegExp;
  sortie: string;
  /** Le plus long morceau de texte fixe : s'il manque, inutile d'essayer l'expression. */
  repere: string;
  /** Quantité de texte fixe — le modèle le plus précis est essayé d'abord. */
  poids: number;
  /** Numéro de trou → rang du groupe capturé. */
  rangs: Map<string, number>;
  /**
   * Rangs des trous libres à tenir courts, quand le modèle n'a qu'un seul
   * petit morceau de texte fixe (« {0} module{1:s|} », « pour {0} »).
   *
   * Un tel modèle ne tient qu'à un mot : sans cette borne, « {0} modules »
   * s'appliquait à une suggestion entière — « Cours court : 3 modules, 2
   * leçons par module » — et n'en traduisait que le dernier mot.
   */
  bornes: number[];
}

export interface Dictionnaire {
  /** Langue cible. Renseignée, elle permet de récrire les dates en toutes lettres. */
  langue?: string;
  exact: Map<string, string>;
  modeles: Modele[];
  memo: Map<string, string | null>;
  taille: number;
}

function echapper(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function compilerModele(cle: string, sortie: string): Modele | null {
  let source = "^";
  let fin = 0;
  let poids = 0;
  let repere = "";
  let rang = 0;
  let trousLibres = 0;
  let segments = 0;
  const libres: number[] = [];
  const rangs = new Map<string, number>();

  const fixe = (morceau: string) => {
    source += echapper(morceau);
    poids += morceau.replace(/\s/g, "").length;
    const net = morceau.trim();
    if (/[a-zà-ÿ]/i.test(net)) segments += 1;
    if (net.length > repere.length) repere = net;
  };

  for (const m of Array.from(cle.matchAll(TROU_DE_CLE))) {
    fixe(cle.slice(fin, m.index));
    fin = (m.index ?? 0) + m[0].length;
    rang += 1;
    rangs.set(m[1], rang);
    const genre = m[2] ?? "";
    if (genre === "#") {
      source += "(-?\\d(?:[\\d\\s.,\\u00a0\\u202f]*\\d)?)";
    } else if (genre.startsWith(":")) {
      // Le plus long d'abord : « s n'ont » doit être essayé avant « s ».
      const choix = genre.slice(1).split("|").sort((a, b) => b.length - a.length);
      source += `(${choix.map(echapper).join("|")})`;
    } else {
      trousLibres += 1;
      libres.push(rang);
      source += "([\\s\\S]*?)";
    }
  }
  fixe(cle.slice(fin));
  // Un modèle sans texte fixe avalerait n'importe quoi. Et avec un trou
  // libre, trois lettres ne suffisent pas : « sur {0} » prendrait « sur
  // mesure », écrit par un formateur, pour un compteur. Ces fragments-là sont
  // traduits mot à mot, par leur entrée fixe (« sur » → “of”).
  if (poids < 2 || (trousLibres > 0 && poids < 4)) return null;

  try {
    const bornes = segments <= 1 && poids < 12 ? libres : [];
    return { re: new RegExp(source + "$"), sortie, repere, poids, rangs, bornes };
  } catch {
    return null;
  }
}

/**
 * Prépare un ou plusieurs dictionnaires. En cas de doublon, le DERNIER
 * l'emporte : on passe d'abord ce qui est le moins sûr.
 */
export function compiler(...dicos: (Record<string, string> | null | undefined)[]): Dictionnaire {
  const exact = new Map<string, string>();
  const parCle = new Map<string, Modele>();

  for (const dico of dicos) {
    if (!dico) continue;
    for (const cle of Object.keys(dico)) {
      const valeur = dico[cle];
      if (typeof valeur !== "string" || !valeur) continue;
      if (A_UN_TROU.test(cle)) {
        const modele = compilerModele(cle, valeur);
        if (modele) parCle.set(cle, modele);
      } else {
        exact.set(cle.trim(), valeur);
      }
    }
  }

  const modeles = Array.from(parCle.values()).sort((a, b) => b.poids - a.poids);
  return { exact, modeles, memo: new Map(), taille: exact.size + modeles.length };
}

const MOIS = [
  "janvier", "février", "mars", "avril", "mai", "juin",
  "juillet", "août", "septembre", "octobre", "novembre", "décembre",
];
const DATE_LONGUE = new RegExp(`^(\\d{1,2})(?:er)? (${MOIS.join("|")}) (\\d{4})$`, "i");

/**
 * « 15 janvier 2026 » → “January 15, 2026”, « 15 de enero de 2026 »…
 *
 * Le site formate ses dates en français à une vingtaine d'endroits. Plutôt
 * que de les reprendre un à un, la date est reconnue à l'affichage et récrite
 * par le navigateur lui-même, dans la langue voulue.
 */
function dateTraduite(d: Dictionnaire, texte: string): string | null {
  if (!d.langue) return null;
  const m = DATE_LONGUE.exec(texte);
  if (!m) return null;
  const date = new Date(Date.UTC(Number(m[3]), MOIS.indexOf(m[2].toLowerCase()), Number(m[1]), 12));
  try {
    // En arabe, des chiffres occidentaux : ce sont ceux du reste de l'interface.
    return new Intl.DateTimeFormat(d.langue === "ar" ? "ar-u-nu-latn" : d.langue, {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(date);
  } catch {
    return null;
  }
}

/** Une valeur capturée est-elle elle-même une phrase connue ? « par mois », « Publié »… */
function valeurTraduite(d: Dictionnaire, valeur: string): string {
  const net = valeur.trim();
  if (!net) return valeur;
  let connue = d.exact.get(net) ?? dateTraduite(d, net);
  if (connue == null && /^[a-zà-ÿ]/.test(net)) {
    // « sous 24h ouvrées », glissé en minuscule au milieu d'une phrase, est
    // connu du dictionnaire avec sa majuscule.
    const avecMajuscule = d.exact.get(net[0].toUpperCase() + net.slice(1));
    if (avecMajuscule) connue = avecMajuscule[0].toLowerCase() + avecMajuscule.slice(1);
  }
  if (connue == null) return valeur;
  const debut = valeur.indexOf(net);
  return valeur.slice(0, debut) + connue + valeur.slice(debut + net.length);
}

/**
 * Traduit un texte. Rend `null` quand le dictionnaire ne le connaît pas —
 * jamais le texte d'origine : l'appelant doit pouvoir distinguer « identique
 * dans cette langue » de « inconnu ».
 *
 * Les espaces de bord sont ignorés à la recherche, et absents du résultat.
 */
export function traduire(d: Dictionnaire, texte: string): string | null {
  const cle = texte.trim();
  if (!cle) return null;

  const deja = d.memo.get(cle);
  if (deja !== undefined) return deja;

  let sortie: string | null = d.exact.get(cle) ?? null;

  if (sortie == null) {
    for (const m of d.modeles) {
      if (m.repere && !cle.includes(m.repere)) continue;
      const trouve = m.re.exec(cle);
      if (!trouve) continue;
      if (m.bornes.some((r) => (trouve[r] ?? "").length > 32 || (trouve[r] ?? "").trim().split(/\s+/).length > 4)) continue;
      sortie = m.sortie.replace(TROU_DE_SORTIE, (tout, numero: string) => {
        const rang = m.rangs.get(numero);
        // Un trou inconnu de la clé est une faute de traduction : on le
        // laisse visible plutôt que de l'effacer en silence.
        return rang == null ? tout : valeurTraduite(d, trouve[rang] ?? "");
      });
      break;
    }
  }

  if (sortie == null) sortie = dateTraduite(d, cle);

  // Un texte sur plusieurs lignes — liste à puces d'une page légale, exemple
  // dans un champ — est connu ligne par ligne. Tout ou rien : une moitié de
  // paragraphe traduite se lit plus mal que le paragraphe d'origine.
  if (sortie == null && cle.includes("\n")) {
    const lignes = cle.split("\n");
    const rendues = lignes.map((ligne) => (/[a-zà-ÿ]{2}/i.test(ligne) ? traduireLigne(d, ligne) : ligne));
    if (rendues.every((l) => l != null)) sortie = rendues.join("\n");
  }

  // Les textes changeants (compteurs, horloges) ne doivent pas faire enfler
  // la mémoire sans fin.
  if (d.memo.size > 4000) d.memo.clear();
  d.memo.set(cle, sortie);
  return sortie;
}

/** Une ligne d'un texte qui en compte plusieurs, espaces de bord conservés. */
function traduireLigne(d: Dictionnaire, ligne: string): string | null {
  const net = ligne.trim();
  const t = traduire(d, net);
  if (t == null) return null;
  const debut = ligne.indexOf(net);
  return ligne.slice(0, debut) + t + ligne.slice(debut + net.length);
}

/** Les trous d'une clé, sous leur forme de sortie : « {0#} » → « {0} ». */
export function trousDe(cle: string): string[] {
  return Array.from(cle.matchAll(TROU_DE_CLE)).map((m) => `{${m[1]}}`);
}
