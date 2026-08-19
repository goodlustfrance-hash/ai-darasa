// ============================================================
// Mise en forme légère du texte rédigé par l'IA.
//
// Les leçons arrivaient en un seul bloc de paragraphes nus : aucun
// intertitre, aucun mot en gras. Sur 500 mots, l'apprenant n'a alors aucun
// point d'accroche et rien qui signale ce qu'il faut retenir.
//
// Le lecteur savait pourtant déjà afficher du texte enrichi : un bloc
// « text » avec un champ `html` est rendu après passage par le nettoyeur,
// qui autorise titres, gras, italique et listes. Ce chemin n'était
// simplement jamais emprunté par la génération.
//
// On demande donc à l'IA un balisage MINIMAL — celui de Markdown, que tous
// les modèles produisent sans effort — et on le convertit ici. Pas de
// dépendance : le sous-ensemble tient en quelques règles, et une
// bibliothèque complète ouvrirait la porte à des balises que le nettoyeur
// rejetterait de toute façon.
// ============================================================

/** Neutralise le HTML présent dans le texte source avant toute conversion. */
function echapper(texte: string): string {
  return texte
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Adresses acceptées dans un lien.
 *
 * Le texte vient d'un modèle : il peut proposer n'importe quelle chaîne. On
 * n'accepte que ce qui mène quelque part de consultable — `javascript:` et
 * `data:` sont exclus par construction.
 */
function lienSur(url: string): string | null {
  const propre = url.trim();
  if (!/^(https?:\/\/|mailto:|\/)/i.test(propre)) return null;
  if (/["<>\s]/.test(propre)) return null;
  return propre;
}

/** Gras, italique et liens, à l'intérieur d'une ligne déjà échappée. */
function enrichirLigne(ligne: string): string {
  return (
    ligne
      // Le gras d'abord : `**` contient `*`, l'ordre inverse le couperait.
      .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s.,;:!?)]|$)/g, "$1<em>$2</em>")
      // Liens `[libellé](adresse)`. Une adresse refusée ne fait pas perdre le
      // libellé : il reste en texte, ce qui vaut mieux qu'un trou.
      .replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (tout, libelle: string, url: string) => {
        const cible = lienSur(url);
        return cible
          ? `<a href="${cible}" target="_blank" rel="noopener noreferrer">${libelle}</a>`
          : libelle;
      })
      // Le tiret cadratin isolé sert de séparateur typographique, pas de
      // liste : on ne le touche pas ici.
      .trim()
  );
}

/** Une ligne de tableau Markdown : `| a | b |`. */
function estLigneTableau(ligne: string): boolean {
  return ligne.startsWith("|") && ligne.endsWith("|") && ligne.length > 2;
}

/** La ligne de séparation sous l'en-tête : `| --- | :--: |`. */
function estSeparateurTableau(ligne: string): boolean {
  return estLigneTableau(ligne) && /^\|[\s:|-]+\|$/.test(ligne) && ligne.includes("-");
}

function cellules(ligne: string): string[] {
  return ligne
    .slice(1, -1)
    .split("|")
    .map((c) => enrichirLigne(c.trim()));
}

/**
 * Assemble un tableau Markdown.
 *
 * Les styles en ligne accompagnent le balisage plutôt que d'être laissés à
 * la feuille de style : ce HTML voyage aussi dans les exports autonomes, où
 * les classes de l'application n'existent pas.
 */
function tableauHtml(lignes: string[]): string {
  const avecEntete = lignes.length > 1 && estSeparateurTableau(lignes[1]);
  const entete = avecEntete ? cellules(lignes[0]) : null;
  const corps = (avecEntete ? lignes.slice(2) : lignes).map(cellules);

  const bordure = "border: 1px solid #d1d5db; padding: 6px 10px";
  const th = entete
    ? `<thead><tr>${entete
        .map((c) => `<th style="${bordure}; background-color: #f3f4f6; text-align: left">${c}</th>`)
        .join("")}</tr></thead>`
    : "";
  const tb = `<tbody>${corps
    .map((r) => `<tr>${r.map((c) => `<td style="${bordure}">${c || "<br>"}</td>`).join("")}</tr>`)
    .join("")}</tbody>`;

  return `<table style="width: 100%; border-collapse: collapse">${th}${tb}</table>`;
}

