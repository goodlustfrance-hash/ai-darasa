// ============================================================
// Choix de la portion du support à donner au rédacteur d'une leçon.
//
// Le support entier ne peut pas être envoyé à chaque leçon : un cours de
// quinze leçons multiplierait par quinze le coût d'entrée, et la plupart des
// modèles refuseraient la longueur. Il fallait donc couper.
//
// Ce qui était fait — `source.slice(0, 9_000)` — coupait TOUJOURS au même
// endroit : les neuf mille premiers signes, pour toutes les leçons. Le
// rédacteur de la leçon 12 recevait donc l'introduction du document et
// jamais le chapitre qui la concerne. D'où des leçons qui « ne respectent
// pas le support » : la matière ne lui était simplement pas parvenue.
//
// On choisit désormais la portion qui parle du sujet de LA leçon.
// ============================================================

/** Mots trop courants pour distinguer un passage d'un autre. */
const MOTS_VIDES = new Set([
  "le", "la", "les", "un", "une", "des", "du", "de", "et", "ou", "à", "au",
  "aux", "en", "dans", "sur", "pour", "par", "avec", "sans", "que", "qui",
  "quoi", "dont", "est", "sont", "être", "avoir", "ce", "cet", "cette",
  "ces", "son", "sa", "ses", "leur", "leurs", "il", "elle", "ils", "elles",
  "plus", "moins", "tout", "tous", "toute", "toutes", "comme", "mais",
  "donc", "car", "ne", "pas", "se", "sa", "y", "d", "l", "n", "s",
]);

/** Mots significatifs d'un intitulé, accents retirés. */
function motsCles(texte: string): Set<string> {
  const mots = texte
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((m) => m.length > 2 && !MOTS_VIDES.has(m));
  return new Set(mots);
}

/** Découpe en paragraphes, en recollant les fragments trop courts. */
function paragraphes(source: string): string[] {
  const bruts = source.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const sortie: string[] = [];
  for (const p of bruts) {
    // Un titre isolé sur sa ligne n'a de sens qu'avec ce qui le suit :
    // séparé, il serait jugé peu pertinent et jeté avec son chapitre.
    if (sortie.length && sortie[sortie.length - 1].length < 120) {
      sortie[sortie.length - 1] += `\n${p}`;
    } else {
      sortie.push(p);
    }
  }
  return sortie;
}

/**
 * Portion du support la plus utile à la rédaction d'une leçon.
 *
 * `budget` est un nombre de signes, pas de mots : c'est ce qui décide du
 * coût de l'appel. Les paragraphes retenus gardent leur ORDRE D'ORIGINE —
 * les remettre par score mélangerait la progression du document et rendrait
 * les renvois internes incompréhensibles.
 */
export function extraitPertinent(
  source: string,
  sujet: string,
  budget: number
): string {
  const texte = source.trim();
  if (texte.length <= budget) return texte;

  const cles = motsCles(sujet);
  const blocs = paragraphes(texte);

  // Sans mot-clé exploitable — un intitulé fait de mots vides — on ne sait
  // rien classer : on rend le début, comme avant.
  if (cles.size === 0) return texte.slice(0, budget);

  const notes = blocs.map((bloc, index) => {
    const motsBloc = motsCles(bloc);
    let score = 0;
    for (const c of Array.from(cles)) if (motsBloc.has(c)) score += 1;
    // Rapporté à la longueur : sans cela un très long paragraphe l'emporte
    // toujours, par le seul effet du nombre.
    return { index, bloc, score: score / Math.sqrt(Math.max(1, bloc.length / 400)) };
  });

  // Le début du document donne le cadre — de quoi il parle, pour qui. On lui
  // réserve une part, même s'il ne mentionne pas le sujet de la leçon.
  const partEnTete = Math.floor(budget * 0.15);
  const enTete = texte.slice(0, partEnTete);
  let reste = budget - enTete.length;

  const classes = [...notes].sort((a, b) => b.score - a.score);

  const retenus = new Set<number>();
  for (const n of classes) {
    if (n.score <= 0) break;
    if (n.bloc.length + 2 > reste) continue;
    retenus.add(n.index);
    reste -= n.bloc.length + 2;
    if (reste < 200) break;
  }

  // Aucun passage n'a tenu dans la place restante — un budget serré face à
  // de longs chapitres. Retomber sur le début du document reviendrait à
  // refaire exactement ce qu'on corrige ici : on prend le passage le PLUS
  // pertinent et on le tronque, quitte à le livrer incomplet.
  if (retenus.size === 0) {
    const meilleur = classes.find((n) => n.score > 0);
    if (!meilleur) return texte.slice(0, budget);
    return `${enTete}

[…]

${meilleur.bloc.slice(0, Math.max(0, budget - enTete.length - 10))}`;
  }

  const choisis = notes
    .filter((n) => retenus.has(n.index))
    .map((n) => n.bloc)
    .join("\n\n");

  return `${enTete}\n\n[…]\n\n${choisis}`;
}
