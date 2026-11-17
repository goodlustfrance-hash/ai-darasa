import { ingestEdge } from "@/lib/ai-parsers/gemini-edge";
import { generateCourseJson } from "@/lib/ai-parsers/generate-json";
import { exigerAccesGeneration, TropDAppels } from "@/lib/ai-parsers/garde-generation";
import { AuthError } from "@/lib/auth";
import { normaliserSquelette } from "@/lib/normaliser-squelette";
import { corpsDErreur, lireEviter, reponseLongue } from "@/lib/ai-parsers/reponse-longue";
import { langueValide, nomLangue, regleDeLangue } from "@/lib/langue-formation";
import type { LangueFormation } from "@/lib/langue-formation";

// Runtime Node (et non Edge) : la clé Gemini peut vivre chiffrée en base,
// or mysql2 et node:crypto n'existent pas en Edge. Sans cet accès, un
// formateur sur mobile — localStorage vide — n'aurait aucune clé.
// L'appel reste court (~9 s), très loin de la limite.
export const runtime = "nodejs";
export const maxDuration = 60;

// Étape 1/2 de la génération : le SQUELETTE du cours (titres uniquement).
// Rapide (~9 s mesuré) car la sortie est petite. Le contenu des leçons est
// ensuite produit leçon par leçon via /api/ai/course-lesson.

export interface CourseOutline {
  title: string;
  description: string;
  objectives: string[];
  cover_image_prompt?: string;
  modules: { title: string; lessons: { title: string; media_ids?: string[] }[] }[];
}

function buildOutlinePrompt(
  source: string,
  instructions?: string,
  media?: { id: string; kind: string; label: string }[],
  langue: LangueFormation = "fr"
): string {
  const parts: string[] = [
    `Tu es un ingénieur pédagogique expert. À partir du contenu source, produis UNIQUEMENT
le SQUELETTE d'un cours e-learning professionnel EN ${nomLangue(langue).toUpperCase()}. Ne rédige PAS le contenu des leçons.

Réponds UNIQUEMENT avec un objet JSON valide (sans backticks, sans markdown) :
{
  "title": "Titre accrocheur du cours",
  "description": "Description engageante en 2-3 phrases",
  "objectives": ["Objectif 1", "Objectif 2", "Objectif 3", "Objectif 4"],
  "cover_image_prompt": "English prompt for a beautiful cover illustration (modern, professional, vibrant)",
  "modules": [
    { "title": "Titre du module", "lessons": [{ "title": "Titre de la leçon" }] }
  ]
}

Règles :
- 3 à 5 modules, 2 à 3 leçons par module.
- Progression pédagogique logique : du général au spécifique.
- Titres de leçons précis et descriptifs (pas de "Leçon 1").
- cover_image_prompt EN ANGLAIS, pour une image SANS texte ; tout le reste en ${nomLangue(langue).toUpperCase()}.
${regleDeLangue(langue)}
- Reste fidèle au contenu source : c'est le document du formateur, il fait autorité sur tes connaissances générales.
- Le découpage doit ÉPOUSER le support : un module par grande partie du document, une leçon par notion qui mérite d'être développée. Ne réorganise pas le sujet selon un plan générique.`,
  ];

  if (instructions?.trim()) {
    parts.push(
      `\n\n--- CONSIGNES DU FORMATEUR (PRIORITÉ ABSOLUE : nombre de modules/leçons, angle, public, ton) ---\n${instructions.trim()}`
    );
  }

  if (media?.length) {
    const list = media
      .map((m) => `- id "${m.id}" (${m.kind === "image" ? "IMAGE" : "VIDÉO"}) : ${m.label}`)
      .join("\n");
    parts.push(
      `\n\n--- MÉDIAS FOURNIS PAR LE FORMATEUR ---\n${list}\n\nAjoute à chaque leçon un champ "media_ids": ["id", …] avec les médias les PLUS pertinents (0, 1 ou 2 par leçon). CHAQUE média fourni doit apparaître dans au moins une leçon.`
    );
  }

  parts.push(`\n\n--- CONTENU SOURCE ---\n\n${source.slice(0, 30_000)}`);
  return parts.join("");
}

