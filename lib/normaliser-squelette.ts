// ============================================================
// Remise en forme du squelette de cours produit par un modèle.
//
// Le contrat demandé dans l'invite est :
//   modules: [{ title, lessons: [{ title }] }]
//
// Les modèles s'en écartent régulièrement, et pas de la même façon selon le
// fournisseur. Les écarts observés ou attendus :
//   — leçons rendues comme de simples CHAÎNES : ["Les zones", "Les EPI"] ;
//   — clés françaises : « titre », « leçons », « chapitres » ;
//   — clés synonymes : « name », « lesson_title », « heading ».
//
// Le premier cas est le plus traître : `lessons.map(l => l.title)` ne plante
// pas sur une chaîne, il rend `undefined`. La génération partait alors leçon
// par leçon avec un titre vide, et échouait au premier appel sur
// « Paramètres de leçon manquants — leçon "undefined" » — un message qui
// désigne le symptôme et non la cause.
//
// On remet donc le squelette au contrat AVANT de le rendre au navigateur.
// ============================================================

export interface SqueletteLecon {
  title: string;
  media_ids?: string[];
}
export interface SqueletteModule {
  title: string;
  lessons: SqueletteLecon[];
}

const CLES_TITRE = ["title", "titre", "name", "nom", "heading", "lesson_title", "module_title"];
const CLES_LECONS = ["lessons", "lecons", "leçons", "lessons_list", "items", "chapters", "chapitres"];
const CLES_MODULES = ["modules", "chapters", "chapitres", "sections", "parts"];

function premiereChaine(o: Record<string, unknown>, cles: string[]): string {
  for (const cle of cles) {
    const v = o[cle];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return "";
}

function premierTableau(o: Record<string, unknown>, cles: string[]): unknown[] {
  for (const cle of cles) {
    if (Array.isArray(o[cle])) return o[cle] as unknown[];
  }
  return [];
}

/** Titre d'une entrée, qu'elle soit une chaîne ou un objet. */
function titreDe(entree: unknown): string {
  if (typeof entree === "string") return entree.trim();
  if (entree && typeof entree === "object") {
    return premiereChaine(entree as Record<string, unknown>, CLES_TITRE);
  }
  return "";
}

/**
 * Ramène les modules au contrat, en écartant ce qui n'a pas de titre
 * exploitable — une leçon sans titre ne peut pas être rédigée, autant la
 * retirer ici plutôt que d'échouer au milieu de la génération.
 */
export function normaliserSquelette(brut: unknown): SqueletteModule[] {
  if (!brut || typeof brut !== "object") return [];
  const racine = brut as Record<string, unknown>;

  return premierTableau(racine, CLES_MODULES)
    .map((m): SqueletteModule | null => {
      const titreModule = titreDe(m);
      if (!titreModule) return null;

      const brutLecons =
        m && typeof m === "object"
          ? premierTableau(m as Record<string, unknown>, CLES_LECONS)
          : [];

      const lessons = brutLecons
        .map((l): SqueletteLecon | null => {
          const titre = titreDe(l);
          if (!titre) return null;
          const medias =
            l && typeof l === "object" && Array.isArray((l as Record<string, unknown>).media_ids)
              ? ((l as Record<string, unknown>).media_ids as unknown[]).filter(
                  (x): x is string => typeof x === "string"
                )
              : undefined;
          return medias?.length ? { title: titre, media_ids: medias } : { title: titre };
        })
        .filter((l): l is SqueletteLecon => l !== null);

      // Un module sans aucune leçon exploitable ne produirait rien.
      if (!lessons.length) return null;
      return { title: titreModule, lessons };
    })
    .filter((m): m is SqueletteModule => m !== null);
}
