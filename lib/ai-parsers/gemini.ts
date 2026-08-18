import { GoogleGenerativeAI } from "@google/generative-ai";
import type { AIGeneratedCourse } from "@/lib/types";

// ============================================================
// Moteur de génération de cours — Google Gemini 1.5 Pro
// ============================================================

const COURSE_SCHEMA_PROMPT = `Tu es un ingénieur pédagogique expert. À partir du contenu source fourni,
structure un cours e-learning COMPLET, RICHE et professionnel EN FRANÇAIS.

Réponds UNIQUEMENT avec un objet JSON valide (sans backticks, sans markdown) respectant exactement ce schéma :
{
  "title": "Titre accrocheur du cours",
  "description": "Description engageante en 2-3 phrases",
  "objectives": ["Objectif pédagogique 1", "Objectif 2", "Objectif 3", "Objectif 4"],
  "cover_image_prompt": "English prompt describing a beautiful cover illustration for this course (style: modern, professional, vibrant)",
  "modules": [
    {
      "title": "Titre du module",
      "lessons": [
        {
          "title": "Titre de la leçon",
          "text_content": "Cours COMPLET et APPROFONDI de la leçon : 500 à 800 mots minimum, avec introduction, développement en plusieurs parties, exemples concrets chiffrés, cas pratiques du monde réel et conclusion. Paragraphes séparés par \\n\\n.",
          "besoin_image": true ou false — cette leçon gagne-t-elle à être illustrée ?,
          "image_prompt": "English prompt for an educational illustration or infographic visualizing THIS lesson's key concept (style: clean infographic, modern flat design, professional) — UNIQUEMENT si besoin_image vaut true",
          "image_caption": "Légende française de l'illustration (1 phrase) — vide si besoin_image vaut false",
          "besoin_video": true ou false — cette leçon gagne-t-elle à être montrée en vidéo ?,
          "video_search": "requête de recherche YouTube précise — UNIQUEMENT si besoin_video vaut true",
          "exercise": "Exercice pratique concret et détaillé à réaliser, avec les étapes attendues",
          "quiz": [
            {
              "question": "Question à choix multiples",
              "options": ["Option A", "Option B", "Option C", "Option D"],
              "correct_index": 0,
              "explanation": "Explication détaillée de la bonne réponse"
            }
          ]
        }
      ]
    }
  ]
}

Règles STRICTES :
- 3 à 6 modules, 2 à 4 leçons par module (minimum 8 leçons au total pour un cours substantiel).
- text_content : 600 à 900 mots PAR LEÇON. Jamais un simple résumé : explications complètes, exemples concrets, chiffres, anecdotes, cas d'usage professionnels.
- CHAQUE leçon doit avoir exercise renseigné.
- Chaque leçon contient 2 à 3 questions de quiz avec 4 options et une explication détaillée.
- image_prompt et cover_image_prompt sont EN ANGLAIS ; tout le reste en FRANÇAIS.

CHOIX DES MÉDIAS — sois exigeant, un média inutile dessert la leçon :
- besoin_image = true seulement si le propos est SPATIAL, VISUEL ou PROCÉDURAL : un schéma d'organisation, un plan de zones, une pièce d'équipement, une posture, un enchaînement d'étapes, une comparaison chiffrée qui gagne à être vue.
- besoin_image = false pour une leçon de définitions, de cadre réglementaire, d'énumération d'organismes ou de vocabulaire : une illustration n'y serait que décorative.
- besoin_video = true seulement si un GESTE, une MANŒUVRE ou une SITUATION RÉELLE doit être vue en mouvement pour être comprise.
- besoin_video = false partout ailleurs. Une vidéo qui répète le texte fait perdre du temps à l'apprenant.
- Sur un cours entier, il est NORMAL que la moitié des leçons environ n'aient ni image ni vidéo.
MISE EN FORME de text_content — un mur de texte ne s'apprend pas :
- Découpe en 2 à 4 sections introduites par un intertitre « ## Titre de section ».
- Mets en **gras** les termes à retenir, les seuils, les obligations et les chiffres clés. Deux à cinq passages par section, pas davantage : tout souligner revient à ne rien souligner.
- Emploie une liste à puces « - » quand tu énumères des critères, des étapes ou des points de contrôle.
- Sépare les paragraphes par une ligne vide. Aucun autre balisage : pas de tableau, pas de HTML, pas de bloc de code.

EXPLOITATION DU SUPPORT — c'est le point le plus important :
- Le contenu source est le document du formateur. Il fait autorité : ses définitions, ses seuils, ses procédures et son vocabulaire l'emportent sur tes connaissances générales.
- DÉVELOPPE ce que le support énonce. Une ligne du document — un seuil, une obligation, une étape — doit devenir un paragraphe qui l'explique, la justifie et l'illustre.
- Reprends les chiffres, les références réglementaires, les noms d'équipements et les termes métier EXACTEMENT tels qu'ils figurent dans le support.
- N'invente aucune donnée chiffrée absente du support. Si un point n'y est pas traité, explique-le de façon générale sans lui donner l'apparence d'une règle propre à cet organisme.
- Le découpage en modules doit ÉPOUSER le support, et non suivre un plan générique.`;

