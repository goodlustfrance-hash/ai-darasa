// ============================================================
// AI Darasa — Modèle de données (aligné sur lib/db/schema.ts)
// ============================================================

import type { LangueFormation } from "./langue-formation";
import type { VoiceLang } from "./voices";

export type UserRole = "SUPER_ADMIN" | "PRO_ADMIN" | "STUDENT";

export interface Organization {
  id: string;
  name: string;
  logo_url: string | null;
  primary_color: string;   // hex, ex: "#8b5cf6"
  secondary_color: string; // hex
  domain: string | null;   // domaine autorisé pour l'embed
  created_at: string;
}

export interface User {
  id: string;
  org_id: string | null;
  role: UserRole;
  email: string;
  name: string;
  avatar_url?: string | null;
}

// ---- Blocs de contenu (éditeur drag & drop + player) ----

export type BlockType =
  | "text"
  | "heading"
  | "image"
  | "video"
  | "pdf"
  | "quiz"
  | "code"
  | "embed"
  | "slides"
  | "quote"
  | "accordion"
  | "kpi"
  | "diaporama";

/** Mise en forme appliquée à un bloc par le créateur du cours. */
export interface BlockStyle {
  color?: string;        // couleur du texte (hex)
  bgColor?: string;      // fond du bloc (hex ou "transparent")
  fontSize?: number;     // taille en px
  fontFamily?: string;   // pile de polices CSS
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  uppercase?: boolean;
  align?: "left" | "center" | "right";
  maxWidth?: number;     // largeur max du bloc en px — null = 100%
  marginTop?: number;    // marge supérieure en px (peut être négative)
  marginRight?: number;
  marginBottom?: number;
  marginLeft?: number;
}

export interface BaseBlock {
  id: string;
  type: BlockType;
  style?: BlockStyle;
  /** Voix off activée sur ce bloc (lecture du contenu textuel) */
  voice?: boolean;
}

export interface TextBlock extends BaseBlock {
  type: "text";
  content: string;
  /** Version HTML enrichie (stylage mot par mot). Prime sur `content` si présente. */
  html?: string;
  /**
   * Ce texte est un EXERCICE : l'apprenant écrit sa réponse dessous et
   * l'envoie au formateur, qui la corrige.
   *
   * Un champ du bloc texte et non un nouveau type de bloc : un exercice reste
   * un texte, que les exports et la voix off savent déjà rendre. Absent sur
   * les formations d'avant — un texte placé sous un titre « Exercice
   * pratique » est alors reconnu comme tel, voir lib/exercices.ts.
   */
  exercice?: boolean;
}

export interface HeadingBlock extends BaseBlock {
  type: "heading";
  content: string;
  html?: string;
  level: 1 | 2 | 3;
}

export interface ImageBlock extends BaseBlock {
  type: "image";
  url: string;
  caption?: string;
  /**
   * Images placées sur la MÊME LIGNE que celle-ci.
   *
   * Un champ ajouté au bloc image plutôt qu'un nouveau type de bloc : une
   * galerie reste une image, avec des voisines. Les cours déjà enregistrés
   * n'ont pas ce champ et continuent de s'afficher exactement comme avant.
   */
  autres?: { url: string; caption?: string }[];
  /** Rayon des coins, en pixels. 0 = angles vifs. */
  arrondi?: number;
}

export interface VideoBlock extends BaseBlock {
  type: "video";
  /** Adresse de PARTAGE : elle est traduite en adresse d'intégration à l'affichage. */
  url: string;
  title?: string;
  /** Rayon des coins, en pixels. */
  arrondi?: number;
  /**
   * Forme du cadre. Absent : paysage 16:9 — sauf pour un fichier importé,
   * dont le lecteur lit les dimensions et prend la forme (lib/medias-bloc.ts).
   */
  format?: "paysage" | "carre" | "portrait" | "vertical";
}

export interface PdfBlock extends BaseBlock {
  type: "pdf";
  url: string;
  title?: string;
}

