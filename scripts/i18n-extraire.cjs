#!/usr/bin/env node
// ============================================================
// Relevé des phrases d'interface, à la source.
//
//   node scripts/i18n-extraire.cjs            → écrit lib/i18n-natif/source.json
//   node scripts/i18n-extraire.cjs --verifier → n'écrit rien, liste ce qui manque
//
// Le site est écrit en français, directement dans les composants. La
// traduction se fait à l'affichage (lib/auto-translate.tsx) : elle remplace
// chaque phrase française par sa traduction, prise dans un dictionnaire.
//
// Ce script dresse la liste de ces phrases en lisant le code — et non en
// naviguant, comme le faisait le relevé précédent : un écran que personne
// n'avait ouvert dans la langue voulue ne livrait jamais ses phrases.
//
// Deux sortes d'entrées :
//   · les phrases fixes            « Créer une formation »
//   · les MODÈLES, à trous         « {0} leçon{1} sur {2} »
//     Un trou correspond à une valeur calculée à l'affichage. Le traducteur
//     les replace où sa langue les veut, ou les omet (un « s » de pluriel
//     français n'a aucun sens en arabe).
// ============================================================

const fs = require("fs");
const path = require("path");
const ts = require("typescript");

const RACINE = path.resolve(__dirname, "..");
const DOSSIERS = ["app", "components", "lib"];
const SORTIE = path.join(RACINE, "lib", "i18n-natif", "source.json");

/**
 * Fichiers dont les phrases n'atteignent jamais l'écran du navigateur :
 * invites adressées aux modèles d'IA, courriels, fichiers exportés.
 */
const HORS_CHAMP = [
  /^lib[\\/]i18n-natif[\\/]/,
  /^lib[\\/]i18n(-more)?\.tsx?$/,
  /^lib[\\/]email\.ts$/,
  /^lib[\\/]demo-data\.ts$/,
  /^lib[\\/]scorm-export\.ts$/,
  /^lib[\\/]course-export\.ts$/,
  /^lib[\\/]db[\\/]schema/,
  /^lib[\\/]voices\.ts$/,
  /^lib[\\/]certificate\.ts$/,
  // Consignes aux modèles et intitulés écrits DANS la formation, dans sa
  // langue : ils ne font pas partie de l'interface.
  /^lib[\\/]langue-formation\.ts$/,
  // Titres d'exercice reconnus, dans toutes les langues : des clés de
  // comparaison, jamais affichées.
  /^lib[\\/]exercices\.ts$/,
];

// ── Est-ce une phrase destinée à un lecteur ? ────────────────────────────

const LETTRES = /[A-Za-zÀ-ÖØ-öø-ÿ]{2}/;
const ACCENT = /[À-ÖØ-öø-ÿœŒ]/;

