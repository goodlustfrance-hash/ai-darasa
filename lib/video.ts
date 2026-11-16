import { extractYoutubeId } from "./youtube";

// ============================================================
// Adresse d'affichage d'une vidéo.
//
// Le bloc vidéo ne connaissait que YouTube. Pour tout le reste, il posait
// l'adresse fournie telle quelle dans un cadre — et une adresse de PARTAGE
// n'est pas une adresse d'INTÉGRATION. La page de partage de FlexClip, par
// exemple, est une page complète avec son en-tête et ses boutons ; la plupart
// de ces pages refusent d'ailleurs d'être encadrées, et le lecteur restait
// vide sans rien dire.
//
// Chaque service publie pourtant la forme intégrable de ses liens. On la
// reconstruit ici, à partir de l'adresse que le formateur a sous les yeux —
// celle du bouton « Partager », la seule qu'il ait vraiment à portée de main.
// ============================================================

export type SourceVideo =
  /** Fichier lisible directement par le navigateur. */
  | { kind: "fichier"; src: string }
  /** Page à encadrer. */
  | { kind: "cadre"; src: string };

/** Fichier vidéo servi tel quel — import local ou lien direct. */
const FICHIER = /\.(mp4|webm|ogg|ogv|mov|m4v)(\?|#|$)/i;

/**
 * Traduit une adresse de partage en adresse d'affichage.
 *
 * Les services couverts sont ceux qu'un formateur rencontre en pratique.
 * Pour les autres, l'adresse est laissée intacte : beaucoup de plateformes
 * acceptent d'être encadrées telles quelles, et il vaut mieux tenter que
 * refuser d'avance.
 */
export function sourceVideo(url: string): SourceVideo {
  const brut = (url ?? "").trim();
  if (!brut) return { kind: "cadre", src: "" };

  // YouTube — watch, youtu.be, shorts et embed.
  const yt = extractYoutubeId(brut);
  if (yt) return { kind: "cadre", src: `https://www.youtube.com/embed/${yt}` };

  // Fichier : lu par la balise <video>, avec les commandes du navigateur.
  if (FICHIER.test(brut)) return { kind: "fichier", src: brut };

  // Un média importé sur la plateforme n'a pas toujours d'extension dans son
  // adresse ; le serveur, lui, annonce son type correctement.
  if (/\/api\/media\//.test(brut)) return { kind: "fichier", src: brut };

  // Vimeo — https://vimeo.com/123456789 (et les liens non listés /123/abc).
  const vimeo = /vimeo\.com\/(?:video\/)?(\d+)(?:\/([0-9a-zA-Z]+))?/.exec(brut);
  if (vimeo) {
    const jeton = vimeo[2] ? `?h=${vimeo[2]}` : "";
    return { kind: "cadre", src: `https://player.vimeo.com/video/${vimeo[1]}${jeton}` };
  }

  // FlexClip — la page de partage et la page d'intégration ne diffèrent que
  // par un segment. Le préfixe de langue (/fr/, /es/…) est conservé.
  const flex = /^(https?:\/\/(?:www\.)?flexclip\.com(?:\/[a-z]{2})?)\/share\/(.+?)(?:\.html)?\/?$/i.exec(brut);
  if (flex) return { kind: "cadre", src: `${flex[1]}/embed/${flex[2]}.html` };

  // Loom — /share/<id> devient /embed/<id>.
  const loom = /loom\.com\/share\/([0-9a-f]{16,})/i.exec(brut);
  if (loom) return { kind: "cadre", src: `https://www.loom.com/embed/${loom[1]}` };

  // Dailymotion — dai.ly/<id> ou /video/<id>.
  const dm = /(?:dailymotion\.com\/video|dai\.ly)\/([a-zA-Z0-9]+)/.exec(brut);
  if (dm) return { kind: "cadre", src: `https://www.dailymotion.com/embed/video/${dm[1]}` };

  // Google Drive — /file/d/<id>/view devient /preview.
  const drive = /drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/.exec(brut);
  if (drive) return { kind: "cadre", src: `https://drive.google.com/file/d/${drive[1]}/preview` };

  return { kind: "cadre", src: brut };
}

/**
 * Le lien a-t-il été reconnu et transformé ?
 *
 * Sert à rassurer le formateur dans l'éditeur : sans retour, une adresse
 * acceptée en silence puis affichée dans un cadre vide ne dit pas où est le
 * problème.
 */
export function serviceVideo(url: string): string | null {
  const brut = (url ?? "").trim();
  if (!brut) return null;
  if (extractYoutubeId(brut)) return "YouTube";
  if (/\/api\/media\//.test(brut)) return "Fichier importé";
  if (FICHIER.test(brut)) return "Fichier vidéo";
  if (/vimeo\.com/.test(brut)) return "Vimeo";
  if (/flexclip\.com/i.test(brut)) return "FlexClip";
  if (/loom\.com/i.test(brut)) return "Loom";
  if (/dailymotion\.com|dai\.ly/i.test(brut)) return "Dailymotion";
  if (/drive\.google\.com/i.test(brut)) return "Google Drive";
  return null;
}

// ============================================================
// Les cadres morts des cours déjà enregistrés.
//
// Jusqu'en novembre 2026, la génération posait dans chaque bloc vidéo un
// lecteur YouTube en mode « recherche » :
//
//     https://www.youtube.com/embed?listType=search&list=<requête>
//
// YouTube a retiré ce mode en 2020 : le cadre affiche « Cette vidéo n'est
// pas disponible ». Les cours à venir n'en reçoivent plus, mais ceux qui
// sont en base en sont pleins — et les corriger un par un n'est pas un
// travail à demander aux formateurs.
//
// Ces adresses sont donc reconnues À LA LECTURE et traitées comme un
// emplacement vide : rien chez l'étudiant, et dans l'éditeur la requête
// d'origine, prête à être relancée. Aucune donnée n'est réécrite.
// ============================================================

/** Requête d'un ancien lecteur « recherche », ou `null` si ce n'en est pas un. */
export function requeteRechercheMorte(url: string): string | null {
  const brut = (url ?? "").trim();
  if (!/youtube\.com\/embed\/?\?/i.test(brut)) return null;
  try {
    const params = new URL(brut).searchParams;
    if (params.get("listType") !== "search") return null;
    return params.get("list") ?? "";
  } catch {
    return null;
  }
}

/** Le bloc a-t-il quelque chose à montrer à un étudiant ? */
export function videoAffichable(url: string): boolean {
  const brut = (url ?? "").trim();
  return brut !== "" && requeteRechercheMorte(brut) === null;
}
