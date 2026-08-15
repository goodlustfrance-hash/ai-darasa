// ============================================================
// Lecture tolérante du JSON rendu par un modèle.
//
// Le contrat est clair — « réponds UNIQUEMENT avec un objet JSON » — et les
// grands modèles le respectent. Les petits modèles, ceux des paliers
// gratuits en particulier, le respectent moins bien : ils annoncent leur
// réponse, l'enrobent de backticks, laissent traîner une virgule, ou
// écrivent un vrai retour à la ligne au milieu d'une chaîne. Le JSON est
// alors juste — au sens du contenu — mais refusé par `JSON.parse`.
//
// Rejeter ces réponses revient à jeter une leçon entièrement rédigée pour un
// caractère de trop. Ce module tente donc, dans l'ordre :
//   1. la lecture directe,
//   2. le retrait des enrobages (backticks, raisonnement, prose),
//   3. l'extraction de l'objet équilibré,
//   4. des réparations ciblées et réversibles.
//
// Ce qu'il ne fait PAS : compléter une réponse coupée en cours de route.
// Une leçon amputée de son quiz s'enregistrerait sans que personne ne le
// voie ; mieux vaut le dire. La troncature garde donc son message propre.
// ============================================================

export type MotifEchec = "coupee" | "illisible";

export interface EchecJson {
  ok: false;
  motif: MotifEchec;
  /** Début de ce que le modèle a réellement dit, pour le diagnostic */
  extrait: string;
}

export type ResultatJson<T> = { ok: true; valeur: T } | EchecJson;

/**
 * Retire ce qui entoure le JSON sans jamais toucher à l'intérieur.
 *
 * Les modèles à raisonnement visible (DeepSeek R1 et ses dérivés, très
 * présents sur les paliers gratuits d'OpenRouter) écrivent leur réflexion
 * dans la réponse elle-même, entre balises. Le JSON qui suit est parfait ;
 * c'est le préambule qui faisait échouer la lecture.
 */
function deshabiller(brut: string): string {
  return brut
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/<thinking>[\s\S]*?<\/thinking>/gi, "")
    .replace(/<\|[^|]*\|>/g, "")
    .replace(/^﻿/, "")
    .trim();
}

