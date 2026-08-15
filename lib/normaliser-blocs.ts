// ============================================================
// Remise en texte des champs qu'un modèle a rendus structurés.
//
// Le contrat demande `{ "type": "text", "content": "…" }`. Mistral, sur des
// leçons contenant un cas pratique, rend à la place un OBJET :
//
//   { "title": "Cas pratique : …", "description": "…", "steps": [ … ] }
//
// L'éditeur appelle `content.split("\n\n")` pour composer ses paragraphes :
// la page entière tombait sur « a.split is not a function », et le cours
// devenait inaccessible alors qu'il était correctement enregistré.
//
// Ce contenu est pédagogiquement valable — c'est un exercice rédigé. On ne
// le jette donc pas : on le remet à plat en Markdown, la forme que l'éditeur
// et le lecteur savent afficher. La conversion a lieu à la LECTURE, ce qui
// répare aussi les cours déjà en base.
// ============================================================

/** Intitulés des champs que les modèles produisent le plus souvent. */
const TITRES: Record<string, string> = {
  title: "",              // sert de titre au bloc, pas de sous-section
  description: "",        // corps principal
  steps: "Étapes",
  expected_steps: "Étapes attendues",
  expected_output: "Résultat attendu",
  solution: "Corrigé",
  solution_expected: "Corrigé attendu",
  materials: "Matériel",
  quiz: "Questions",
  question: "Question",
  answer: "Réponse",
  action: "Action",
  details: "Détail",
};

function intitule(cle: string): string {
  if (cle in TITRES) return TITRES[cle];
  // « expected_output » → « Expected output » : mieux qu'une clé brute.
  return cle.replace(/[_-]+/g, " ").replace(/^./, (c) => c.toUpperCase());
}

/**
 * Rend n'importe quelle valeur sous forme de texte lisible.
 * Une chaîne ressort inchangée : le cas normal ne coûte rien.
 */
export function enTexte(valeur: unknown, profondeur = 0): string {
  if (valeur == null) return "";
  if (typeof valeur === "string") return valeur;
  if (typeof valeur === "number" || typeof valeur === "boolean") return String(valeur);

  // Garde-fou : un contenu anormalement imbriqué ne doit pas partir en boucle.
  if (profondeur > 4) return "";

  if (Array.isArray(valeur)) {
    return valeur
      .map((v) => {
        const t = enTexte(v, profondeur + 1).trim();
        if (!t) return "";
        // Les listes déjà numérotées par le modèle ne reçoivent pas de puce
        // en plus — on se retrouverait avec « - 1. Analyse… ».
        return /^([-*•]|\d+[.)])\s/.test(t) ? t : `- ${t}`;
      })
      .filter(Boolean)
      .join("\n");
  }

  if (typeof valeur === "object") {
    const morceaux: string[] = [];
    for (const [cle, v] of Object.entries(valeur as Record<string, unknown>)) {
      const rendu = enTexte(v, profondeur + 1).trim();
      if (!rendu) continue;
      if (cle === "title") {
        morceaux.push(`**${rendu}**`);
      } else if (cle === "description") {
        morceaux.push(rendu);
      } else {
        const t = intitule(cle);
        morceaux.push(t ? `**${t}**\n${rendu}` : rendu);
      }
    }
    return morceaux.join("\n\n");
  }

  return "";
}

/** Un bloc dont le texte a pu arriver structuré. */
type Bloc = Record<string, unknown> & { type?: string };

/**
 * Remet à plat les champs textuels d'un bloc.
 *
 * Seuls les champs censés être du texte sont touchés. `questions` d'un quiz
 * ou `items` d'une liste sont des tableaux PAR CONTRAT : les aplatir
 * casserait l'affichage au lieu de le réparer.
 */
const CHAMPS_TEXTE = ["content", "text", "caption", "title", "answer", "explanation"] as const;

export function normaliserBloc(bloc: Bloc): Bloc {
  let modifie: Bloc | null = null;
  for (const champ of CHAMPS_TEXTE) {
    const v = bloc[champ];
    if (v != null && typeof v !== "string") {
      const t = enTexte(v);
      if (t) {
        modifie = modifie ?? { ...bloc };
        modifie[champ] = t;
      }
    }
  }
  return modifie ?? bloc;
}

/** Applique la remise à plat à tout l'arbre d'un cours. */
export function normaliserModules<T>(modules: T): T {
  if (!Array.isArray(modules)) return modules;
  return modules.map((m: Record<string, unknown>) => {
    const lecons = m?.lessons;
    if (!Array.isArray(lecons)) return m;
    return {
      ...m,
      lessons: lecons.map((l: Record<string, unknown>) => {
        const blocs = l?.blocks;
        if (!Array.isArray(blocs)) return l;
        return { ...l, blocks: blocs.map((b) => normaliserBloc(b as Bloc)) };
      }),
    };
  }) as T;
}
