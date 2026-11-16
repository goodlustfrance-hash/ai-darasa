// ============================================================
// OpenRouter : une clé, et le bon modèle pour chaque tâche.
//
// OpenRouter n'est pas un modèle mais un guichet : derrière une seule clé,
// plusieurs centaines de modèles de texte, des dizaines de générateurs
// d'images et de vidéos. La plateforme n'en utilisait qu'un — celui saisi
// dans Clés API, ou « openai/gpt-4o-mini » par défaut — pour TOUT : le plan,
// les leçons, les diaporamas. Et aucune image, alors que la clé y donne droit.
//
// Ce module choisit, tâche par tâche, parmi ce qu'OpenRouter propose
// RÉELLEMENT au moment de l'appel.
//
// POURQUOI LIRE LE CATALOGUE PLUTÔT QU'ÉCRIRE UNE LISTE. Les modèles
// changent tous les mois : au 16 novembre 2026, le catalogue public compte
// 469 modèles de texte dont aucun n'existait un an plus tôt sous ce nom.
// Une liste écrite ici serait fausse avant la fin de l'année, et un modèle
// retiré coûte un appel raté à chaque génération. Les règles ci-dessous ne
// nomment donc que des ÉDITEURS et des FOURCHETTES DE PRIX — ce qui bouge
// peu — et prennent, dans chaque famille, le plus récent.
//
// Tout ici est pur : les catalogues arrivent en argument. Le chargement et
// le cache vivent à part (openrouter-catalogue.ts), ce qui permet d'éprouver
// le choix sans réseau ni clé.
// ============================================================

/** Ce qu'on demande à un modèle de texte. */
export type Tache =
  /** Le plan du cours : court, structuré, doit être rapide. */
  | "plan"
  /** Une leçon entière : c'est là que la qualité d'écriture compte. */
  | "lecon"
  /** Le diaporama commenté d'une leçon déjà écrite. */
  | "diaporama"
  /** Relever fidèlement les QCM d'un support. */
  | "qcm"
  /** Refaire un bloc à la demande du formateur. */
  | "retouche";

export interface ModeleTexte {
  id: string;
  created?: number;
  context_length?: number;
  pricing?: { prompt?: string; completion?: string };
  architecture?: { input_modalities?: string[]; output_modalities?: string[] };
  supported_parameters?: string[];
}

export interface ModeleImage {
  id: string;
  created?: number;
  architecture?: { input_modalities?: string[]; output_modalities?: string[] };
  supported_parameters?: Record<string, { type?: string; values?: string[]; min?: number; max?: number }>;
}

export interface ModeleVideo {
  id: string;
  created?: number;
  supported_durations?: number[];
  supported_resolutions?: string[];
  supported_aspect_ratios?: string[];
  generate_audio?: boolean | null;
  pricing_skus?: Record<string, string>;
}

/** Combien de candidats rendre : le premier, et deux secours. */
const NB_CANDIDATS = 3;

/** Prix de la réponse, en dollars par million de jetons. */
function prixSortie(m: ModeleTexte): number {
  const p = Number(m.pricing?.completion ?? NaN);
  return Number.isFinite(p) ? p * 1_000_000 : NaN;
}

function editeur(id: string): string {
  return id.split("/")[0] ?? "";
}

/**
 * Modèles qui ne sont pas des rédacteurs généralistes.
 *
 * Un modèle de modération, de code ou de recherche répond bien à un appel
 * de texte — et rend n'importe quoi quand on lui demande une leçon.
 */
const HORS_SUJET =
  /guard|embed|rerank|moderation|code|coder|codex|devstral|build|agent|robotics|vision|audio|realtime|search|research|tts|whisper|omni|lyria|image|computer-use|safety/i;

function estRedacteur(m: ModeleTexte): boolean {
  const sorties = m.architecture?.output_modalities ?? ["text"];
  if (sorties.length !== 1 || sorties[0] !== "text") return false;
  if (HORS_SUJET.test(m.id)) return false;
  if ((m.context_length ?? 0) < 30_000) return false;
  return true;
}

