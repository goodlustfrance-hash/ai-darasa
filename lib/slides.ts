// ============================================================
// Visionneuse de diapositives.
//
// Un navigateur ne sait pas ouvrir un .pptx. Le seul moyen d'afficher une
// présentation PowerPoint dans une page est de la faire rendre par un
// service tiers — Microsoft en propose un, gratuit et sans compte. Un PDF,
// lui, s'affiche nativement ; un lien Google Slides ou Canva a sa propre
// adresse d'intégration.
//
// Ce module choisit, pour une adresse donnée, la bonne façon de l'afficher.
// Il est volontairement sans dépendance : l'éditeur, le lecteur étudiant et
// l'export s'en servent tous, et doivent afficher la même chose.
// ============================================================

export type FormatDiapos = "auto" | "pdf" | "office" | "web";

/** Extensions que le service Microsoft sait rendre. */
const EXTENSIONS_OFFICE = /\.(pptx?|ppsx?|odp|docx?|xlsx?)(\?|#|$)/i;
const EXTENSION_PDF = /\.pdf(\?|#|$)/i;

/**
 * Adresse d'intégration d'un lien de présentation en ligne.
 *
 * Renvoie `null` si le lien n'est pas reconnu : on l'affichera alors tel
 * quel, ce qui marche pour tous les services qui acceptent d'être intégrés.
 */
function lienConnu(url: string): string | null {
  // Google Slides : l'adresse de PARTAGE se termine par /edit ou /view et
  // refuse d'être intégrée. C'est /embed qu'il faut viser.
  const google = /docs\.google\.com\/presentation\/d\/([A-Za-z0-9_-]+)/.exec(url);
  if (google) {
    return `https://docs.google.com/presentation/d/${google[1]}/embed?start=false&loop=false&delayms=60000`;
  }

  // Google Drive, tous types de fichiers.
  const drive = /drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/.exec(url);
  if (drive) return `https://drive.google.com/file/d/${drive[1]}/preview`;

  // Canva : la vue publique s'intègre en ajoutant ?embed.
  const canva = /canva\.com\/design\/([A-Za-z0-9_-]+)/.exec(url);
  if (canva) {
    const vue = url.includes("/view") ? url.split("?")[0] : `https://www.canva.com/design/${canva[1]}/view`;
    return `${vue}?embed`;
  }

  // SlideShare fournit déjà une adresse en /slideshow/embed_code/.
  if (/slideshare\.net\/slideshow\/embed_code/.test(url)) return url;

  // Prezi, Figma, Slides.com et consorts publient des adresses /embed déjà
  // prêtes : si elle est là, on n'y touche pas.
  if (/\/embed(\b|\/|\?)/.test(url)) return url;

  return null;
}

/**
 * Adresse à mettre dans l'iframe, pour un support donné.
 *
 * `origine` sert à rendre absolue l'adresse d'un fichier importé : le
 * service Microsoft va chercher le document LUI-MÊME, depuis ses propres
 * serveurs. Une adresse relative — ou pointant vers un poste de
 * développement — ne lui dit rien, et le cadre reste vide.
 */
export function sourceDiapos(
  url: string,
  format: FormatDiapos = "auto",
  origine = ""
): string {
  const propre = (url ?? "").trim();
  if (!propre) return "";

  const absolue = propre.startsWith("/") && origine ? `${origine}${propre}` : propre;

  if (format === "pdf") return affichagePdf(absolue);
  if (format === "web") return lienConnu(absolue) ?? absolue;
  if (format === "office") return visionneuseOffice(absolue);

  // Automatique : on reconnaît d'abord un service, puis une extension.
  const connu = lienConnu(absolue);
  if (connu) return connu;
  if (EXTENSION_PDF.test(absolue)) return affichagePdf(absolue);
  if (EXTENSIONS_OFFICE.test(absolue)) return visionneuseOffice(absolue);
  return absolue;
}

/**
 * Adresse d'un PDF présenté comme une planche de diapositives.
 *
 * Un PDF placé dans un cadre est pris en charge par la visionneuse du
 * navigateur, qui pose sa propre barre d'outils sombre par-dessus :
 * l'étudiant voyait un bandeau noir de contrôles là où il attendait des
 * diapositives, et le document lui-même réduit à ce qu'il en restait.
 *
 * Ces paramètres demandent à la visionneuse de s'effacer et d'ajuster la
 * page à la largeur du cadre. Ils ne font pas partie d'une norme : Chrome et
 * Edge les respectent, Firefox les ignore sans dommage — il affiche alors le
 * document avec sa propre barre, ce qui reste lisible.
 *
 * Une adresse qui porte déjà un fragment n'est pas touchée : elle vient
 * alors de quelqu'un qui a choisi sa page ou son zoom, et le savait.
 */
function affichagePdf(absolue: string): string {
  if (absolue.includes("#")) return absolue;
  return `${absolue}#toolbar=0&navpanes=0&view=FitH`;
}

function visionneuseOffice(absolue: string): string {
  return `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(
    avecExtensionOffice(absolue)
  )}`;
}

/**
 * Force une extension sur l'adresse d'un fichier importé qui n'en a pas.
 *
 * La visionneuse Microsoft refuse un document dont l'adresse ne dit pas de
 * quoi il s'agit : elle ne consulte pas le type déclaré par le serveur, elle
 * lit la FIN DE L'ADRESSE. Sans extension, le cadre reste désespérément vide,
 * sans message ni erreur.
 *
 * Les supports importés avant que l'adresse ne porte l'extension pointent
 * tous vers `/api/media/<uuid>` tout court. Plutôt que d'exiger de les
 * réimporter un par un, on ajoute ici l'extension qui manque : la route de
 * lecture ignore ce suffixe et sert le fichier avec son vrai type.
 *
 * Réservé aux adresses servies par ce site. Sur un lien extérieur, ajouter
 * quoi que ce soit produirait une adresse qui n'existe pas.
 */
function avecExtensionOffice(absolue: string): string {
  if (!absolue.includes("/api/media/")) return absolue;
  if (EXTENSIONS_OFFICE.test(absolue)) return absolue;
  const [chemin, ...reste] = absolue.split(/([?#])/);
  return `${chemin}.pptx${reste.join("")}`;
}

/**
 * Le support passe-t-il par un service extérieur pour s'afficher ?
 *
 * L'éditeur s'en sert pour prévenir : un fichier PowerPoint importé n'est
 * lisible que si l'adresse du site est joignable depuis Internet. Sur un
 * poste de développement, ou derrière un intranet, le cadre restera vide —
 * ce n'est pas une panne, et le dire évite une heure de recherche.
 */
export function passeParUnTiers(url: string, format: FormatDiapos = "auto"): boolean {
  const propre = (url ?? "").trim();
  if (!propre) return false;
  if (format === "office") return true;
  if (format === "pdf" || format === "web") return false;
  return !lienConnu(propre) && EXTENSIONS_OFFICE.test(propre);
}

/** Étiquette de ce qui va s'afficher, pour l'éditeur. */
export function natureDiapos(url: string, format: FormatDiapos = "auto"): string {
  const propre = (url ?? "").trim();
  if (!propre) return "Aucun support";
  if (format === "pdf" || (format === "auto" && EXTENSION_PDF.test(propre))) return "PDF";
  if (passeParUnTiers(propre, format)) return "PowerPoint (via la visionneuse Microsoft)";
  if (/docs\.google\.com\/presentation/.test(propre)) return "Google Slides";
  if (/canva\.com/.test(propre)) return "Canva";
  if (/drive\.google\.com/.test(propre)) return "Google Drive";
  return "Page intégrée";
}

/** Extensions acceptées par le bouton d'import. */
export const ACCEPT_DIAPOS = ".pdf,.ppt,.pptx,.pps,.ppsx,.odp";

/**
 * Format à retenir pour un fichier qu'on vient de choisir sur son poste.
 *
 * À appeler AU MOMENT DE L'IMPORT, tant qu'on tient le vrai nom du fichier.
 * Ensuite il ne reste que l'adresse, et deviner à partir d'elle est fragile :
 * les supports importés avant que l'adresse ne porte l'extension n'en ont
 * aucune, et un lien collé à la main peut n'en avoir pas davantage.
 *
 * Rend « auto » quand l'extension n'apprend rien : mieux vaut laisser la
 * détection habituelle faire son travail que de figer une erreur.
 */
export function formatDeFichier(nom: string): FormatDiapos {
  if (EXTENSION_PDF.test(nom ?? "")) return "pdf";
  if (EXTENSIONS_OFFICE.test(nom ?? "")) return "office";
  return "auto";
}