export interface CodeBlock extends BaseBlock {
  type: "code";
  language: string;
  content: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correct_index: number;
  explanation: string;
  /**
   * Question reprise du support du formateur, dont le support ne donnait
   * PAS la bonne réponse : l'IA l'a déduite. L'éditeur le signale tant que
   * le formateur ne l'a pas confirmée ; le lecteur n'en montre rien.
   */
  a_verifier?: boolean;
}

export interface QuizBlock extends BaseBlock {
  type: "quiz";
  title: string;
  questions: QuizQuestion[];
}

/** Bloc libre : iframe, HTML/CSS/JS personnalisé, widget externe. */
export interface EmbedBlock extends BaseBlock {
  type: "embed";
  html: string;
  height?: number; // hauteur du cadre en px (défaut 400)
  width?: number;  // largeur en px — null = 100%
  title?: string;
}

/**
 * Support de présentation : PowerPoint, PDF, Google Slides, Canva…
 *
 * Distinct du bloc « PDF » (un document qu'on lit) et du bloc « HTML »
 * (du code qu'on écrit) : ici on fournit une ADRESSE ou un FICHIER, et la
 * bonne visionneuse est choisie pour vous.
 */
export interface SlidesBlock extends BaseBlock {
  type: "slides";
  /** Fichier importé (/api/media/…) ou lien externe. */
  url: string;
  /** Visionneuse imposée ; « auto » devine d'après l'adresse. */
  format?: "auto" | "pdf" | "office" | "web";
  title?: string;
  /**
   * Forme du cadre. Absente : 16:9 pour une présentation reconnue, hauteur
   * en px sinon — voir `proportionDiapos`.
   */
  proportion?: "large" | "classique" | "page" | "libre";
  /** Hauteur du cadre en px (défaut 480) — ne sert qu'en hauteur libre. */
  height?: number;
  /** Largeur maximale en px ; absente = toute la largeur disponible. */
  width?: number;
}

/**
 * Citation mise en avant.
 *
 * Un paragraphe en italique dans un bloc texte ne dit pas d'où vient la
 * phrase. Ici, l'auteur et sa fonction font partie du bloc : c'est ce qui
 * distingue une citation d'une simple emphase.
 */
export interface QuoteBlock extends BaseBlock {
  type: "quote";
  content: string;
  author?: string;
  /** Fonction de l'auteur — « Expert en opérations aéroportuaires ». */
  role?: string;
  /** Portrait de l'auteur (adresse ou fichier importé). */
  avatar?: string;
}

/** Un volet d'accordéon. */
export interface AccordionItem {
  id: string;
  title: string;
  /** Texte enrichi : le formateur y met des listes, du gras, des liens. */
  content: string;
}

/**
 * Accordéon.
 *
 * Pour une matière faite de fiches — un métier, une procédure, une question
 * fréquente — dérouler à la demande vaut mieux qu'une page interminable :
 * l'étudiant voit la liste complète d'abord, puis choisit ce qu'il ouvre.
 */
export interface AccordionBlock extends BaseBlock {
  type: "accordion";
  items: AccordionItem[];
  /** Ouvrir un volet referme les autres. */
  exclusif?: boolean;
}

/** Un chiffre-clé. */
export interface KpiItem {
  id: string;
  /** Pictogramme facultatif, sous forme d'émoji. */
  icon?: string;
  /** Le nombre lui-même, laissé en texte : « 87 », « 1,2 », « +300 ». */
  value: string;
  /** Unité accolée au nombre : « % », « min », « acteurs ». */
  suffix?: string;
  label: string;
}

/**
 * Chiffres-clés.
 *
 * Les pictogrammes sont des émojis et non des icônes dessinées : le lecteur,
 * l'export HTML et l'export SCORM affichent alors exactement la même chose,
 * sans qu'aucun des trois n'ait à embarquer une bibliothèque d'icônes.
 */
export interface KpiBlock extends BaseBlock {
  type: "kpi";
  items: KpiItem[];
  /** Nombre de colonnes sur grand écran. */
  columns?: 2 | 3 | 4;
}