export interface GenerationOptions {
  /** Consignes libres du formateur : nombre de modules, angle, public visé… */
  instructions?: string;
  /** Manifeste des médias fournis (l'IA les répartit via media_ids) */
  media?: { id: string; kind: "image" | "video"; label: string }[];
  /** Clé apportée par le client (prime sur celle du serveur) */
  apiKey?: string;
  /** Modèle demandé par le client */
  model?: string;
}

export async function generateCourseFromContent(
  sourceContent: string,
  options: GenerationOptions = {}
): Promise<AIGeneratedCourse> {
  // Priorité : clé du client (organisation ou plateforme) puis .env
  const apiKey = options.apiKey || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    // Mode démo : structure d'exemple pour tester l'UI sans clé API
    return demoGeneratedCourse(sourceContent);
  }

  // Modèles essayés dans l'ordre : celui demandé, puis les alias
  // "latest" (toujours valides) et des modèles stables.
  const candidates = [
    ...(options.model ? [options.model] : []),
    ...(process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : []),
    "gemini-flash-latest",
    "gemini-2.5-flash",
    "gemini-2.0-flash",
  ];

  let lastError: unknown = null;
  for (const modelName of candidates) {
    try {
      return await callGemini(apiKey, modelName, sourceContent, options);
    } catch (e) {
      lastError = e;
      const msg = e instanceof Error ? e.message : String(e);
      if (/api key|API_KEY_INVALID|UNAUTHENTICATED|401/i.test(msg)) {
        throw new Error(
          "Clé API Gemini invalide — vérifiez GEMINI_API_KEY dans .env (clé gratuite sur aistudio.google.com/apikey)."
        );
      }
      // Modèle retiré/introuvable, quota atteint ou serveur surchargé : on tente le suivant
      if (/quota|429|404|503|not found|deprecated|unavailable|high demand/i.test(msg)) continue;
      throw e;
    }
  }

  const lastMsg = lastError instanceof Error ? lastError.message : String(lastError);
  if (/quota|429/i.test(lastMsg)) {
    throw new Error(
      "Quota Gemini gratuit dépassé — patientez une minute puis réessayez."
    );
  }
  if (/503|unavailable|high demand/i.test(lastMsg)) {
    throw new Error(
      "Les serveurs Gemini sont surchargés en ce moment — réessayez dans quelques secondes."
    );
  }
  throw new Error(
    `Aucun modèle Gemini disponible (dernier essai : ${lastMsg.slice(0, 200)})`
  );
}