/** Ce qu'aucun lecteur ne lit : classes CSS, chemins, identifiants, couleurs. */
function technique(s) {
  if (s.includes("\0")) return true; // Constantes binaires, notamment les libellés HKDF de Web Push
  if (/^(https?:|mailto:|tel:|data:|blob:|\/|\.\/|\.\.\/|#|@|\?|&)\S*$/.test(s)) return true;
  if (/^[\w.+-]+@[\w-]+\.[\w.-]+$/.test(s)) return true;
  if (/^[\w-]+(\.[\w-]+)+$/.test(s)) return true; // domaine, fichier, clé.pointée
  if (/^[a-z0-9_]+$/.test(s)) return true; // identifiant
  if (/^[A-Z0-9_]+$/.test(s)) return true; // CONSTANTE, sigle
  if (/^[a-z]+([A-Z][a-z0-9]*)+$/.test(s)) return true; // camelCase
  if (/^[a-z0-9]+(-[a-z0-9]+)+$/.test(s)) return true; // kebab-case
  if (/^(rgb|hsl|linear-gradient|radial-gradient|var|calc|url)\(/.test(s)) return true;
  if (/^[a-z-]+\/[a-z0-9.+*-]+(;.*)?$/.test(s)) return true; // type MIME
  if (/^(SELECT|INSERT|UPDATE|DELETE|ALTER|CREATE)\s/.test(s)) return true;
  if (/^[MmLlHhVvCcSsQqTtAaZz][\d\s.,-]+/.test(s) && !/[a-zà-ÿ]{3}/.test(s)) return true; // tracé SVG
  return false;
}

/** Une suite de classes Tailwind : des mots en minuscules, à tirets, deux-points, crochets. */
function classesCss(s) {
  if (ACCENT.test(s)) return false;
  const mots = s.trim().split(/\s+/);
  if (mots.length < 2) return false;
  // Tous les mots ont la forme d'une classe, et la moitié au moins en porte
  // la marque (tiret, deux-points, crochet, chiffre). « Adresse e-mail » n'en
  // est pas une : une majuscule suffit à l'écarter.
  if (!mots.every((m) => /^!?-?[a-z0-9@[\]()/:.%#,_&>*+'="-]+$/.test(m))) return false;
  return mots.filter((m) => /[-:[\]/\d]/.test(m)).length >= Math.ceil(mots.length * 0.5);
}

/** Consignes adressées aux modèles d'IA, piles de polices : personne ne les lit à l'écran. */
function interne(s) {
  if (/^"[\w-]+"\s*:/.test(s)) return true; // fragment de JSON d'une invite
  if (/^(Produis|Rédige|Réponds exactement|Tu es|Tu traduis)\s/.test(s)) return true;
  if (/^- Le formateur fournit/.test(s)) return true;
  if (/,\s*(sans-serif|serif|monospace|cursive|fantasy)$/.test(s)) return true;
  if (/^(Bearer|Content-Type|Authorization)\b/.test(s)) return true;
  if (/^[A-Z][A-Za-z]+Error$/.test(s)) return true;
  return false;
}

/**
 * Une phrase fixe mérite-t-elle d'être traduite ?
 *
 * `niveau` dit d'où elle vient, donc combien on lui fait confiance :
 *   · "balisage"  — écrite entre deux balises : c'est du texte, par construction.
 *                   « ou », « cours », « quiz » y sont des mots, pas des identifiants.
 *   · "affichage" — valeur d'un attribut ou d'une propriété montrée telle quelle.
 *   · "ailleurs"  — une chaîne quelconque du code : il faut un indice de langue.
 */
function lisible(s, niveau) {
  const t = s.trim();
  if (t.length < 2 || t.length > 900) return false;
  if (/[\r\n]/.test(t)) return false; // invites et gabarits multi-lignes
  if (!LETTRES.test(t)) return false;
  if (interne(t)) return false;
  if (niveau === "balisage") {
    if (/^(https?:|mailto:|tel:|data:|blob:)\S*$/.test(t)) return false;
    if (/^[\w.+-]+@[\w-]+\.[\w.-]+$/.test(t)) return false;
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/.test(t)) return false; // domaine
    return true;
  }
  if (technique(t)) return false;
  if (niveau === "affichage") return true;
  if (classesCss(t)) return false;
  // Hors d'un emplacement d'affichage reconnu, on exige un indice de langue :
  // une majuscule initiale suivie de minuscules, ou une lettre accentuée.
  if (ACCENT.test(t)) return true;
  if (/^[«"'(¿¡…✦✓→←•·\s]*[A-ZÀ-Ý][a-zà-ÿ'’]/.test(t)) return true;
  // « 1 — Vos documents deviennent un programme » : un numéro, puis une phrase.
  if (/^\d+\s*[—–.:)-]\s*[A-ZÀ-Ý][a-zà-ÿ'’]+\s/.test(t)) return true;
  // « AI Darasa prend-elle une commission sur mes formations ? » : ni accent
  // ni majuscule suivie d'une minuscule, mais une suite de mots — une phrase.
  const mots = t.split(/\s+/);
  if (mots.length < 4) return false;
  const ordinaires = mots.filter((m) => /^[a-zà-ÿ]{2,}(['’-][a-zà-ÿ]+)*[,.;:!?…]*$/.test(m));
  return ordinaires.length >= mots.length * 0.6;
}

// ── Emplacements ─────────────────────────────────────────────────────────

/** Attributs et propriétés dont la valeur est montrée telle quelle. */
const AFFICHAGE = new Set([
  "label", "title", "titre", "description", "desc", "placeholder", "alt", "aria-label",
  "text", "texte", "hint", "aide", "message", "error", "erreur", "subtitle", "sousTitre",
  "tooltip", "cta", "heading", "caption", "legende", "note", "badge", "name", "nom",
  "question", "empty", "vide", "confirm", "summary", "resume", "detail", "details",
  "tagline", "accroche", "libelle", "intitule", "content", "info", "help", "warning",
  "success", "action", "lead", "eyebrow", "kicker", "short", "long",
]);

/** Attributs dont la valeur n'est jamais du texte. */
const ATTRIBUTS_TECHNIQUES = new Set([
  "className", "class", "href", "src", "id", "key", "type", "variant", "size", "name",
  "htmlFor", "role", "target", "rel", "method", "action", "style", "d", "viewBox", "fill",
  "stroke", "width", "height", "value", "defaultValue", "accept", "autoComplete", "lang",
  "dir", "as", "asChild", "align", "side", "inputMode", "pattern", "form", "encType",
  "strokeWidth", "strokeLinecap", "strokeLinejoin", "transform", "xmlns", "color",
  "data-testid", "data-state", "tabIndex", "loading", "decoding", "crossOrigin",
  "sandbox", "allow", "referrerPolicy", "preload", "media", "sizes", "srcSet", "slot",
  "mode", "position", "orientation", "icon", "font", "fontFamily", "gradient", "initials",
]);

const APPELS_MUETS = /^(console\.\w+|require|audit|rateLimit|localStorage\.\w+|sessionStorage\.\w+|.*\.(getItem|setItem|removeItem|querySelector|querySelectorAll|getAttribute|setAttribute|hasAttribute|addEventListener|removeEventListener|startsWith|endsWith|includes|indexOf|split|join|replace|replaceAll|match|test|get|set|has|append|delete|createElement|getElementById|classList\.\w+|toLocaleDateString|toLocaleString|toLocaleTimeString|padStart|padEnd|localeCompare)|fetch|sql|cn|clsx|cva|eq|and|or|like|RegExp|URL|Intl\.\w+|.*\.from|dynamic|redirect|revalidatePath|cookies\(\)\.\w+|headers\(\)\.\w+|crypto\.\w+|Buffer\.\w+|JSON\.\w+|Symbol|Date|Number|parseInt|parseFloat|String|setHeader|notFound)$/;

function decoder(s) {
  const TABLE = {
    apos: "'", quot: '"', amp: "&", lt: "<", gt: ">", nbsp: " ", rsquo: "’", lsquo: "‘",
    laquo: "«", raquo: "»", hellip: "…", mdash: "—", ndash: "–", middot: "·", rarr: "→",
    larr: "←", times: "×", euro: "€", copy: "©", ldquo: "“", rdquo: "”", bull: "•",
    eacute: "é", egrave: "è", agrave: "à", ccedil: "ç", ecirc: "ê", thinsp: " ",
  };
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (tout, c) => {
    if (c[0] === "#") {
      const n = c[1].toLowerCase() === "x" ? parseInt(c.slice(2), 16) : parseInt(c.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : tout;
    }
    return TABLE[c] ?? TABLE[c.toLowerCase()] ?? tout;
  });
}

/** Le texte d'un nœud JSX tel que React le rend : lignes rognées, jointes d'une espace. */
function texteJsx(brut) {
  const lignes = brut.split(/\r\n|\n|\r/);
  const gardees = [];
  lignes.forEach((ligne, i) => {
    let l = ligne.replace(/\t/g, " ");
    if (i !== 0) l = l.replace(/^[ ]+/, "");
    if (i !== lignes.length - 1) l = l.replace(/[ ]+$/, "");
    if (l) gardees.push(l);
  });
  return decoder(gardees.join(" "));
}

// ── Collecte ─────────────────────────────────────────────────────────────

/** phrase → { fichiers:Set, trous?: string[] } */
const fixes = new Map();
const modeles = new Map();

function noter(table, cle, fichier, trous) {
  let e = table.get(cle);
  if (!e) {
    e = { fichiers: new Set(), ...(trous ?? {}) };
    table.set(cle, e);
  }
  e.fichiers.add(fichier);
}

function contientJsx(noeud) {
  let trouve = false;
  (function voir(n) {
    if (trouve) return;
    if (ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n) || ts.isJsxFragment(n)) {
      trouve = true;
      return;
    }
    ts.forEachChild(n, voir);
  })(noeud);
  return trouve;
}

/** Toutes les valeurs possibles d'une expression, si elles sont écrites en dur. */
function valeursFixes(expr) {
  if (ts.isParenthesizedExpression(expr)) return valeursFixes(expr.expression);
  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) return [expr.text];
  if (ts.isConditionalExpression(expr)) {
    const a = valeursFixes(expr.whenTrue);
    const b = valeursFixes(expr.whenFalse);
    return a && b ? a.concat(b) : null;
  }
  return null;
}

/** L'expression donne-t-elle à coup sûr un nombre ? Dans le doute, non. */
function numerique(expr, sf) {
  if (ts.isNumericLiteral(expr)) return true;
  if (ts.isParenthesizedExpression(expr)) return numerique(expr.expression, sf);
  const code = expr.getText(sf);
  if (/[?"'`]/.test(code)) return false; // conditionnelle, texte : rien de sûr
  if (/\.length$/.test(code)) return true;
  if (/^[\w.]+\s*[+-]\s*\d+$/.test(code)) return true; // i + 1
  if (/^Math\.(round|floor|ceil|max|min)\(/.test(code) && /\)$/.test(code)) return true;
  return false;
}

/**
 * Morceaux d'une expression : du texte connu d'avance, ou un trou.
 *
 * Un trou porte ce que l'on sait de sa valeur — c'est ce qui évite, à
 * l'affichage, de prendre un texte saisi par un formateur pour une phrase de
 * l'interface. « {0} leçons » ne doit s'appliquer qu'à « 12 leçons », pas à
 * « Mes leçons ».
 */
function morceauxDe(expr, sf) {
  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) {
    return [{ texte: expr.text }];
  }
  if (ts.isTemplateExpression(expr)) {
    const sortie = [{ texte: expr.head.text }];
    for (const span of expr.templateSpans) {
      sortie.push(...morceauxDe(span.expression, sf));
      sortie.push({ texte: span.literal.text });
    }
    return sortie;
  }
  if (ts.isParenthesizedExpression(expr)) return morceauxDe(expr.expression, sf);
  if (ts.isBinaryExpression(expr) && expr.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const g = morceauxDe(expr.left, sf);
    const d = morceauxDe(expr.right, sf);
    // Une addition n'est une phrase que si l'un des deux côtés est du texte.
    if (g.some((m) => m.texte != null) || d.some((m) => m.texte != null)) return [...g, ...d];
  }
  const trou = { trou: expr.getText(sf).replace(/\s+/g, " ").slice(0, 70) };
  const valeurs = valeursFixes(expr);
  // Un choix entre quelques mots courts, sans rien qui gêne la notation.
  if (valeurs && valeurs.length <= 6 && valeurs.every((v) => v.length <= 24 && !/[{}|:]/.test(v))) {
    trou.choix = Array.from(new Set(valeurs));
  } else if (numerique(expr, sf)) {
    trou.nombre = true;
  }
  return [trou];
}

/** Coupe une suite de morceaux à chaque retour à la ligne. */
function parLignes(morceaux) {
  const lignes = [[]];
  for (const m of morceaux) {
    if (m.texte == null) {
      lignes[lignes.length - 1].push(m);
      continue;
    }
    m.texte.split(/\r?\n/).forEach((bout, i) => {
      if (i > 0) lignes.push([]);
      if (bout) lignes[lignes.length - 1].push({ texte: bout });
    });
  }
  return lignes.filter((l) => l.length);
}

/**
 * Assemble des morceaux en phrase fixe ou en modèle, et l'enregistre.
 *
 * `dialogue` : le texte part dans une boîte confirm() ou alert(). Il peut
 * tenir sur plusieurs lignes, traduites une à une à l'affichage.
 */
function enregistrer(morceaux, fichier, niveau, dialogue = false) {
  // Hors des invites adressées à l'IA (niveau « ailleurs »), un texte sur
  // plusieurs lignes est affiché tel quel — une liste à puces dans une page
  // légale, un exemple dans un champ. Il est traduit ligne par ligne.
  if ((dialogue || niveau !== "ailleurs") && morceaux.some((m) => m.texte != null && /\n/.test(m.texte))) {
    for (const ligne of parLignes(morceaux)) enregistrer(ligne, fichier, niveau);
    return;
  }
  let cle = "";
  let simple = "";
  const trous = [];
  for (const m of morceaux) {
    if (m.texte != null) {
      cle += m.texte;
      simple += m.texte;
      continue;
    }
    const n = trous.length;
    // Notation de la clé : {0} libre, {0#} nombre, {0:s|} choix fermé.
    cle += m.choix ? `{${n}:${m.choix.join("|")}}` : m.nombre ? `{${n}#}` : `{${n}}`;
    simple += `{${n}}`;
    trous.push(m.choix ? `${m.trou}  → vaut ${m.choix.map((c) => JSON.stringify(c)).join(" ou ")}` : m.trou);
  }
  cle = cle.replace(/[ \t]+/g, " ").trim();
  simple = simple.replace(/[ \t]+/g, " ").trim();
  if (!trous.length) {
    if (lisible(cle, niveau)) noter(fixes, cle, fichier);
    return;
  }
  // Ce qui reste une fois les trous retirés doit porter du sens.
  const fixe = simple.replace(/\{\d+\}/g, " ").trim();
  if (fixe.length < 2 || !LETTRES.test(fixe)) return;
  if (/[\r\n]/.test(cle) || cle.length > 600) return;
  if (interne(simple)) return;
  // Entre deux balises, « {0} formation{1} » est une phrase : son seul mot
  // fixe a beau ressembler à un identifiant, il est lu par quelqu'un.
  if (niveau !== "balisage" && (technique(fixe) || classesCss(fixe))) return;
  if (/^(https?:|\/|;)\S*$/.test(simple) || /^;/.test(simple) || /\{\d+\}\/|\/\{\d+\}|=\{\d+\}|\?\w+=|\}px\b/.test(simple)) return; // adresses, styles
  if (niveau === "ailleurs") {
    if (!ACCENT.test(fixe) && !/(^|[\s}])[A-Za-zÀ-ÿ]{2,}[\s{]/.test(` ${fixe} `)) return;
    if (!/\s/.test(fixe) && !ACCENT.test(fixe) && !/^[A-ZÀ-Ý]/.test(fixe)) return;
  }
  noter(modeles, cle, fichier, { simple, trous });
}

function nomDAttribut(noeud) {
  const p = noeud.parent;
  if (p && ts.isJsxAttribute(p)) return p.name.getText();
  if (p && ts.isJsxExpression(p) && p.parent && ts.isJsxAttribute(p.parent)) return p.parent.name.getText();
  return null;
}

function nomDePropriete(noeud) {
  const p = noeud.parent;
  if (p && ts.isPropertyAssignment(p) && p.initializer === noeud) {
    return p.name.getText().replace(/^["']|["']$/g, "");
  }
  return null;
}

/** Faut-il ignorer ce littéral d'après ce qui l'entoure ? */
function emplacementMuet(noeud, sf) {
  const p = noeud.parent;
  if (!p) return true;
  if (ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || ts.isExternalModuleReference(p)) return true;
  if (ts.isLiteralTypeNode(p) || ts.isImportTypeNode?.(p)) return true;
  if (ts.isExpressionStatement(p)) return true; // "use client"
  if (ts.isElementAccessExpression(p) && p.argumentExpression === noeud) return true;
  if (ts.isPropertyAssignment(p) && p.name === noeud) return true;
  // Données structurées pour les moteurs de recherche : "@type": "Organization".
  if (ts.isPropertyAssignment(p) && /^["']?@/.test(p.name.getText(sf))) return true;
  if (ts.isCaseClause(p)) return true;
  if (ts.isBinaryExpression(p)) {
    const k = p.operatorToken.kind;
    const S = ts.SyntaxKind;
    if ([S.EqualsEqualsEqualsToken, S.ExclamationEqualsEqualsToken, S.EqualsEqualsToken, S.ExclamationEqualsToken, S.InKeyword].includes(k)) {
      return true;
    }
  }
  if (ts.isCallExpression(p) || ts.isNewExpression(p)) {
    const appele = p.expression.getText(sf).replace(/\s+/g, "");
    if (APPELS_MUETS.test(appele)) return true;
  }
  const attr = nomDAttribut(noeud);
  if (attr && (ATTRIBUTS_TECHNIQUES.has(attr) || /^(data-|on[A-Z])/.test(attr)) && !AFFICHAGE.has(attr)) return true;
  // Type déclaré, énumération, clé d'objet typée : remonter les types.
  for (let a = p; a; a = a.parent) {
    if (ts.isTypeNode(a) || ts.isInterfaceDeclaration(a) || ts.isTypeAliasDeclaration(a)) return true;
    // <style>{`…`}</style> : du CSS, pas du texte.
    if (ts.isJsxElement(a) && /^(style|script)$/.test(a.openingElement.tagName.getText(sf))) return true;
    if (ts.isJsxAttribute(a)) {
      const n = a.name.getText();
      if (n === "className" || n === "class" || n === "style" || n === "d") return true;
      break;
    }
    if (ts.isCallExpression(a)) {
      const appele = a.expression.getText(sf).replace(/\s+/g, "");
      if (/^(cn|clsx|cva|twMerge|console\.\w+|audit)$/.test(appele)) return true;
    }
    if (ts.isFunctionLike(a) || ts.isSourceFile(a)) break;
  }
  return false;
}

/** Le littéral est-il rendu tel quel entre deux balises — {ok ? "Publié" : "Brouillon"} ? */
function enfantDuBalisage(noeud) {
  let n = noeud;
  let a = n.parent;
  const S = ts.SyntaxKind;
  for (;;) {
    if (!a) return false;
    if (ts.isParenthesizedExpression(a)) {
      // rien : on remonte
    } else if (ts.isConditionalExpression(a)) {
      if (a.condition === n) return false;
    } else if (ts.isBinaryExpression(a)) {
      const logique = [S.AmpersandAmpersandToken, S.BarBarToken, S.QuestionQuestionToken].includes(a.operatorToken.kind);
      if (!logique || a.right !== n) return false;
    } else {
      break;
    }
    n = a;
    a = a.parent;
  }
  return ts.isJsxExpression(a) && !!a.parent && !ts.isJsxAttribute(a.parent);
}

function niveauDe(noeud) {
  if (enfantDuBalisage(noeud)) return "balisage";
  const attr = nomDAttribut(noeud);
  if (attr && AFFICHAGE.has(attr)) return "affichage";
  const prop = nomDePropriete(noeud);
  if (prop && AFFICHAGE.has(prop)) return "affichage";
  return "ailleurs";
}

function lireFichier(chemin) {
  const rel = path.relative(RACINE, chemin);
  if (HORS_CHAMP.some((r) => r.test(rel))) return;
  const code = fs.readFileSync(chemin, "utf8");
  const sf = ts.createSourceFile(chemin, code, ts.ScriptTarget.Latest, true, chemin.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const fichier = rel.replace(/\\/g, "/");
  /** Expressions déjà versées dans une phrase du balisage : ne pas les relever deux fois. */
  const consommees = new Set();
  /** Textes passés à confirm(), alert() ou prompt(). */
  const dialogues = new Set();
  const marquerDialogue = (n) => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateExpression(n)) dialogues.add(n);
    else if (ts.isConditionalExpression(n)) {
      marquerDialogue(n.whenTrue);
      marquerDialogue(n.whenFalse);
    } else if (ts.isParenthesizedExpression(n)) marquerDialogue(n.expression);
    else if (ts.isBinaryExpression(n)) {
      marquerDialogue(n.left);
      marquerDialogue(n.right);
    }
  };

  function enfantsJsx(enfants) {
    let suite = [];
    const clore = () => {
      if (suite.length) enregistrer(suite, fichier, "balisage");
      suite = [];
    };
    for (const enfant of enfants) {
      if (ts.isJsxText(enfant)) {
        const t = texteJsx(enfant.text);
        if (t) suite.push({ texte: t });
        continue;
      }
      if (ts.isJsxExpression(enfant)) {
        const e = enfant.expression;
        if (!e) continue; // commentaire
        if (contientJsx(e)) {
          clore();
          continue;
        }
        const m = morceauxDe(e, sf);
        // Un trou seul entre deux balises n'apprend rien ; mais au milieu
        // d'un texte, il fait partie de la phrase.
        suite.push(...m);
        if (ts.isTemplateExpression(e) || ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) consommees.add(e);
        continue;
      }
      clore(); // une balise coupe la phrase
    }
    clore();
  }

  (function visiter(n) {
    const feuille = ts.isJsxElement(n) && /^(style|script)$/.test(n.openingElement.tagName.getText(sf));
    if ((ts.isJsxElement(n) || ts.isJsxFragment(n)) && !feuille) enfantsJsx(n.children);
    if (ts.isCallExpression(n) && /^(window\.)?(confirm|alert|prompt)$/.test(n.expression.getText(sf))) {
      n.arguments.forEach(marquerDialogue);
    }

    if ((ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) && !consommees.has(n)) {
      const d = dialogues.has(n);
      if (!emplacementMuet(n, sf)) enregistrer([{ texte: n.text }], fichier, d ? "affichage" : niveauDe(n), d);
    } else if (ts.isTemplateExpression(n) && !consommees.has(n)) {
      const tague = n.parent && ts.isTaggedTemplateExpression(n.parent);
      const d = dialogues.has(n);
      if (!tague && !emplacementMuet(n, sf)) enregistrer(morceauxDe(n, sf), fichier, d ? "affichage" : niveauDe(n), d);
      // Les littéraux à l'intérieur des trous restent à visiter.
    } else if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.PlusToken) {
      // "Bonjour " + nom — seulement au sommet de la chaîne d'additions.
      const sommet = !(n.parent && ts.isBinaryExpression(n.parent) && n.parent.operatorToken.kind === ts.SyntaxKind.PlusToken);
      if (sommet && !emplacementMuet(n, sf)) {
        const m = morceauxDe(n, sf);
        if (m.some((x) => x.trou != null) && m.some((x) => x.texte != null)) enregistrer(m, fichier, "ailleurs");
      }
    }
    ts.forEachChild(n, visiter);
  })(sf);
}

function parcourir(dossier) {
  for (const e of fs.readdirSync(dossier, { withFileTypes: true })) {
    const chemin = path.join(dossier, e.name);
    if (e.isDirectory()) {
      if (e.name === "node_modules" || e.name.startsWith(".")) continue;
      parcourir(chemin);
    } else if (/\.tsx?$/.test(e.name) && !/\.d\.ts$/.test(e.name)) {
      lireFichier(chemin);
    }
  }
}

function extraire() {
  fixes.clear();
  modeles.clear();
  for (const d of DOSSIERS) parcourir(path.join(RACINE, d));
  const tri = (a, b) => a.localeCompare(b, "fr");
  return {
    phrases: Array.from(fixes.keys()).sort(tri),
    modeles: Array.from(modeles.keys()).sort(tri).map((cle) => ({
      cle,
      simple: modeles.get(cle).simple,
      trous: modeles.get(cle).trous,
    })),
    fichiers: { fixes, modeles },
  };
}

module.exports = { extraire, texteJsx, lisible };

if (require.main === module) {
  const { phrases, modeles: mods, fichiers } = extraire();
  if (process.argv.includes("--par-fichier")) {
    const compte = new Map();
    for (const table of [fichiers.fixes, fichiers.modeles]) {
      for (const e of table.values()) for (const f of e.fichiers) compte.set(f, (compte.get(f) ?? 0) + 1);
    }
    for (const [f, n] of Array.from(compte).sort((a, b) => b[1] - a[1])) console.log(String(n).padStart(5), f);
  }
  if (process.argv.includes("--verifier")) {
    let manque = 0;
    for (const lang of ["en", "es", "pt", "ar"]) {
      const f = path.join(RACINE, "lib", "i18n-natif", `${lang}.json`);
      const dico = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {};
      const absentes = phrases.concat(mods.map((m) => m.cle)).filter((p) => !dico[p]);
      manque += absentes.length;
      console.log(`${lang} : ${absentes.length} phrase(s) sans traduction`);
      for (const p of absentes.slice(0, 40)) console.log("   ·", p);
    }
    process.exit(manque ? 1 : 0);
  }
  if (!process.argv.includes("--a-blanc")) {
    fs.mkdirSync(path.dirname(SORTIE), { recursive: true });
    fs.writeFileSync(SORTIE, JSON.stringify({ phrases, modeles: mods }, null, 1) + "\n");
  }
  const car = phrases.concat(mods.map((m) => m.cle)).reduce((n, p) => n + p.length, 0);
  console.log(`${phrases.length} phrases fixes, ${mods.length} modèles, ${car} caractères`);
}