/** Une diapositive d'un diaporama commenté. */
export interface Diapositive {
  id: string;
  title: string;
  /**
   * Ce qui s'affiche à l'écran : quelques points courts.
   *
   * Ils ne sont PAS le commentaire. Une diapositive qui affiche mot pour mot
   * ce que la voix dit oblige à lire et à écouter la même phrase à deux
   * vitesses différentes — on ne retient ni l'une ni l'autre.
   */
  points: string[];
  /** Ce que la voix dit pendant que la diapositive est à l'écran. */
  narration: string;
  /** Illustration facultative (fichier importé ou adresse). */
  image?: string;
}

/**
 * Diaporama commenté.
 *
 * C'est la « vidéo » d'une leçon, sous une forme que le formateur peut
 * encore corriger : chaque diapositive garde son titre, ses points et son
 * commentaire en clair. Une vidéo rendue, elle, se refait en entier pour
 * une virgule.
 *
 * La voix n'est pas un fichier attaché : elle est synthétisée à la lecture
 * à partir de `narration`, avec la voix réglée sur le cours. Changer une
 * phrase suffit donc à changer ce qui est dit.
 *
 * À ne pas confondre avec `SlidesBlock`, qui AFFICHE un support existant
 * (PowerPoint, PDF, Canva) sans rien savoir de son contenu.
 */
export interface DiaporamaBlock extends BaseBlock {
  type: "diaporama";
  title?: string;
  slides: Diapositive[];
}

export type LessonBlock =
  | TextBlock
  | HeadingBlock
  | ImageBlock
  | VideoBlock
  | PdfBlock
  | CodeBlock
  | QuizBlock
  | EmbedBlock
  | SlidesBlock
  | QuoteBlock
  | AccordionBlock
  | KpiBlock
  | DiaporamaBlock;

// ---- Entités de cours ----

/** Document téléchargeable attaché à une leçon (support de cours). */
export interface LessonAttachment {
  id: string;
  name: string;
  url: string;      // URL publique ou data URL (mode démo)
  size?: number;    // octets, si connu
}

/** Niveau attendu de l'apprenant. */
export type NiveauFormation = "BEGINNER" | "INTERMEDIATE" | "EXPERT";

export const NIVEAUX: { code: NiveauFormation; label: string; description: string }[] = [
  { code: "BEGINNER", label: "Débutant", description: "Aucun prérequis" },
  { code: "INTERMEDIATE", label: "Intermédiaire", description: "Bases du domaine acquises" },
  { code: "EXPERT", label: "Expert", description: "Pratique confirmée exigée" },
];

export function libelleNiveau(code: string | null | undefined): string | null {
  return NIVEAUX.find((n) => n.code === code)?.label ?? null;
}

export interface Lesson {
  id: string;
  module_id: string;
  title: string;
  text_content: string;       // texte explicatif complet généré par l'IA
  audio_url: string | null;   // voix off TTS
  subtitles_vtt_fr: string | null;
  subtitles_vtt_en: string | null;
  blocks: LessonBlock[];      // blocks_json
  attachments?: LessonAttachment[]; // supports de cours téléchargeables
  order: number;
}

export interface CourseModule {
  id: string;
  course_id: string;
  title: string;
  order: number;
  lessons: Lesson[];
}

/** Habillage de la page de cours (défini par le créateur). */
export interface CourseTheme {
  /** "none" | couleur unie | dégradé CSS | image de fond */
  background_type?: "none" | "color" | "gradient" | "image";
  background_value?: string;
  /** Couleur de texte forcée (sinon thème clair/sombre du visiteur) */
  text_color?: string;
  /** Opacité du voile posé sur l'image de fond (0 à 1) pour la lisibilité */
  overlay_opacity?: number;
  /** Police par défaut du cours */
  font_family?: string;

  // --- Panneau « structure du cours » (sommaire de gauche) ---
  sidebar_bg?: string;
  sidebar_text_color?: string;
  sidebar_active_color?: string;
  sidebar_title_color?: string;
  sidebar_font_size?: number;
}