/** Contenu du premier bloc ```…``` , s'il y en a un. */
function contenuDuBlocDeCode(texte: string): string | null {
  const m = texte.match(/```(?:json|javascript|js)?\s*\n?([\s\S]*?)```/i);
  if (m?.[1]?.trim()) return m[1].trim();
  // Bloc ouvert mais jamais refermé : fréquent quand la réponse est coupée.
  const ouvert = texte.match(/```(?:json|javascript|js)?\s*\n?([\s\S]*)$/i);
  return ouvert?.[1]?.trim() || null;
}

/**
 * Bornes du premier objet JSON équilibré.
 *
 * `indexOf("{")` … `lastIndexOf("}")` paraissait suffisant, mais échoue dès
 * que le modèle commente sa réponse après coup — la moindre accolade dans la
 * prose finale déplaçait la borne de fin hors de l'objet. Le balayage suit
 * l'état réel : à l'intérieur d'une chaîne, une accolade n'est qu'un
 * caractère.
 */
function bornesObjet(texte: string): { debut: number; fin: number; equilibre: boolean } | null {
  const debut = texte.indexOf("{");
  if (debut < 0) return null;

  let profondeur = 0;
  let dansChaine = false;
  let echappe = false;

  for (let i = debut; i < texte.length; i++) {
    const c = texte[i];

    if (echappe) {
      echappe = false;
      continue;
    }
    if (c === "\\") {
      // La barre oblique inverse n'échappe que dans une chaîne ; ailleurs
      // elle n'a pas de sens en JSON et on l'ignore de la même façon.
      echappe = dansChaine;
      continue;
    }
    if (c === '"') {
      dansChaine = !dansChaine;
      continue;
    }
    if (dansChaine) continue;

    if (c === "{") profondeur++;
    else if (c === "}") {
      profondeur--;
      if (profondeur === 0) return { debut, fin: i, equilibre: true };
    }
  }

  // Jamais refermé : la réponse s'est arrêtée en chemin.
  return { debut, fin: texte.length - 1, equilibre: false };
}

/**
 * Réparations qui ne changent pas le sens.
 *
 * Chacune corrige une faute observée, et aucune ne touche au contenu des
 * chaînes autrement que pour rendre lisible ce qui y était déjà :
 *
 *  - un vrai saut de ligne au milieu d'une valeur — la faute la plus
 *    fréquente, parce que le modèle rédige des paragraphes et oublie que
 *    JSON veut « \n » et non un retour chariot ;
 *  - une virgule avant l'accolade fermante, héritée des habitudes
 *    JavaScript ;
 *  - un commentaire // ou (star) … (star), que JSON n'admet pas.
 */
function reparer(texte: string): string {
  let sortie = "";
  let dansChaine = false;
  let echappe = false;

  for (let i = 0; i < texte.length; i++) {
    const c = texte[i];

    if (dansChaine) {
      if (echappe) {
        sortie += c;
        echappe = false;
        continue;
      }
      if (c === "\\") {
        sortie += c;
        echappe = true;
        continue;
      }
      if (c === '"') {
        dansChaine = false;
        sortie += c;
        continue;
      }
      // Caractères de contrôle interdits en JSON, écrits tels quels.
      if (c === "\n") sortie += "\\n";
      else if (c === "\r") sortie += "\\r";
      else if (c === "\t") sortie += "\\t";
      else if (c < " ") sortie += "";
      else sortie += c;
      continue;
    }

    if (c === '"') {
      dansChaine = true;
      sortie += c;
      continue;
    }

    // Commentaire de ligne.
    if (c === "/" && texte[i + 1] === "/") {
      while (i < texte.length && texte[i] !== "\n") i++;
      continue;
    }
    // Commentaire de bloc.
    if (c === "/" && texte[i + 1] === "*") {
      i += 2;
      while (i < texte.length && !(texte[i] === "*" && texte[i + 1] === "/")) i++;
      i++;
      continue;
    }

    // Virgule superflue avant une fermeture.
    if (c === ",") {
      let j = i + 1;
      while (j < texte.length && /\s/.test(texte[j])) j++;
      if (texte[j] === "}" || texte[j] === "]") continue;
    }

    sortie += c;
  }

  return sortie;
}

/** Les 200 premiers caractères utiles, sur une seule ligne. */
function extrait(brut: string): string {
  const compact = brut.replace(/\s+/g, " ").trim();
  return compact.length > 200 ? `${compact.slice(0, 200)}…` : compact;
}

/**
 * Lit l'objet JSON d'une réponse de modèle, ou dit précisément pourquoi
 * elle est inexploitable.
 */
export function lireJsonDeModele<T>(brut: string): ResultatJson<T> {
  if (!brut?.trim()) return { ok: false, motif: "illisible", extrait: "" };

  const nu = deshabiller(brut);

  const candidats: string[] = [];
  const ajouter = (v: string | null | undefined) => {
    const t = v?.trim();
    if (t && !candidats.includes(t)) candidats.push(t);
  };

  ajouter(nu);
  ajouter(contenuDuBlocDeCode(nu));

  let coupee = false;
  for (const base of [...candidats]) {
    const bornes = bornesObjet(base);
    if (!bornes) continue;
    if (!bornes.equilibre) coupee = true;
    ajouter(base.slice(bornes.debut, bornes.fin + 1));
  }

  for (const candidat of candidats) {
    try {
      return { ok: true, valeur: JSON.parse(candidat) as T };
    } catch {
      /* on tente la réparation ci-dessous */
    }
  }
  for (const candidat of candidats) {
    try {
      return { ok: true, valeur: JSON.parse(reparer(candidat)) as T };
    } catch {
      /* candidat suivant */
    }
  }

  return { ok: false, motif: coupee ? "coupee" : "illisible", extrait: extrait(nu) };
}