/** Le plus récent d'abord ; à date égale, l'identifiant le plus court (la variante de base). */
function parRecence(a: ModeleTexte, b: ModeleTexte): number {
  return (b.created ?? 0) - (a.created ?? 0) || a.id.length - b.id.length;
}

/** Préfère un modèle qui sait tenir le format JSON, sans l'exiger. */
function tientLeJson(m: ModeleTexte): boolean {
  const p = m.supported_parameters ?? [];
  return p.includes("response_format") || p.includes("structured_outputs");
}

/**
 * Les deux gammes.
 *
 * « soignée » pour la leçon : le prix d'un modèle de milieu de gamme, celui
 * qui écrit bien sans être le plus cher du catalogue. Les modèles au-delà
 * (15 $ et plus le million) n'apportent rien de visible à une leçon de
 * 800 mots et multiplient la facture par quatre.
 *
 * « vive » pour tout le reste — plan, diaporama, relevé de QCM : des tâches
 * courtes et cadrées, où la vitesse compte et où un petit modèle récent
 * suffit. Le plancher écarte les tout petits modèles, qui tiennent mal un
 * format imposé.
 */
const GAMMES = {
  soignee: { min: 4, max: 15, editeurs: ["anthropic", "openai", "google", "mistralai", "x-ai"] },
  vive: { min: 0.3, max: 1.6, editeurs: ["anthropic", "openai", "google", "mistralai", "deepseek"] },
} as const;

type Gamme = keyof typeof GAMMES;

const GAMME_PAR_TACHE: Record<Tache, Gamme> = {
  plan: "vive",
  lecon: "soignee",
  diaporama: "vive",
  qcm: "vive",
  retouche: "soignee",
};

function dansLaGamme(modeles: ModeleTexte[], gamme: Gamme): string[] {
  const g = GAMMES[gamme];
  const retenus: string[] = [];
  for (const ed of g.editeurs) {
    const famille = modeles
      .filter((m) => editeur(m.id) === ed && !m.id.includes(":") && estRedacteur(m))
      .filter((m) => {
        const p = prixSortie(m);
        return p >= g.min && p <= g.max;
      })
      // Les versions d'essai passent après les versions stables.
      .sort(
        (a, b) =>
          Number(/preview|exp|beta/i.test(a.id)) - Number(/preview|exp|beta/i.test(b.id)) ||
          Number(tientLeJson(b)) - Number(tientLeJson(a)) ||
          parRecence(a, b)
      );
    if (famille[0]) retenus.push(famille[0].id);
  }
  return retenus;
}

/**
 * Modèles gratuits, pour une clé sans crédits.
 *
 * Ils sont lents, limités à quelques dizaines d'appels par jour et de
 * qualité inégale : c'est un dépannage, et le choix le dit en préférant les
 * éditeurs connus puis les plus grandes fenêtres de contexte.
 */
function gratuits(modeles: ModeleTexte[]): string[] {
  const connus = ["google", "nvidia", "meta-llama", "mistralai", "deepseek", "qwen"];
  return modeles
    .filter((m) => m.id.endsWith(":free") && estRedacteur({ ...m, id: m.id.replace(/:free$/, "") }))
    .sort((a, b) => {
      const ra = connus.indexOf(editeur(a.id));
      const rb = connus.indexOf(editeur(b.id));
      return (
        (ra < 0 ? 99 : ra) - (rb < 0 ? 99 : rb) ||
        (b.context_length ?? 0) - (a.context_length ?? 0) ||
        parRecence(a, b)
      );
    })
    .map((m) => m.id);
}

/**
 * Les modèles de texte à essayer pour une tâche, du premier au dernier.
 *
 * Toujours au moins un : si le catalogue est vide ou illisible, on rend le
 * routeur d'OpenRouter lui-même, qui choisit à sa place. Une génération ne
 * doit pas tomber parce que la liste des modèles n'a pas pu être lue.
 */
