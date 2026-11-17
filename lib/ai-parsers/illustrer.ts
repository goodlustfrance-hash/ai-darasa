import type { AIGeneratedCourse } from "@/lib/types";
import { rangerImage } from "@/lib/media-upload";
import type { LangueFormation } from "@/lib/langue-formation";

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
// Sans clé d'images, elle ne fait rien et n'échoue pas : le cours sort
// sans illustration, et le bilan de génération le dit. Une génération de
// cours ne doit jamais tomber parce qu'une illustration manque.
// ============================================================

export interface Avancement {
  done: number;
  total: number;
  label: string;
}

/** Une seule image à la fois : les fournisseurs facturent et limitent. */
async function produire(
  prompt: string,
  provider?: string,
  langue?: LangueFormation
): Promise<{ image?: string; sansCle?: boolean }> {
  const res = await fetch("/api/ai/image", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      prompt,
      format: "paysage",
      ...(provider ? { provider } : {}),
      ...(langue ? { langue } : {}),
    }),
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
  onProgress?: (a: Avancement) => void,
  /** L'IA choisie par le formateur pour les images ; vide = le classement habituel. */
  provider?: string,
  /** Langue de la formation : celle des mots que les images affichent. */
  langue?: LangueFormation
): Promise<{ demandees: number; produites: number; sansCle: boolean }> {
  const aFaire: { prompt: string; nom: string; poser: (url: string) => void }[] = [];

  if (course.cover_image_prompt) {
    aFaire.push({
      prompt: course.cover_image_prompt,
      nom: `Couverture — ${course.title}`,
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
      if (demande && lesson.image_prompt) {
        aFaire.push({
          prompt: lesson.image_prompt,
          nom: lesson.title,
          poser: (url) => {
            lesson.image_url = url;
          },
        });
      }

      // Les diapositives que le rédacteur a voulu illustrer — deux au plus
      // par diaporama, le nombre est déjà borné à la réception.
      for (const diapo of lesson.diaporama ?? []) {
        if (!diapo.image_prompt) continue;
        aFaire.push({
          prompt: diapo.image_prompt,
          nom: `${lesson.title} — ${diapo.titre}`,
          poser: (url) => {
            diapo.image_url = url;
          },
        });
      }
    }
  }

  if (aFaire.length === 0) return { demandees: 0, produites: 0, sansCle: false };

  let faites = 0;
  let produites = 0;
  for (const tache of aFaire) {
    onProgress?.({
      done: faites,
      total: aFaire.length,
      label: `Illustration ${faites + 1} / ${aFaire.length}`,
    });

    try {
      const { image, sansCle } = await produire(tache.prompt, provider, langue);
      // Aucune clé d'images : la passe s'arrête là. Le cours sortira sans
      // illustration, et l'appelant le dit au formateur — il n'y a plus de
      // service gratuit derrière, voir lib/course-store.ts.
      if (sansCle) return { demandees: aFaire.length, produites, sansCle: true };
      // Rangée comme un fichier importé : le cours n'en retient que
      // l'adresse, au lieu de porter l'image entière dans son JSON.
      if (image) {
        tache.poser(await rangerImage(image, tache.nom));
        produites += 1;
      }
    } catch {
      // Une image ratée ne doit pas coûter le cours entier : la leçon
      // s'en passera.
    }

    faites += 1;
  }

  onProgress?.({
    done: aFaire.length,
    total: aFaire.length,
    label: `${produites} illustration${produites > 1 ? "s" : ""} produite${produites > 1 ? "s" : ""}`,
  });
  return { demandees: aFaire.length, produites, sansCle: false };
}

// ============================================================
// Démonstrations filmées.
//
// Le rédacteur ne rend qu'une REQUÊTE de recherche. Cette passe la résout en
// une vraie vidéo, intégrable, par l'API officielle de YouTube — voir
// lib/ai/youtube-recherche.ts pour ce qui se passait avant.
//
// Sans clé YouTube elle ne fait rien : la leçon gardera un bloc vidéo À
// COMPLÉTER, visible du formateur seul, avec la requête suggérée.
// ============================================================

/** Rend le nombre de vidéos retrouvées, et dit si une clé manquait. */
export async function trouverVideos(
  course: AIGeneratedCourse,
  onProgress?: (a: Avancement) => void,
  /** Langue de la formation : une démonstration se cherche dans cette langue. */
  langue?: LangueFormation
): Promise<{ trouvees: number; demandees: number; sansCle: boolean }> {
  const aFaire = course.modules
    .flatMap((m) => m.lessons)
    .filter((l) => l.besoin_video !== false && l.video_search && !l.video_url);

  let trouvees = 0;
  for (let i = 0; i < aFaire.length; i++) {
    const lecon = aFaire[i];
    onProgress?.({
      done: i,
      total: aFaire.length,
      label: `Recherche des démonstrations vidéo — ${i + 1} / ${aFaire.length}`,
    });

    try {
      const res = await fetch("/api/ai/video-recherche", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requete: lecon.video_search, ...(langue ? { langue } : {}) }),
      });
      // Pas de clé : inutile de reposer la question aux leçons suivantes.
      if (res.status === 424) return { trouvees, demandees: aFaire.length, sansCle: true };
      // Quota du jour épuisé : même constat, la suite échouerait pareil.
      if (res.status === 429) break;

      const data = await res.json().catch(() => ({}));
      if (res.ok && data.video?.url) {
        lecon.video_url = String(data.video.url);
        lecon.video_titre = String(data.video.titre ?? "");
        trouvees += 1;
      }
    } catch {
      // Une vidéo introuvable ne doit pas coûter le cours.
    }
  }

  return { trouvees, demandees: aFaire.length, sansCle: false };
}
