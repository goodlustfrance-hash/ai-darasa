import { enTexte } from "./normaliser-blocs";
import type { LessonBlock } from "./types";

// ============================================================
// Ce que la voix off dit, et sous quelle clé on le range.
//
// Ces deux fonctions vivent à part parce qu'elles servent des deux côtés :
// le générateur de HTML les emploie pour écrire les attributs des blocs, la
// pré-génération de l'audio pour savoir quoi fabriquer. Les laisser dans
// l'un des deux modules créait un import circulaire — et, plus grave, la
// tentation de les dupliquer. Or si les deux versions divergent, l'audio
// embarqué ne correspond plus au bloc qu'il accompagne : la voix raconte
// autre chose, sans la moindre erreur pour le signaler.
// ============================================================

/** Texte qu'un bloc fait dire à la voix off. Vide = bloc silencieux. */
export function texteVoix(block: LessonBlock): string {
  switch (block.type) {
    case "heading":
      return block.content;
    case "text":
      return enTexte(block.content);
    case "image":
      return block.caption ?? "";
    default:
      return "";
  }
}

/** Clé d'un bloc dans la table d'audio embarquée. */
export function cleAudio(mi: number, li: number, bi: number): string {
  return `a${mi}-${li}-${bi}`;
}