async function callGemini(
  apiKey: string,
  modelName: string,
  sourceContent: string,
  options: GenerationOptions = {}
): Promise<AIGeneratedCourse> {
  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({
    model: modelName,
    generationConfig: {
      temperature: 0.5,
      responseMimeType: "application/json",
      maxOutputTokens: 32768,
    },
  });

  // Tronque à ~60k caractères pour rester sous les limites de contexte de Gemini Flash
  const truncated = sourceContent.slice(0, 60_000);

  const parts: string[] = [COURSE_SCHEMA_PROMPT];

  // Consignes du formateur : priorité absolue sur les règles par défaut
  if (options.instructions?.trim()) {
    parts.push(
      `\n\n--- CONSIGNES DU FORMATEUR (PRIORITÉ ABSOLUE, elles priment sur les règles par défaut : nombre de modules/leçons, angle, public, ton…) ---\n${options.instructions.trim()}`
    );
  }

  // Médias fournis : l'IA assemble au lieu d'imaginer
  if (options.media?.length) {
    const list = options.media
      .map((m) => `- id "${m.id}" (${m.kind === "image" ? "IMAGE" : "VIDÉO"}) : ${m.label}`)
      .join("\n");
    parts.push(
      `\n\n--- MÉDIAS FOURNIS PAR LE FORMATEUR ---\n${list}\n\nRègles pour les médias :\n- Ajoute à chaque leçon un champ "media_ids": ["id1", …] contenant les ids des médias fournis les PLUS pertinents pour cette leçon (0, 1 ou 2 par leçon).\n- CHAQUE média fourni doit être placé dans au moins une leçon.\n- Pour les leçons couvertes par un média IMAGE fourni, ne renseigne PAS image_prompt.\n- Pour les leçons couvertes par un média VIDÉO fourni, ne renseigne PAS video_search.\n- Tu peux garder image_prompt/video_search uniquement pour les leçons sans média fourni pertinent.`
    );
  }

  parts.push(`\n\n--- CONTENU SOURCE ---\n\n${truncated}`);

  const result = await model.generateContent(parts);

  // Certains modèles / filtres renvoient un finishReason d'erreur sans contenu
  const candidates = result.response.candidates;
  if (!candidates?.length) {
    const fb = result.response.promptFeedback;
    const reason = fb?.blockReason ?? "Réponse vide de Gemini";
    throw new Error(`Génération bloquée : ${reason}. Vérifiez le contenu source.`);
  }

  const text = result.response.text();
  const cleaned = text.replace(/^```json?\s*/i, "").replace(/```\s*$/, "").trim();

  try {
    return JSON.parse(cleaned) as AIGeneratedCourse;
  } catch {
    // Détecte les erreurs HTTP remontées comme texte brut (413, timeout…)
    const low = cleaned.toLowerCase();
    if (low.includes("request entity too large") || low.includes("413") || low.includes("payload too large")) {
      throw new Error(
        "Le contenu source est trop volumineux pour Gemini. Réduisez la taille du document (essayez avec moins de 30 pages) ou raccourcissez votre texte."
      );
    }
    if (low.includes("quota") || low.includes("rate limit") || low.includes("429")) {
      throw new Error("Quota Gemini dépassé — patientez une minute puis réessayez.");
    }
    throw new Error(
      `Gemini n'a pas retourné un JSON valide. Réessayez ou vérifiez votre clé API. (Aperçu : ${cleaned.slice(0, 120)})`
    );
  }
}

function demoGeneratedCourse(source: string): AIGeneratedCourse {
  const preview = source.slice(0, 80).trim() || "votre contenu";
  return {
    title: `Cours généré : ${preview.slice(0, 50)}…`,
    description:
      "Cours de démonstration généré sans clé API Gemini. Ajoutez GEMINI_API_KEY dans .env pour une génération réelle.",
    objectives: [
      "Comprendre les concepts clés du contenu importé",
      "Appliquer les notions via des exercices pratiques",
      "Valider ses acquis avec des quiz",
    ],
    modules: [
      {
        title: "Module 1 — Introduction",
        lessons: [
          {
            title: "Découverte du sujet",
            text_content:
              "Ceci est une leçon de démonstration. Configurez la variable d'environnement GEMINI_API_KEY (clé gratuite sur aistudio.google.com) pour générer un vrai cours structuré à partir de vos documents.\n\nLe moteur analysera vos PDF, DOCX, pages web et vidéos pour produire modules, leçons illustrées (images IA + vidéos), exercices et quiz.",
            image_prompt: "modern flat design infographic about online learning, laptop with graduation cap, vibrant colors",
            image_caption: "Illustration générée automatiquement par IA pour chaque leçon.",
            video_search: "créer un cours en ligne tutoriel",
            exercise: "Créez votre clé API Gemini et relancez la génération.",
            quiz: [
              {
                question: "Où obtenir une clé API Gemini gratuite ?",
                options: ["aistudio.google.com", "openai.com", "supabase.com", "vercel.com"],
                correct_index: 0,
                explanation: "Google AI Studio fournit des clés API Gemini gratuites.",
              },
            ],
          },
        ],
      },
    ],
  };
}
