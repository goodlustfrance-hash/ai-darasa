import { generateCourseJson } from "@/lib/ai-parsers/generate-json";
import { exigerAccesGeneration, TropDAppels } from "@/lib/ai-parsers/garde-generation";
import { AuthError } from "@/lib/auth";
import { enTexte } from "@/lib/normaliser-blocs";
import { assainirDiaporama, type DiapoIA } from "@/lib/diaporama";
import { corpsDErreur, lireEviter, reponseLongue } from "@/lib/ai-parsers/reponse-longue";
import { langueValide, nomLangue, regleDeLangue } from "@/lib/langue-formation";

export const runtime = "nodejs";
export const maxDuration = 60;

// ============================================================
// POST /api/ai/regenerer
//
// Refaire UNE partie d'un cours sans tout relancer.
//
// Jusqu'ici la génération était tout ou rien : un plan, puis vingt leçons.
// Une leçon ratée, un tableau bancal, une citation plate — il fallait
// recommencer le cours entier ou corriger à la main. Cette route reprend un
// seul bloc, ou une seule leçon, avec l'IA que le formateur désigne et la
// consigne qu'il écrit.
//
// Le navigateur nomme un fournisseur ; il n'en fournit jamais la clé, qui
// reste lue en base à partir de la session. Un fournisseur absent des clés
// de l'organisation est ignoré : on retombe sur le classement habituel
// plutôt que d'échouer, et la réponse dit avec quoi le texte a été produit.
// ============================================================

/** Ce que chaque cible attend en retour, et comment le lui demander. */
const CIBLES = {
  texte: {
    champs: `"texte": "Le texte rédigé, avec le balisage léger décrit plus bas"`,
    consigne:
      "Rédige un contenu de 200 à 500 mots. Structure en 1 à 3 sections « ## Titre », mets en **gras** les termes à retenir, emploie des listes « - » pour les énumérations et un tableau Markdown dès que deux dimensions se croisent.",
  },
  titre: {
    champs: `"texte": "Le titre, une seule ligne, sans point final"`,
    consigne: "Produis un titre court — six mots au plus — précis et sans emphase.",
  },
  citation: {
    champs: `"citation": { "texte": "…", "auteur": "…", "role": "…" }`,
    consigne:
      "Produis UNE phrase courte et forte qui résume l'enjeu, attribuée à un RÔLE professionnel crédible (« Chef d'escale », « Responsable HSE »). N'invente aucune personne réelle identifiable.",
  },
  accordeon: {
    champs: `"accordeon": [{ "titre": "…", "contenu": "…" }]`,
    consigne:
      "Produis 3 à 8 fiches à dérouler, de même nature entre elles (des métiers, des étapes, des types d'équipement, des questions fréquentes). Chaque contenu fait 2 à 4 phrases et peut porter du **gras** et des listes « - ».",
  },
  chiffres: {
    champs: `"chiffres": [{ "icone": "📊", "valeur": "87", "unite": "%", "libelle": "…" }]`,
    consigne:
      "Produis 2 à 4 chiffres-clés VENANT DU CONTENU fourni, jamais inventés. « valeur » est le nombre seul, « unite » ce qui le suit, « libelle » ce qu'il mesure, « icone » un émoji unique.",
  },
  quiz: {
    champs: `"quiz": [{ "question": "…", "options": ["A", "B", "C", "D"], "correct_index": 0, "explanation": "…" }]`,
    consigne:
      "Produis 2 à 4 questions à choix multiples, 4 options chacune, avec une explication détaillée de la bonne réponse.",
  },
  diaporama: {
    champs: `"diaporama": [{ "titre": "…", "points": ["…", "…"], "narration": "…", "image_prompt": "" }]`,
    consigne: `Transforme la leçon en DIAPORAMA COMMENTÉ : une présentation de 4 à 6 diapositives, lue par une voix off, que l'apprenant regarde comme une courte vidéo avant de lire le détail.

Pour CHAQUE diapositive :
- "titre" : 3 à 8 mots, sans point final.
- "points" : 2 à 4 points AFFICHÉS à l'écran, de 12 mots au plus chacun. Des repères, pas des phrases complètes.
- "narration" : ce que la voix DIT pendant la diapositive — 45 à 80 mots, en phrases complètes, sur un ton oral et direct. Elle EXPLIQUE les points, elle ne les relit pas mot pour mot. Aucun balisage, aucune liste, aucun sigle non prononçable, aucune formule du type « sur cette diapositive » ou « passons à la suite ».
- "image_prompt" : consigne EN ANGLAIS pour une illustration, UNIQUEMENT sur les deux diapositives au plus dont le propos est réellement visuel (un lieu, un équipement, un geste, un schéma). Chaîne vide partout ailleurs. Jamais de texte dans l'image.

Progression : la première diapositive pose l'enjeu — pourquoi cette leçon compte pour l'apprenant ; les suivantes déroulent les idées dans l'ordre de la leçon ; la dernière s'intitule « À retenir » et reprend les trois points essentiels.`,
  },
  image_prompt: {
    champs: `"texte": "English prompt for an educational illustration"`,
    consigne:
      "Produis UNIQUEMENT une consigne d'illustration EN ANGLAIS : infographie pédagogique, style plat moderne, professionnel, sans texte dans l'image. Une seule phrase dense.",
  },
} as const;

