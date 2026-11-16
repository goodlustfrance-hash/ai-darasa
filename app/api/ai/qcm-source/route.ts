import { generateCourseJson } from "@/lib/ai-parsers/generate-json";
import { exigerAccesGeneration, TropDAppels } from "@/lib/ai-parsers/garde-generation";
import { corpsDErreur, lireEviter, reponseLongue } from "@/lib/ai-parsers/reponse-longue";
import { AuthError } from "@/lib/auth";
import { TAILLE_ZONE, assainirQcm } from "@/lib/qcm-source";

export const runtime = "nodejs";
export const maxDuration = 120;

// ============================================================
// POST /api/ai/qcm-source   { texte, prefixe }
//
// Relève les QCM qui se trouvent DÉJÀ dans un passage du support.
//
// Le navigateur a repéré le passage sans IA (lib/qcm-source.ts) : cette
// route n'est appelée que s'il y a vraisemblablement quelque chose à lire.
// Le modèle ne rédige rien — il recopie. Toute la consigne tient en un mot :
// fidélité.
// ============================================================

export async function POST(req: Request) {
  try {
    const { orgId } = await exigerAccesGeneration(req);
    const body = (await req.json()) as Record<string, unknown>;

    const texte = String(body.texte ?? "").slice(0, TAILLE_ZONE + 2_500);
    const prefixe = /^[a-z0-9]{1,8}$/i.test(String(body.prefixe ?? "")) ? String(body.prefixe) : "q";
    if (texte.trim().length < 40) {
      return Response.json({ qcm: [] });
    }

    const prompt = `Voici un passage du support d'un formateur. Il contient peut-être des questions à choix multiples (QCM) que ce formateur a lui-même rédigées.

Ta tâche : les RELEVER, telles qu'elles sont écrites. Tu ne rédiges rien, tu ne corriges rien, tu n'ajoutes rien.

Réponds UNIQUEMENT avec un objet JSON valide (sans backticks, sans markdown) :
{
  "qcm": [
    {
      "question": "L'énoncé, mot pour mot",
      "options": ["Première proposition", "Deuxième proposition", "…"],
      "correct_index": 0,
      "reponse_indiquee": true,
      "explication": "L'explication donnée par le support, ou chaîne vide"
    }
  ]
}

Règles :
- Relève TOUTES les questions à choix multiples du passage, dans l'ordre. N'en invente AUCUNE : si le passage n'en contient pas, rends { "qcm": [] }.
- Recopie l'énoncé et les propositions EXACTEMENT. Retire seulement la lettre ou la case en tête de chaque proposition (« A) », « b. », « ☐ »).
- "correct_index" : le rang de la bonne réponse, en comptant à partir de 0.
- "reponse_indiquee" : true si le support désigne la bonne réponse — soulignée, cochée, ou donnée dans un corrigé, y compris un corrigé placé plus loin (« 1-B, 2-A »). Rapproche alors la question de son numéro.
- Si le support NE DIT PAS quelle est la bonne réponse : mets "reponse_indiquee": false, et choisis l'index le plus vraisemblable d'après le passage. Ne prétends jamais qu'une réponse était indiquée quand elle ne l'était pas.
- Ignore les questions ouvertes, les vrai/faux sans propositions listées, et les simples listes « a) b) c) » qui ne répondent à aucune question.
- "explication" : uniquement ce que le support écrit lui-même. Sinon chaîne vide.

--- PASSAGE DU SUPPORT ---

${texte}`;

    return reponseLongue(async () => {
      const brut = await generateCourseJson<{ qcm?: unknown }>({
        orgId,
        prompt,
        maxTokens: 6_000,
        tache: "qcm",
        // L'IA que le formateur a choisie pour cette étape, parmi SES clés :
        // elle passe devant, les autres restent en secours.
        provider: typeof body.provider === "string" ? body.provider : undefined,
        eviter: lireEviter(body.eviter),
      });
      return { qcm: assainirQcm(brut?.qcm, prefixe) };
    }, corpsDErreur);
  } catch (e) {
    if (e instanceof AuthError) return Response.json({ error: e.message }, { status: 401 });
    if (e instanceof TropDAppels) return Response.json({ error: e.message }, { status: 429 });
    const message = e instanceof Error ? e.message : "Lecture des QCM impossible.";
    return Response.json({ error: message }, { status: 500 });
  }
}
