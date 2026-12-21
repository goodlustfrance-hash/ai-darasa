import { htmlToPlainText } from "./sanitize";
import type { LessonBlock } from "./types";

/** Extrait le texte lisible d'un bloc (null si le bloc n'a rien à dire). */
export function blockSpeechText(block: LessonBlock): string | null {
  switch (block.type) {
    case "heading":
    case "text": {
      // Le HTML enrichi prime : on en extrait le texte lisible
      if (block.html) {
        const plain = htmlToPlainText(block.html);
        return plain || null;
      }
      return block.content.trim() || null;
    }
    case "image":
      return block.caption?.trim() || null;
    case "quiz":
      return (
        `${block.title}. ` +
        block.questions
          .map(
            (q, i) =>
              `Question ${i + 1}. ${q.question}. ` +
              q.options.map((o, oi) => `${String.fromCharCode(65 + oi)}. ${o}.`).join(" ")
          )
          .join(" ")
      );
    case "video":
    case "pdf":
    case "embed":
    case "slides":
      return block.title?.trim() || null;
    case "quote":
      // L'auteur fait partie de ce qui est lu : une citation anonyme perd
      // ce qui lui donne son poids.
      return [block.content.trim(), block.author?.trim(), block.role?.trim()]
        .filter(Boolean)
        .join(". ") || null;
    case "accordion":
      return (
        block.items
          .map((v) => `${v.title}. ${htmlToPlainText(v.content)}`)
          .join(" ")
          .trim() || null
      );
    case "kpi":
      return (
        block.items
          .map((c) => `${c.value} ${c.suffix ?? ""}. ${c.label}.`.replace(/\s+/g, " "))
          .join(" ")
          .trim() || null
      );
    case "code":
      return null; // on ne lit pas le code à voix haute
    case "diaporama":
      // Le diaporama a son propre lecteur, qui enchaîne les diapositives au
      // rythme de la voix : lui poser en plus le bouton « Écouter » des
      // blocs ferait deux commandes pour la même parole.
      return null;
  }
}
