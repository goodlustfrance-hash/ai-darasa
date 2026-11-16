import type { AIGeneratedCourse } from "@/lib/types";

// ============================================================
// Du plan et des leçons rédigées au cours généré.
//
// POURQUOI UN FICHIER POUR SI PEU. Cet assemblage vivait au milieu de la
// page de génération, sous la forme d'une recopie champ par champ. Quand le
// rédacteur a appris à produire des citations, des accordéons et des
// chiffres-clés, la route les rendait, le constructeur de blocs savait les
// lire — et cette recopie, entre les deux, ne les nommait pas. Aucun de ces
// blocs n'est jamais arrivé dans un cours généré, sans la moindre erreur :
// un champ non recopié n'échoue pas, il manque.
//
// La liste des champs est donc déclarée UNE fois, ci-dessous, sous une forme
// que le compilateur vérifie : ajouter un champ au contrat d'une leçon sans
// dire ici ce qu'on en fait ne compile plus.
// ============================================================

type Lecon = AIGeneratedCourse["modules"][number]["lessons"][number];

/** Le plan rendu par la première étape de la génération. */
export interface PlanCours {
  title: string;
  description: string;
  objectives?: string[];
  cover_image_prompt?: string;
  modules: { title: string; lessons: { title: string; media_ids?: string[] }[] }[];
}

/**
 * D'où vient chaque champ d'une leçon.
 *
 *   « redacteur » — recopié depuis la réponse de l'IA ;
 *   « plan »      — vient du plan, pas du rédacteur ;
 *   « plus-tard » — rempli par une passe ultérieure (illustrations, vidéos).
 *
 * `Record<keyof Lecon, …>` est ce qui fait le travail : une clé du contrat
 * absente de cette table est une erreur de compilation.
 */
const PROVENANCE: Record<keyof Lecon, "redacteur" | "plan" | "plus-tard"> = {
  title: "plan",
  media_ids: "plan",
  text_content: "redacteur",
  besoin_image: "redacteur",
  image_prompt: "redacteur",
  image_caption: "redacteur",
  besoin_video: "redacteur",
  video_search: "redacteur",
  citation: "redacteur",
  accordeon: "redacteur",
  chiffres: "redacteur",
  diaporama: "redacteur",
  exercise: "redacteur",
  quiz: "redacteur",
  // Posé par la répartition des QCM du support, avant l'assemblage : il
  // arrive donc avec le contenu de la leçon, comme les champs du rédacteur.
  quiz_support: "redacteur",
  image_url: "plus-tard",
  video_url: "plus-tard",
  video_titre: "plus-tard",
};

const DU_REDACTEUR = (Object.keys(PROVENANCE) as (keyof Lecon)[]).filter(
  (champ) => PROVENANCE[champ] === "redacteur"
);

/**
 * Assemble le cours.
 *
 * `contenus` suit l'ordre de lecture : toutes les leçons du premier module,
 * puis celles du deuxième. Une leçon sans contenu — rédaction interrompue —
 * garde son titre et un texte vide plutôt que de faire tomber l'ensemble.
 */
export function assemblerCours(
  plan: PlanCours,
  contenus: (Record<string, unknown> | null | undefined)[]
): AIGeneratedCourse {
  let rang = 0;
  return {
    title: plan.title,
    description: plan.description,
    objectives: plan.objectives ?? [],
    cover_image_prompt: plan.cover_image_prompt,
    modules: plan.modules.map((mod) => ({
      title: mod.title,
      lessons: mod.lessons.map((les) => {
        const contenu = contenus[rang++] ?? {};
        const lecon: Record<string, unknown> = { title: les.title, media_ids: les.media_ids };
        for (const champ of DU_REDACTEUR) {
          if (contenu[champ] != null) lecon[champ] = contenu[champ];
        }
        // Le texte est le seul champ obligatoire du contrat.
        lecon.text_content = String(contenu.text_content ?? "");
        return lecon as unknown as Lecon;
      }),
    })),
  };
}
