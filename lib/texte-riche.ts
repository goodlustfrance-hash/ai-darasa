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

/** Gras et italique, à l'intérieur d'une ligne déjà échappée. */
function enrichirLigne(ligne: string): string {
  return (
    ligne
      // Le gras d'abord : `**` contient `*`, l'ordre inverse le couperait.
      .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s.,;:!?)]|$)/g, "$1<em>$2</em>")
      // Le tiret cadratin isolé sert de séparateur typographique, pas de
      // liste : on ne le touche pas ici.
      .trim()
  );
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

  for (const brute of lignes) {
    const ligne = brute.trim();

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
    .replace(/^#{2,4}\s+/gm, "")
    .replace(/\*\*([^*\n]+)\*\*/g, "$1")
    .replace(/(^|[\s(])\*([^*\n]+)\*/g, "$1$2")
    .replace(/^[-•*]\s+/gm, "")
    .replace(/^(\d+)[.)]\s+/gm, "$1. ")
    .trim();
}

/** Le texte contient-il un balisage qui mérite une conversion ? */
export function contientBalisage(texte: string): boolean {
  return /^#{2,4}\s+/m.test(texte) || /\*\*[^*\n]+\*\*/.test(texte) || /^[-•]\s+/m.test(texte);
}