/** Réglages de la voix off, paramétrés par le créateur. */
export interface CourseVoiceSettings {
  enabled: boolean;      // voix off proposée sur ce cours
  /**
   * Les cours enregistrés avant l'ouverture aux autres langues portent
   * « fr » ou « en » : la valeur reste valide, aucune migration n'est due.
   */
  lang: VoiceLang;
  rate: number;          // vitesse 0.5 → 1.5
  pitch: number;         // hauteur 0.5 → 1.5
  autoplay: boolean;     // lecture automatique à l'ouverture de la leçon
  /** "neural" = voix Edge-TTS haute qualité ; "browser" = synthèse locale */
  engine?: "neural" | "browser";
  /** Identifiant de la voix neurale (ex. "fr-FR-DeniseNeural") */
  voice_id?: string;
}

export const COURSE_CATEGORIES = [
  "IA & Data", "Développement", "Design", "Management",
  "Marketing", "Langues", "Sécurité", "Logistique",
  "Ressources humaines", "Finance", "Santé", "Autre",
] as const;

export type CourseCategory = typeof COURSE_CATEGORIES[number];

/**
 * Dégradés proposés pour la vignette d'une formation.
 *
 * Des classes Tailwind et non des couleurs libres : la vignette est rendue
 * par une dizaine d'endroits (cartes, catalogue, fiche partagée, exports),
 * et une classe fonctionne partout sans style en ligne à propager.
 */
export const COVER_GRADIENTS = [
  { label: "Violet · Cyan",   value: "from-violet-500 to-cyan-400" },
  { label: "Bleu nuit",       value: "from-blue-700 to-indigo-500" },
  { label: "Océan",           value: "from-sky-500 to-teal-400" },
  { label: "Émeraude",        value: "from-emerald-500 to-lime-400" },
  { label: "Coucher de soleil", value: "from-orange-500 to-amber-300" },
  { label: "Corail",          value: "from-rose-500 to-orange-400" },
  { label: "Fuchsia",         value: "from-fuchsia-600 to-pink-400" },
  { label: "Prune",           value: "from-purple-700 to-fuchsia-500" },
  { label: "Ardoise",         value: "from-slate-700 to-slate-400" },
  { label: "Or",              value: "from-yellow-500 to-amber-300" },
  // Une vignette n'appelle pas toujours la couleur : un logo sur fond blanc
  // s'y noyait, et « transparent » laisse la carte transparaître.
  { label: "Blanc",           value: "from-white to-white" },
  { label: "Transparent",     value: "from-transparent to-transparent" },
] as const;

/**
 * Ces deux fonds n'ont pas de couleur propre : sans contour, leur pastille
 * de choix serait invisible sur la carte, et la vignette sans bord.
 */
export function fondSansCouleur(value?: string): "blanc" | "transparent" | null {
  if (value === "from-white to-white") return "blanc";
  if (value === "from-transparent to-transparent") return "transparent";
  return null;
}

export interface Course {
  id: string;
  org_id: string;
  /**
   * Segment d'adresse lisible de la formation, seconde moitie du lien
   * public `/<organisation>/<formation>`. Absent sur les formations
   * anterieures aux adresses lisibles : elles gardent `/share/<id>`.
   */
  slug?: string | null;
  /** Slug de l'organisation proprietaire, pour composer le lien public. */
  org_slug?: string | null;
  domaine_actif?: boolean;
  title: string;
  description: string;
  objectives: string[];
  category?: CourseCategory | string;
  cover_gradient?: string;
  /** Couleur de la pastille de catégorie sur les cartes (hexadécimal) */
  badge_color?: string;
  cover_image?: string;
  theme?: CourseTheme;
  voice?: CourseVoiceSettings;
  /**
   * Langue dans laquelle la formation est rédigée. Les illustrations
   * produites par l'IA écrivent leurs titres et leurs étiquettes dans cette
   * langue. Absente sur les formations d'avant : voir `langueDuCours`.
   */
  lang?: LangueFormation;
  price?: number;
  currency?: string;
  /** Niveau attendu de l'apprenant. Absent = non précisé. */
  level?: NiveauFormation | null;
  is_published: boolean;
  created_at: string;
  modules: CourseModule[];
}