type Cible = keyof typeof CIBLES;

interface Reponse {
  texte?: string;
  citation?: { texte: string; auteur?: string; role?: string };
  accordeon?: { titre: string; contenu: string }[];
  chiffres?: { icone?: string; valeur: string; unite?: string; libelle: string }[];
  quiz?: { question: string; options: string[]; correct_index: number; explanation: string }[];
  diaporama?: DiapoIA[];
}

const LIMITE_CONTEXTE = 6_000;

export async function POST(req: Request) {
  try {
    const { orgId } = await exigerAccesGeneration(req);
    const body = (await req.json()) as Record<string, unknown>;

    const cible = String(body.cible ?? "") as Cible;
    if (!(cible in CIBLES)) {
      return Response.json({ error: "Type de contenu inconnu." }, { status: 400 });
    }

    const consigne = String(body.consigne ?? "").trim().slice(0, 1_500);
    const actuel = enTexte(body.actuel).trim().slice(0, LIMITE_CONTEXTE);
    const contexte = {
      cours: String(body.cours ?? "").trim().slice(0, 300),
      module: String(body.module ?? "").trim().slice(0, 300),
      lecon: String(body.lecon ?? "").trim().slice(0, 300),
    };
    // Le texte de la leçon sert de matière : refaire un accordéon sans savoir
    // ce que la leçon raconte produirait des volets hors sujet.
    const matiere = enTexte(body.matiere).trim().slice(0, LIMITE_CONTEXTE);

    if (!contexte.lecon && !actuel && !matiere) {
      return Response.json(
        { error: "Rien à régénérer : la leçon n'a ni titre ni contenu." },
        { status: 400 }
      );
    }

    const def = CIBLES[cible];
    const langue = langueValide(body.langue);

    const prompt = `Tu es un ingénieur pédagogique expert. Tu refais UNE PARTIE d'une leçon existante, EN ${nomLangue(langue).toUpperCase()}.

Contexte — Cours : "${contexte.cours}"
Module : "${contexte.module}"
Leçon : "${contexte.lecon}"

Réponds UNIQUEMENT avec un objet JSON valide (sans backticks, sans markdown) :
{
  ${def.champs}
}

${def.consigne}

Règles :
- Reste STRICTEMENT dans le sujet de cette leçon.
- N'invente aucune donnée chiffrée absente de la matière fournie.
- Aucun HTML : le balisage léger suffit (## titres, **gras**, listes « - », tableaux Markdown, liens [libellé](adresse)).
${regleDeLangue(langue)}
${
  consigne
    ? `
--- CONSIGNE DU FORMATEUR (PRIORITÉ ABSOLUE — elle l'emporte sur les règles ci-dessus, sauf sur le format JSON) ---
${consigne}
`
    : ""
}${
      actuel
        ? `
--- VERSION ACTUELLE (à remplacer ; elle ne convient pas telle quelle) ---
${actuel}
`
        : ""
    }${
      matiere && matiere !== actuel
        ? `
--- MATIÈRE DE LA LEÇON (source à exploiter) ---
${matiere}
`
        : ""
    }`;

    return reponseLongue(async () => {
    let via: { provider: string; label: string; model: string } | null = null;
    const brut = await generateCourseJson<Reponse>({
      orgId,
      provider: typeof body.provider === "string" ? body.provider : undefined,
      prompt,
      maxTokens: 4_000,
      // Un diaporama se tire d'un texte déjà écrit : un modèle vif suffit.
      // Tout le reste est une réécriture, où la plume compte.
      tache: cible === "diaporama" ? "diaporama" : "retouche",
      eviter: lireEviter(body.eviter),
      surCle: (info) => {
        via = info;
      },
    });

    // Remise à plat et bornage : un modèle rend volontiers un objet là où le
    // contrat demande du texte, ou vingt entrées là où trois suffisent.
    const resultat: Reponse = {};
    if (brut.texte != null) resultat.texte = enTexte(brut.texte).trim();
    if (brut.citation?.texte) {
      resultat.citation = {
        texte: enTexte(brut.citation.texte).trim(),
        auteur: enTexte(brut.citation.auteur ?? "").trim() || undefined,
        role: enTexte(brut.citation.role ?? "").trim() || undefined,
      };
    }
    if (Array.isArray(brut.accordeon)) {
      resultat.accordeon = brut.accordeon
        .map((v) => ({ titre: enTexte(v?.titre).trim(), contenu: enTexte(v?.contenu).trim() }))
        .filter((v) => v.titre && v.contenu)
        .slice(0, 10);
    }
    if (Array.isArray(brut.chiffres)) {
      resultat.chiffres = brut.chiffres
        .map((c) => ({
          icone: enTexte(c?.icone ?? "").trim().slice(0, 4) || undefined,
          valeur: enTexte(c?.valeur).trim().slice(0, 12),
          unite: enTexte(c?.unite ?? "").trim().slice(0, 16) || undefined,
          libelle: enTexte(c?.libelle).trim(),
        }))
        .filter((c) => c.valeur && c.libelle)
        .slice(0, 4);
    }
    if (Array.isArray(brut.quiz)) {
      resultat.quiz = brut.quiz
        .map((q) => ({
          question: enTexte(q?.question).trim(),
          options: (Array.isArray(q?.options) ? q.options : []).map((o) => enTexte(o).trim()),
          correct_index: Number.isInteger(q?.correct_index) ? q.correct_index : 0,
          explanation: enTexte(q?.explanation).trim(),
        }))
        .filter((q) => q.question && q.options.length >= 2)
        .slice(0, 6);
    }

    if (brut.diaporama != null) {
      const diapos = assainirDiaporama(brut.diaporama);
      if (diapos.length) resultat.diaporama = diapos;
    }

    const aQuelqueChose =
      Boolean(resultat.diaporama?.length) ||
      Boolean(resultat.texte) ||
      Boolean(resultat.citation) ||
      Boolean(resultat.accordeon?.length) ||
      Boolean(resultat.chiffres?.length) ||
      Boolean(resultat.quiz?.length);

    if (!aQuelqueChose) {
      return {
        error:
          "L'IA n'a rien renvoyé d'exploitable pour ce bloc. Reformulez la consigne, ou choisissez une autre IA.",
      };
    }

    // Le fournisseur retenu est dit : le formateur a choisi une IA, il doit
    // savoir si c'est bien elle qui a répondu ou si un secours a pris le
    // relais.
    return { resultat, via };
    }, corpsDErreur);
  } catch (e) {
    if (e instanceof AuthError) return Response.json({ error: e.message }, { status: 401 });
    if (e instanceof TropDAppels) return Response.json({ error: e.message }, { status: 429 });
    const message = e instanceof Error ? e.message : "Régénération impossible.";
    return Response.json({ error: message }, { status: 500 });
  }
}