/**
 * Convertit le balisage léger en HTML.
 *
 * Reconnu : `## ` et `### ` pour les intertitres, `**gras**`, `*italique*`,
 * `- ` pour les listes à puces, `1. ` pour les listes numérotées. Tout le
 * reste devient un paragraphe.
 *
 * Les niveaux de titre commencent à `h3` : le titre de la leçon occupe déjà
 * le niveau au-dessus dans la page. Enchaîner sur `h1` casserait le plan du
 * document, ce que les lecteurs d'écran suivent pour naviguer.
 */
export function versHtml(texte: string): string {
  const lignes = echapper(texte.replace(/\r\n/g, "\n")).split("\n");
  const sortie: string[] = [];
  let liste: { type: "ul" | "ol"; items: string[] } | null = null;
  let paragraphe: string[] = [];

  const viderParagraphe = () => {
    if (!paragraphe.length) return;
    sortie.push(`<p>${enrichirLigne(paragraphe.join(" "))}</p>`);
    paragraphe = [];
  };

  const viderListe = () => {
    if (!liste) return;
    const items = liste.items.map((i) => `<li>${enrichirLigne(i)}</li>`).join("");
    sortie.push(`<${liste.type}>${items}</${liste.type}>`);
    liste = null;
  };

  // Index explicite : un tableau consomme plusieurs lignes d'un coup, ce
  // qu'une boucle `for…of` ne permet pas.
  for (let index = 0; index < lignes.length; index++) {
    const ligne = lignes[index].trim();

    if (!ligne) {
      viderParagraphe();
      viderListe();
      continue;
    }

    const titre = /^(#{2,4})\s+(.*)$/.exec(ligne);
    if (titre) {
      viderParagraphe();
      viderListe();
      // ## → h3, ### → h4, #### → h4 (le nettoyeur s'arrête à h4).
      const niveau = Math.min(4, titre[1].length + 1);
      sortie.push(`<h${niveau}>${enrichirLigne(titre[2])}</h${niveau}>`);
      continue;
    }

    // Tableau : on ramasse toutes les lignes consécutives qui commencent et
    // finissent par une barre verticale.
    if (estLigneTableau(ligne)) {
      viderParagraphe();
      viderListe();
      const bloc: string[] = [ligne];
      while (index + 1 < lignes.length && estLigneTableau(lignes[index + 1].trim())) {
        index++;
        bloc.push(lignes[index].trim());
      }
      sortie.push(tableauHtml(bloc));
      continue;
    }

    const puce = /^[-•*]\s+(.*)$/.exec(ligne);
    if (puce) {
      viderParagraphe();
      if (liste?.type !== "ul") viderListe();
      liste ??= { type: "ul", items: [] };
      liste.items.push(puce[1]);
      continue;
    }

    const numero = /^\d+[.)]\s+(.*)$/.exec(ligne);
    if (numero) {
      viderParagraphe();
      if (liste?.type !== "ol") viderListe();
      liste ??= { type: "ol", items: [] };
      liste.items.push(numero[1]);
      continue;
    }

    viderListe();
    paragraphe.push(ligne);
  }

  viderParagraphe();
  viderListe();
  return sortie.join("");
}

/**
 * Le même texte, débarrassé de son balisage.
 *
 * Indispensable : c'est cette version que lit la voix off. Servie telle
 * quelle, la synthèse prononcerait les astérisques et les dièses.
 */
export function versTextePlat(texte: string): string {
  return texte
    .replace(/\r\n/g, "\n")
    // Séparateur de tableau : rien à prononcer.
    .replace(/^\|[\s:|-]+\|$/gm, "")
    // Les cellules deviennent une énumération lisible à voix haute.
    .replace(/^\|(.+)\|$/gm, (_, contenu: string) =>
      contenu
        .split("|")
        .map((c) => c.trim())
        .filter(Boolean)
        .join(", ")
    )
    .replace(/\[([^\]\n]+)\]\([^)\s]+\)/g, "$1")
    .replace(/^#{2,4}\s+/gm, "")
    .replace(/\*\*([^*\n]+)\*\*/g, "$1")
    .replace(/(^|[\s(])\*([^*\n]+)\*/g, "$1$2")
    .replace(/^[-•*]\s+/gm, "")
    .replace(/^(\d+)[.)]\s+/gm, "$1. ")
    .trim();
}

/** Le texte contient-il un balisage qui mérite une conversion ? */
export function contientBalisage(texte: string): boolean {
  return (
    /^#{2,4}\s+/m.test(texte) ||
    /\*\*[^*\n]+\*\*/.test(texte) ||
    /^[-•]\s+/m.test(texte) ||
    /^\|.+\|$/m.test(texte) ||
    /\[[^\]\n]+\]\((https?:\/\/|\/|mailto:)[^)\s]+\)/.test(texte)
  );
}