export interface Enrollment {
  id: string;
  user_id: string;
  course_id: string;
  progress_percentage: number;
  completed_lesson_ids: string[];
  completed: boolean;
}

export interface Certificate {
  id: string;
  user_id: string;
  course_id: string;
  issued_at: string;
  pdf_url: string | null;
}

// ---- Médias fournis par le formateur avant génération ----

export interface UserMedia {
  id: string;               // "img-1", "vid-2"…
  kind: "image" | "video";
  label: string;            // nom / description pour que l'IA sache où le placer
  url: string;              // data URL (upload) ou lien (YouTube, Vimeo, mp4…)
}

// ---- Réponse du moteur IA (structure attendue de Gemini) ----

export interface AIGeneratedCourse {
  title: string;
  description: string;
  objectives: string[];
  /** Prompt anglais pour générer l'image de couverture du cours */
  cover_image_prompt?: string;
  /** Couverture réellement produite (data:URL) */
  cover_image_url?: string;
  modules: {
    title: string;
    lessons: {
      title: string;
      text_content: string;
      /**
       * L'IA a jugé qu'une illustration sert CETTE leçon.
       *
       * Absent sur les cours générés avant cette règle : on retombe alors
       * sur la présence d'un prompt, comme avant.
       */
      besoin_image?: boolean;
      /** Prompt anglais pour générer l'illustration de la leçon */
      image_prompt?: string;
      /** Illustration réellement produite (data:URL) */
      image_url?: string;
      /** Légende française de l'illustration */
      image_caption?: string;
      /** L'IA a jugé qu'une démonstration filmée sert cette leçon */
      besoin_video?: boolean;
      /** Requête de recherche YouTube pour une vidéo pertinente */
      video_search?: string;
      /**
       * Vidéo réellement retrouvée pour `video_search` (adresse de partage).
       *
       * Absente quand la recherche n'a pas pu être résolue : le bloc est
       * alors laissé à compléter par le formateur plutôt que rempli d'un
       * cadre qui n'affiche rien.
       */
      video_url?: string;
      video_titre?: string;
      /** Ids des médias fournis par le formateur à placer dans cette leçon */
      media_ids?: string[];
      /**
       * Blocs de mise en valeur, produits seulement quand la matière s'y
       * prête. Le rédacteur en juge leçon par leçon : imposer un accordéon
       * à une leçon de définitions ne ferait qu'ajouter des volets à ouvrir
       * pour rien.
       */
      citation?: { texte: string; auteur?: string; role?: string };
      accordeon?: { titre: string; contenu: string }[];
      chiffres?: { icone?: string; valeur: string; unite?: string; libelle: string }[];
      /**
       * Diaporama commenté résumant la leçon. Produit par un appel à part,
       * après la rédaction : s'il échoue, la leçon reste entière.
       */
      diaporama?: {
        titre: string;
        points: string[];
        narration: string;
        /** Consigne d'illustration EN ANGLAIS, pour deux diapositives au plus */
        image_prompt?: string;
        /** Illustration réellement produite */
        image_url?: string;
      }[];
      exercise?: string;
      quiz?: {
        question: string;
        options: string[];
        correct_index: number;
        explanation: string;
        /** Bonne réponse déduite par l'IA, à confirmer par le formateur. */
        a_verifier?: boolean;
      }[];
      /**
       * Questions du support que personne n'a rattachées à une leçon. Elles
       * sont posées sur la dernière, sous leur propre titre : une question
       * écrite par le formateur ne doit pas disparaître parce que le
       * rédacteur n'a pas su où la ranger.
       */
      quiz_support?: {
        question: string;
        options: string[];
        correct_index: number;
        explanation: string;
        a_verifier?: boolean;
      }[];
    }[];
  }[];
}
