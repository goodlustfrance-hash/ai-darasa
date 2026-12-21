import type { Course } from "./types";
import { langueDuCours } from "./langue-formation";

// Les apostrophes délimitent les mots : « l'électro cardio gramme » garde son « l' ».
const mot = new RegExp("[\\p{L}\\p{M}\\p{N}]+", "gu");
const terme = new RegExp("[\\p{L}\\p{M}\\p{N}]+(?:[-‑][\\p{L}\\p{M}\\p{N}]+)*", "gu");
const initiales = new RegExp("^\\p{Lu}{2,6}$", "u");
const cle = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f‑-]/g, "");
const intercalaires = {
  fr: new Set(["de", "du", "des", "le", "la", "les", "euh"]),
  en: new Set(["of", "the", "uh", "um"]),
  es: new Set(["de", "del", "el", "la", "eh"]),
  pt: new Set(["de", "do", "da", "dos", "das"]),
  ar: new Set(["من", "في", "ال"]),
};

/** Construit une fois par ouverture du formateur un lexique propre à ce cours. */
export function preparerDictee(cours: Course, passages: string[]) {
  const langue = langueDuCours(cours);
  const parasites = intercalaires[langue];
  const expressions = new Set<string>();
  const mots = new Map<string, string | null>();
  const sigles = new Set<string>();
  const ajouter = (texte: string) => {
    // Ne jamais contracter une expression attestée telle quelle dans le cours.
    const tokens = texte.match(mot) ?? [];
    for (let i = 1; i + 1 < tokens.length; i++) {
      if (parasites.has(tokens[i].toLowerCase())) {
        expressions.add(tokens.slice(i - 1, i + 2).map(cle).join(" "));
      }
    }
    for (const original of texte.match(terme) ?? []) {
      if (original.length > 60 || /^\d/.test(original)) continue;
      const id = cle(original);
      const sigle = initiales.test(original);
      if (id.length < 8 && !sigle && !/[a-z][A-Z]|[-‑]/.test(original)) continue;
      if (sigle) sigles.add(id);
      const precedent = mots.get(id);
      // Deux graphies concurrentes dans le cours : ne pas choisir à la place de l'élève.
      if (precedent !== undefined && precedent?.toLowerCase() !== original.toLowerCase()) {
        mots.set(id, null);
      } else if (!precedent || original === original.toLowerCase()) {
        mots.set(id, original);
      }
    }
  };
  ajouter(cours.title);
  for (const module of cours.modules) {
    ajouter(module.title);
    for (const lecon of module.lessons) ajouter(lecon.title);
  }
  passages.forEach(ajouter);

  function assembler(gauche: string, droite: string) {
    const id = gauche + droite;
    const exact = mots.get(id);
    if (exact !== undefined) return exact;
    // « tricot pigmentation » : seule la consonne muette à la coupure peut tomber.
    if (langue === "fr" && id.length >= 12 && gauche.length >= 5 && /[aeiou][tds]$/.test(gauche)) {
      return mots.get(gauche.slice(0, -1) + droite);
    }
  }

  return (texte: string) => {
    const tokens = Array.from(texte.matchAll(mot));
    let sortie = "", debut = 0;
    for (let i = 0; i < tokens.length; i++) {
      const premier = tokens[i];
      const a = premier.index!;
      const morceaux: string[] = [];
      let remplacement = "", dernier = i;
      for (let j = i; j < tokens.length && j < i + 6; j++) {
        const courant = tokens[j];
        if (j > i) {
          const avant = tokens[j - 1];
          const sep = texte.slice(avant.index! + avant[0].length, courant.index);
          if (!/^[\s‑-]+$/.test(sep)) break;
        }
        morceaux.push(cle(courant[0]));
        const id = morceaux.join("");
        if (id.length > 60) break;
        const sigle = sigles.has(id) && morceaux.every(m => m.length === 1);
        if (!sigle && (j - i > 2 || morceaux[0].length < 3 || id.length < 7)) continue;
        if (!sigle && j > i && courant[0].length < 3) continue;
        let cible = j === i + 1 ? assembler(morceaux[0], morceaux[1]) : mots.get(id);
        // « dermo de pigmentation » : un seul mot intercalaire, entre deux
        // fragments formant un terme long et non ambigu du lexique.
        if (cible === undefined && j === i + 2 && parasites.has(morceaux[1]) &&
            morceaux[0].length + morceaux[2].length >= 10 && !expressions.has(morceaux.join(" "))) {
          cible = assembler(morceaux[0], morceaux[2]);
        }
        if (!cible) continue;
        if (j === i && cible.toLowerCase() === courant[0].toLowerCase()) continue;
        remplacement = cible;
        dernier = j;
      }
      if (!remplacement) continue;
      if (/^[A-ZÀ-ÖØ-Þ]/.test(premier[0])) {
        remplacement = remplacement.charAt(0).toUpperCase() + remplacement.slice(1);
      } else if (/^[A-ZÀ-ÖØ-Þ][a-zà-öø-ÿ]+$/.test(remplacement)) {
        remplacement = remplacement.toLowerCase();
      }
      sortie += texte.slice(debut, a) + remplacement;
      debut = tokens[dernier].index! + tokens[dernier][0].length;
      i = dernier;
    }
    return sortie + texte.slice(debut);
  };
}
