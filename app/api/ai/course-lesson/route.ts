import { generateCourseJson } from "@/lib/ai-parsers/generate-json";
import { orgDeLaSession } from "@/lib/ai-parsers/org-session";

// Runtime Node : voir la note dans course-outline (clé chiffrée en base,
// indispensable sur mobile). Un appel de leçon dure ~15 s.
export const runtime = "nodejs";
export const maxDuration = 60;

// Étape 2/2 : rédaction d'UNE leçon (~15 s mesuré, largement sous la limite).
// Le client appelle cette route une fois par leçon du squelette.

export interface LessonContent {
  text_content: string;
  image_prompt?: string;
  image_caption?: string;
  video_search?: string;
  exercise?: string;
  quiz?: { question: string; options: string[]; correct_index: number; explanation: string }[];
}

export async function POST(req: Request) {
  try {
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
      hasImage
        ? null
        : `"image_prompt": "English prompt for an educational illustration visualizing THIS lesson's key concept (clean infographic, modern flat design, professional)"`,
      hasImage ? null : `"image_caption": "Légende française de l'illustration (1 phrase)"`,
      hasVideo ? null : `"video_search": "requête de recherche YouTube précise pour une vidéo pédagogique sur ce sujet"`,
      `"exercise": "Exercice pratique concret et détaillé, avec les étapes attendues"`,
      `"quiz": [{ "question": "Question à choix multiples", "options": ["A", "B", "C", "D"], "correct_index": 0, "explanation": "Explication détaillée de la bonne réponse" }]`,
    ].filter(Boolean);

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
${hasImage ? "- Le formateur fournit déjà une image : ne renseigne PAS image_prompt.\n" : ""}${hasVideo ? "- Le formateur fournit déjà une vidéo : ne renseigne PAS video_search.\n" : ""}- Les prompts d'image sont EN ANGLAIS ; tout le reste en FRANÇAIS.

--- CONTENU SOURCE DU COURS ---

${source.slice(0, 9_000)}`;

    const model = typeof body.model === "string" && body.model ? body.model : undefined;
    const lesson = await generateCourseJson<LessonContent>({
      clientKey: body.api_key,
      orgId: await orgDeLaSession(),
      model,
      prompt,
      // Une leçon de 600 mots, deux quiz et un exercice tiennent dans
      // ~1 500 jetons. Le plafond etait a 8 192 : un modele qui divague
      // pouvait donc ecrire quatre fois trop longtemps et depasser la limite
      // de 60 s de la fonction. 2 600 laisse la marge sans laisser filer.
      maxTokens: 2600,
    });

    return Response.json({ lesson });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Erreur de génération";
    return Response.json({ error: message }, { status: 500 });
  }
}
