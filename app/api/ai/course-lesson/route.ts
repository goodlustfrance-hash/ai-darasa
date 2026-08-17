import { generateCourseJson } from "@/lib/ai-parsers/generate-json";
import { exigerAccesGeneration, TropDAppels } from "@/lib/ai-parsers/garde-generation";
import { AuthError } from "@/lib/auth";
import { enTexte } from "@/lib/normaliser-blocs";

// Runtime Node : voir la note dans course-outline (clé chiffrée en base,
// indispensable sur mobile). Un appel de leçon dure ~15 s.
export const runtime = "nodejs";
export const maxDuration = 60;

// Étape 2/2 : rédaction d'UNE leçon (~15 s mesuré, largement sous la limite).
// Le client appelle cette route une fois par leçon du squelette.

export interface LessonContent {
  text_content: string;
  /** L'IA juge qu'une illustration apporte quelque chose à CETTE leçon */
  besoin_image?: boolean;
  image_prompt?: string;
  image_caption?: string;
  /** L'IA juge qu'une démonstration filmée apporte quelque chose */
  besoin_video?: boolean;
  video_search?: string;
  /** Illustration réellement produite (data:URL), remplie après coup */
  image_url?: string;
  exercise?: string;
  quiz?: { question: string; options: string[]; correct_index: number; explanation: string }[];
}

