import type { Ancre } from "@/lib/reprise";

// Les indices UTF-16 de Range et de textContent coïncident même si un mot
// est réparti entre plusieurs éléments (gras, liens, etc.).
export function ancreVisible(texte: Element, haut: number): Ancre | undefined {
  const arbre = document.createTreeWalker(texte, NodeFilter.SHOW_TEXT);
  const plage = document.createRange();
  let debut = 0;
  for (let n = arbre.nextNode(); n; n = arbre.nextNode()) {
    const contenu = n.nodeValue ?? "";
    const base = debut;
    debut += contenu.length;
    plage.selectNodeContents(n);
    if (plage.getBoundingClientRect().bottom <= haut || !contenu.trim()) continue;

    // Recherche dichotomique dans le paragraphe traversé par le haut de l'écran.
    let i = 0, fin = contenu.length;
    while (i < fin) {
      const milieu = Math.floor((i + fin) / 2);
      plage.setStart(n, milieu);
      plage.setEnd(n, milieu + 1);
      const rect = plage.getBoundingClientRect();
      if (rect.top + rect.height / 2 < haut) i = milieu + 1;
      else fin = milieu;
    }
    while (i < contenu.length && /\s/.test(contenu[i])) i++;
    if (i === contenu.length) continue;
    plage.setStart(n, i);
    plage.setEnd(n, i + 1);
    const rect = plage.getBoundingClientRect();
    if (!rect.height) continue;
    if (rect.top > haut + 200 || rect.top >= window.innerHeight) return;
    return { caractere: base + i, marge: Math.max(0, rect.top - haut), longueur: texte.textContent!.length };
  }
}

export function retrouverAncre(texte: Element, ancre: Ancre): Range | undefined {
  if (texte.textContent?.length !== ancre.longueur) return;
  const arbre = document.createTreeWalker(texte, NodeFilter.SHOW_TEXT);
  let i = ancre.caractere;
  for (let n = arbre.nextNode(); n; n = arbre.nextNode()) {
    const taille = n.nodeValue?.length ?? 0;
    if (i < taille) {
      const plage = document.createRange();
      plage.setStart(n, i);
      plage.setEnd(n, i + 1);
      return plage;
    }
    i -= taille;
  }
}
