import type { AIGeneratedCourse } from "@/lib/types";

// ============================================================
// Illustration d'un cours généré.
//
// Le rédacteur a dit, leçon par leçon, si une image servait à quelque chose.
// Cette passe se contente de produire CE QUI A ÉTÉ DEMANDÉ, en s'appuyant
// sur le routeur — qui choisit le meilleur générateur d'images parmi les
// clés de l'organisation.
//
// Elle tourne dans le navigateur, entre deux appels au serveur : une
// fonction serverless ne tiendrait pas huit images dans ses 60 secondes.
//
// Sans clé d'images, elle ne fait rien et n'échoue pas : l'assemblage
// retombe alors sur le service gratuit, comme avant. Une génération de
// cours ne doit jamais tomber parce qu'une illustration manque.
// ============================================================

export interface Avancement {
  done: number;
  total: number;
  label: string;
}

/** Une seule image à la fois : les fournisseurs facturent et limitent. */
async function produire(prompt: string): Promise<{ image?: string; sansCle?: boolean }> {
  const res = await fetch("/api/ai/image", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt, format: "paysage" }),
  });

  // 424 : aucune clé d'images enregistrée. Inutile d'insister pour les
  // leçons suivantes — on le dit à l'appelant, qui arrête la passe.
  if (res.status === 424) return { sansCle: true };

  const data = await res.json().catch(() => ({}));
  return { image: typeof data.image === "string" ? data.image : undefined };
}

/**
 * Remplit `image_url` sur les leçons qui ont demandé une illustration, et
 * `cover_image_url` sur le cours. Modifie l'objet passé en argument.
 */
export async function illustrer(
  course: AIGeneratedCourse,
  onProgress?: (a: Avancement) => void
): Promise<void> {
  const aFaire: { prompt: string; poser: (url: string) => void }[] = [];

  if (course.cover_image_prompt) {
    aFaire.push({
      prompt: course.cover_image_prompt,
      poser: (url) => {
        course.cover_image_url = url;
      },
    });
  }

  for (const mod of course.modules) {
    for (const lesson of mod.lessons) {
      // `besoin_image` absent : cours produit avant cette règle, on suit
      // l'ancien critère plutôt que de tout illustrer ou rien du tout.
      const demande =
        typeof lesson.besoin_image === "boolean" ? lesson.besoin_image : Boolean(lesson.image_prompt);
      if (!demande || !lesson.image_prompt) continue;
      aFaire.push({
        prompt: lesson.image_prompt,
        poser: (url) => {
          lesson.image_url = url;
        },
      });
    }
  }

  if (aFaire.length === 0) return;

  let faites = 0;
  for (const tache of aFaire) {
    onProgress?.({
      done: faites,
      total: aFaire.length,
      label: `Illustration ${faites + 1} / ${aFaire.length}`,
    });

    try {
      const { image, sansCle } = await produire(tache.prompt);
      // Aucune clé d'images : la passe s'arrête là, sans bruit. Le cours
      // gardera les illustrations du service gratuit.
      if (sansCle) return;
      if (image) tache.poser(image);
    } catch {
      // Une image ratée ne doit pas coûter le cours entier : la leçon
      // retombera sur le service gratuit à l'assemblage.
    }

    faites += 1;
  }

  onProgress?.({
    done: aFaire.length,
    total: aFaire.length,
    label: `${aFaire.length} illustration${aFaire.length > 1 ? "s" : ""} produite${aFaire.length > 1 ? "s" : ""}`,
  });
}