export async function POST(req: Request) {
  try {
    // Une leçon par appel, une vingtaine par cours : c'est la route la plus
    // appelée de la génération, donc la plus coûteuse à laisser ouverte.
    const { orgId } = await exigerAccesGeneration(req);

    const body = (await req.json()) as Record<string, unknown>;

    const courseTitle = String(body.course_title ?? "").trim();
    const moduleTitle = String(body.module_title ?? "").trim();
    const lessonTitle = String(body.lesson_title ?? "").trim();
    const source = String(body.source ?? "").trim();

    if (!lessonTitle || !source) {
      return Response.json({ error: "Paramètres de leçon manquants" }, { status: 400 });
    }


    // Le formateur a fourni ses propres médias pour cette leçon : l'IA ne doit
    // pas en inventer en doublon.
    const hasImage = body.has_image === true;
    const hasVideo = body.has_video === true;

    const fields = [
      `"text_content": "Cours COMPLET de la leçon : 400 à 600 mots, avec introduction, développement structuré, exemples concrets et chiffrés, cas pratiques réels, conclusion. Paragraphes séparés par \\n\\n."`,
      hasImage ? null : `"besoin_image": true ou false — cette leçon gagne-t-elle à être illustrée ?`,
      hasImage
        ? null
        : `"image_prompt": "English prompt for an educational illustration visualizing THIS lesson's key concept (clean infographic, modern flat design, professional) — UNIQUEMENT si besoin_image vaut true, sinon chaîne vide"`,
      hasImage ? null : `"image_caption": "Légende française de l'illustration (1 phrase) — vide si besoin_image vaut false"`,
      hasVideo ? null : `"besoin_video": true ou false — cette leçon gagne-t-elle à être montrée en vidéo ?`,
      hasVideo
        ? null
        : `"video_search": "requête de recherche YouTube précise — UNIQUEMENT si besoin_video vaut true, sinon chaîne vide"`,
      `"exercise": "Exercice pratique concret et détaillé, avec les étapes attendues"`,
      `"quiz": [{ "question": "Question à choix multiples", "options": ["A", "B", "C", "D"], "correct_index": 0, "explanation": "Explication détaillée de la bonne réponse" }]`,
    ].filter(Boolean);

    // Une image et une vidéo étaient ajoutées à CHAQUE leçon, sans se
    // demander si elles servaient : un cours de quinze leçons se retrouvait
    // avec quinze infographies décoratives et quinze recherches YouTube, dont
    // la plupart n'apprenaient rien. C'est au rédacteur de juger, leçon par
    // leçon — et il ne peut juger que si on lui dit sur quoi.
    const critereMedias =
      hasImage && hasVideo
        ? ""
        : `
CHOIX DES MÉDIAS — sois exigeant, un média inutile dessert la leçon :
${
  hasImage
    ? ""
    : `- besoin_image = true seulement si le propos est SPATIAL, VISUEL ou PROCÉDURAL : un schéma d'organisation, un plan de zones, une pièce d'équipement, une posture, un enchaînement d'étapes, une comparaison chiffrée qui gagne à être vue.
- besoin_image = false pour une leçon de définitions, de cadre réglementaire, d'énumération d'organismes ou de vocabulaire : une illustration n'y serait que décorative.
`
}${
  hasVideo
    ? ""
    : `- besoin_video = true seulement si un GESTE, une MANŒUVRE ou une SITUATION RÉELLE doit être vue en mouvement pour être comprise.
- besoin_video = false partout ailleurs. Une vidéo qui répète le texte fait perdre du temps à l'apprenant.
`
}- Sur un cours entier, il est NORMAL que la moitié des leçons environ n'aient ni image ni vidéo.`;

    const prompt = `Tu es un ingénieur pédagogique expert. Rédige UNE SEULE leçon complète EN FRANÇAIS.

Contexte — Cours : "${courseTitle}"
Module : "${moduleTitle}"
Leçon à rédiger : "${lessonTitle}"

Réponds UNIQUEMENT avec un objet JSON valide (sans backticks, sans markdown) :
{
  ${fields.join(",\n  ")}
}

Règles :
- text_content : 400 à 600 mots. Jamais un résumé : explications complètes, exemples concrets, chiffres, cas d'usage professionnels.
- 2 questions de quiz avec 4 options chacune et une explication détaillée.
- Reste STRICTEMENT dans le périmètre de cette leçon, sans empiéter sur les autres.
${critereMedias}
${hasImage ? "- Le formateur fournit déjà une image : ne renseigne PAS image_prompt.\n" : ""}${hasVideo ? "- Le formateur fournit déjà une vidéo : ne renseigne PAS video_search.\n" : ""}- Les prompts d'image sont EN ANGLAIS ; tout le reste en FRANÇAIS.

--- CONTENU SOURCE DU COURS ---

${source.slice(0, 9_000)}`;

    const model = typeof body.model === "string" && body.model ? body.model : undefined;
    const lesson = await generateCourseJson<LessonContent>({
      orgId,
      model,
      prompt,
      // Mesuré sur mistral-large-latest, leçon « Définition et Enjeux de la
      // Co-activité » : le modèle écrit 2 469 jetons quand on lui laisse la
      // place. Le plafond de 2 600 était donc frôlé à chaque leçon un peu
      // dense, et la coupure survenait en pleine chaîne JSON.
      //
      // Le rattrapage par budget doublé existe, mais il coûte un appel
      // ENTIER — 42 s perdues avant de recommencer, d'où l'impression que la
      // génération s'enlise sur la première leçon. Mieux vaut donner la place
      // du premier coup : le modèle s'arrête de lui-même bien avant.
      maxTokens: 5000,
    });

    // Remise à plat avant que le navigateur n'en compose des blocs.
    //
    // Le contrat demande du texte ; sur une leçon contenant un cas pratique,
    // Mistral rend à la place un objet { title, description, steps… }. Le
    // bloc enregistré n'était alors pas une chaîne, et l'éditeur tombait sur
    // « a.split is not a function » — cours généré, mais inaccessible.
    // La lecture rattrape les cours déjà en base ; ici on évite d'en créer.
    if (lesson) {
      for (const champ of ["text_content", "exercise", "image_caption"] as const) {
        const v = lesson[champ];
        if (v != null && typeof v !== "string") lesson[champ] = enTexte(v);
      }
      if (Array.isArray(lesson.quiz)) {
        lesson.quiz = lesson.quiz.map((q) => ({
          ...q,
          question: enTexte(q?.question),
          explanation: enTexte(q?.explanation),
        }));
      }
    }

    return Response.json({ lesson });
  } catch (e) {
    if (e instanceof AuthError) return Response.json({ error: e.message }, { status: 401 });
    if (e instanceof TropDAppels) return Response.json({ error: e.message }, { status: 429 });
    const message = e instanceof Error ? e.message : "Erreur de génération";
    return Response.json({ error: message }, { status: 500 });
  }
}