export function choisirTexte(
  tache: Tache,
  modeles: ModeleTexte[],
  options: { gratuit?: boolean } = {}
): string[] {
  if (options.gratuit) {
    const g = gratuits(modeles).slice(0, NB_CANDIDATS);
    return g.length ? g : ["openrouter/free"];
  }

  const voulue = GAMME_PAR_TACHE[tache];
  const autre: Gamme = voulue === "soignee" ? "vive" : "soignee";
  const choix = [...dansLaGamme(modeles, voulue), ...dansLaGamme(modeles, autre)];
  const uniques = Array.from(new Set(choix)).slice(0, NB_CANDIDATS);
  return uniques.length ? uniques : ["openrouter/auto"];
}

// ── Images ─────────────────────────────────────────────────────────────

/**
 * Familles de générateurs d'images, par ordre de préférence pour une
 * ILLUSTRATION PÉDAGOGIQUE : un schéma lisible, des aplats propres, parfois
 * un mot dans l'image. Les modèles « flash », « mini », « klein » ou
 * « turbo » passent devant leurs grands frères : un cours en demande une
 * dizaine, et la différence ne se voit pas à la taille d'une leçon.
 */
const FAMILLES_IMAGE: RegExp[] = [
  /^google\/gemini-[\d.]+-flash-image$/,
  /^google\/gemini-[\d.]+-flash-lite-image$/,
  /^openai\/gpt-image-[\d.]+-mini$/,
  /^black-forest-labs\/flux[-.\w]*klein/,
  /^bytedance-seed\/seedream-[\d-]+-(flash|lite)$/,
  /^qwen\/qwen-image-[\d.]+-turbo$/,
  /^recraft\/recraft-v[\d.]+-flash/,
  /^openai\/gpt-image-[\d.]+$/,
  /^black-forest-labs\/flux/,
  /^bytedance-seed\/seedream/,
];

function accepteUneImage(m: ModeleImage): boolean {
  if ((m.architecture?.input_modalities ?? []).includes("image")) return true;
  const ref = m.supported_parameters?.input_references;
  return Boolean(ref && (ref.max ?? 0) >= 1);
}

/** Les générateurs d'images à essayer. `retouche` : seulement ceux qui acceptent une image en entrée. */
export function choisirImage(modeles: ModeleImage[], options: { retouche?: boolean } = {}): string[] {
  const utilisables = modeles.filter(
    (m) =>
      !/preview|vector|panorama|upscale|styles|utility/i.test(m.id) &&
      (!options.retouche || accepteUneImage(m))
  );
  const retenus: string[] = [];
  for (const motif of FAMILLES_IMAGE) {
    const famille = utilisables
      .filter((m) => motif.test(m.id))
      .sort((a, b) => (b.created ?? 0) - (a.created ?? 0) || a.id.length - b.id.length);
    if (famille[0] && !retenus.includes(famille[0].id)) retenus.push(famille[0].id);
    if (retenus.length >= NB_CANDIDATS) break;
  }
  return retenus;
}

/** Rapport largeur/hauteur à demander, parmi ceux que le modèle accepte. */
export function rapportImage(
  modele: ModeleImage | undefined,
  format: "carre" | "paysage" | "portrait"
): string | undefined {
  const voulu = { carre: ["1:1"], paysage: ["16:9", "3:2", "4:3"], portrait: ["9:16", "2:3", "3:4"] }[format];
  const acceptes = modele?.supported_parameters?.aspect_ratio?.values;
  // Sans liste connue, on demande le rapport usuel : un refus se verra à
  // l'appel, alors que ne rien demander rendrait un carré à tout le monde.
  if (!acceptes?.length) return voulu[0];
  return voulu.find((r) => acceptes.includes(r));
}

// ── Vidéos ─────────────────────────────────────────────────────────────

export interface ChoixVideo {
  id: string;
  /** Durée retenue, en secondes. */
  duree: number;
  resolution?: string;
  /** Prix estimé du clip, en dollars. */
  coutEstime: number;
  /** Le modèle produit-il une bande son ? */
  son: boolean;
}