export async function POST(req: Request) {
  try {
    // Avant TOUTE dépense : avant l'appel au modèle, mais aussi avant
    // l'ingestion, qui va chercher elle-même l'URL fournie. Laisser un
    // inconnu déclencher ce téléchargement, c'est prêter le serveur.
    const { orgId } = await exigerAccesGeneration(req);

    const body = (await req.json()) as Record<string, unknown>;
    const kind = String(body.kind ?? "");

    if (!["text", "url", "video"].includes(kind)) {
      return Response.json({ error: "Type de source invalide" }, { status: 400 });
    }

    const instructions = typeof body.instructions === "string" ? body.instructions : undefined;
    const media = Array.isArray(body.media)
      ? (body.media as { id: string; kind: string; label: string }[])
      : undefined;
    const model = typeof body.model === "string" && body.model ? body.model : undefined;
    const eviter = lireEviter(body.eviter);

    // À partir d'ici le travail peut durer : la réponse part tout de suite
    // et reste ouverte. Voir lib/ai-parsers/reponse-longue.ts.
    return reponseLongue(async () => {
      const source = await ingestEdge(
        kind,
        typeof body.text === "string" ? body.text : undefined,
        typeof body.url === "string" ? body.url : undefined
      );

      if (source.trim().length < 20) {
        return { error: "Contenu source trop court ou illisible" };
      }

      let via: { provider: string; label: string; model: string } | null = null;
      const outline = await generateCourseJson<CourseOutline>({
        orgId,
        model,
        prompt: buildOutlinePrompt(source, instructions, media, langueValide(body.langue)),
        // Un squelette — titres, objectifs, modules et leçons — tient largement
        // dans 4 000 jetons. Le plafond réel est relevé pour les modèles qui
        // réfléchissent avant d'écrire : voir gemini-edge.ts.
        maxTokens: 4096,
        tache: "plan",
        // L'IA que le formateur a choisie pour cette étape, parmi SES clés :
        // elle passe devant, les autres restent en secours.
        provider: typeof body.provider === "string" ? body.provider : undefined,
        eviter,
        surCle: (info) => {
          via = info;
        },
      });

      // Remise au contrat avant de rendre la main.
      //
      // Le modèle rend parfois les leçons comme de simples chaînes, ou sous des
      // clés françaises. `lessons.map(l => l.title)` ne plante pas sur une
      // chaîne : il donne `undefined`, et la génération partait leçon par leçon
      // avec un titre vide pour échouer sur « leçon "undefined" ». La forme est
      // donc vérifiée ici, une fois, plutôt que supposée à chaque usage.
      const modules = normaliserSquelette(outline);

      if (!modules.length) {
        return {
          error:
            "Le modèle n'a produit aucun module exploitable — réessayez, ou choisissez un autre modèle dans Clés API.",
        };
      }

      // Le client renvoie `source` à chaque appel de leçon : on le retourne
      // tronqué pour éviter de refaire l'ingestion (fetch URL/YouTube) 8 fois.
      return { outline: { ...outline, modules }, source: source.slice(0, 15_000), via };
    }, corpsDErreur);
  } catch (e) {
    // Un refus d'accès ou un dépassement de débit ne sont pas des pannes :
    // renvoyés en 500, l'interface les affichait comme « erreur serveur » et
    // invitait à réessayer, ce qui aggravait justement le dépassement.
    if (e instanceof AuthError) return Response.json({ error: e.message }, { status: 401 });
    if (e instanceof TropDAppels) return Response.json({ error: e.message }, { status: 429 });
    const message = e instanceof Error ? e.message : "Erreur de génération";
    return Response.json({ error: message }, { status: 500 });
  }
}