/**
 * Prix d'une seconde de vidéo, en dollars, quand le tarif permet de le dire.
 *
 * Chaque fournisseur publie le sien à sa façon : dollars par seconde,
 * centimes par seconde, « jetons vidéo ». Seuls les deux premiers se
 * convertissent sans hypothèse ; les autres rendent `null`, et leur modèle
 * n'est pas proposé — on n'annonce pas un prix qu'on ne sait pas calculer.
 */
export function prixParSeconde(skus: Record<string, string> | undefined, resolution: string): number | null {
  if (!skus) return null;
  const res = resolution.toLowerCase();
  const candidats: number[] = [];

  for (const [cle, brut] of Object.entries(skus)) {
    const valeur = Number(brut);
    if (!Number.isFinite(valeur) || valeur <= 0) continue;
    const k = cle.toLowerCase();
    // Un tarif propre à une AUTRE résolution ne nous concerne pas.
    const autreResolution = /(\d{3,4}p|\dk)\b/.exec(k);
    if (autreResolution && autreResolution[1] !== res) continue;
    if (/image_input|reference|megapixel|upscale|minimum/.test(k)) continue;

    if (/^(text_to_video_)?duration_seconds/.test(k)) candidats.push(valeur);
    else if (/^cents_per(_video_output)?_second/.test(k)) candidats.push(valeur / 100);
  }
  // Le plus cher des tarifs applicables : mieux vaut annoncer trop que pas assez.
  return candidats.length ? Math.max(...candidats) : null;
}

/** Éditeurs dont les clips conviennent à une démonstration, pas à un avatar ni à une retouche. */
const VIDEO_ADMIS = /^(google\/(veo|gemini-omni)|alibaba\/wan|kwaivgi\/kling-v|minimax\/hailuo|runway\/gen|x-ai\/grok-imagine-video)/;

/** Les générateurs de vidéo utilisables, du moins cher au plus cher, avec leur prix annoncé. */
export function choisirVideo(modeles: ModeleVideo[], options: { dureeVoulue?: number } = {}): ChoixVideo[] {
  const voulue = options.dureeVoulue ?? 8;
  const choix: ChoixVideo[] = [];

  for (const m of modeles) {
    if (!VIDEO_ADMIS.test(m.id) || /edit|upscale|avatar/i.test(m.id)) continue;
    const durees = (m.supported_durations ?? []).slice().sort((a, b) => a - b);
    if (!durees.length) continue;
    // La durée demandée si elle existe, sinon la plus proche en dessous, sinon la plus courte.
    const duree = durees.includes(voulue)
      ? voulue
      : (durees.filter((d) => d <= voulue).pop() ?? durees[0]);

    const resolution = (m.supported_resolutions ?? []).includes("720p")
      ? "720p"
      : (m.supported_resolutions ?? [])[0];
    const parSeconde = prixParSeconde(m.pricing_skus, resolution ?? "720p");
    if (parSeconde == null) continue;

    choix.push({
      id: m.id,
      duree,
      resolution,
      coutEstime: Math.round(parSeconde * duree * 100) / 100,
      son: m.generate_audio === true,
    });
  }
  return choix.sort((a, b) => a.coutEstime - b.coutEstime).slice(0, 5);
}

// ── Modèle saisi dans Clés API ─────────────────────────────────────────

/**
 * Le formateur a-t-il laissé le choix à la plateforme ?
 *
 * Champ vide, « auto », ou l'un des routeurs d'OpenRouter : l'aiguillage
 * s'applique. « openrouter/free » dit en plus de rester sur les modèles
 * gratuits. Tout autre identifiant est un choix explicite, et il est
 * respecté tel quel.
 */
export function lireConsigneModele(modele: string | null | undefined): {
  aiguiller: boolean;
  gratuit: boolean;
} {
  const m = (modele ?? "").trim().toLowerCase();
  if (m === "" || m === "auto" || m === "openrouter/auto") return { aiguiller: true, gratuit: false };
  if (m === "openrouter/free" || m === "free" || m === "gratuit") return { aiguiller: true, gratuit: true };
  return { aiguiller: false, gratuit: m.endsWith(":free") };
}
