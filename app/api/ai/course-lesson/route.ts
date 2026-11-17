import { extraitPertinent } from "@/lib/ai-parsers/extrait";
import { generateCourseJson } from "@/lib/ai-parsers/generate-json";
import { exigerAccesGeneration, TropDAppels } from "@/lib/ai-parsers/garde-generation";
import { AuthError } from "@/lib/auth";
import { enTexte } from "@/lib/normaliser-blocs";
import { corpsDErreur, lireEviter, reponseLongue } from "@/lib/ai-parsers/reponse-longue";
import { MAX_PAR_LECON } from "@/lib/qcm-source";
import { langueValide, nomLangue, regleDeLangue } from "@/lib/langue-formation";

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
  /** Citation marquante, si la matière en porte une */
  citation?: { texte: string; auteur?: string; role?: string };
  /** Fiches à dérouler — un métier, une étape, une question fréquente */
  accordeon?: { titre: string; contenu: string }[];
  /** Chiffres-clés de la leçon */
  chiffres?: { icone?: string; valeur: string; unite?: string; libelle: string }[];
  exercise?: string;
  quiz?: { question: string; options: string[]; correct_index: number; explanation: string }[];
  /** Questions du SUPPORT que le rédacteur rattache à cette leçon. */
  qcm_source_ids?: string[];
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
    // Les consignes du formateur n'arrivaient JAMAIS jusqu'ici.
    //
    // Elles étaient bien transmises à la construction du plan, avec la
    // mention « priorité absolue » — mais le plan ne produit que des titres.
    // Tout le contenu est rédigé par CETTE route, qui les ignorait. Un
    // formateur demandant un ton, un public, un angle ou une contrainte
    // métier voyait donc sa consigne peser sur l'ossature et disparaître du
    // texte.
    const instructions = String(body.instructions ?? "").trim();
    // La langue de la formation : celle du texte, et celle des mots que les
    // illustrations afficheront.
    const langue = langueValide(body.langue);
    const EN_LANGUE = nomLangue(langue).toUpperCase();

    if (!lessonTitle || !source) {
      return Response.json({ error: "Paramètres de leçon manquants" }, { status: 400 });
    }


    // Questions que le formateur a déjà écrites dans son support. Le
    // rédacteur ne reçoit que leur énoncé : il n'a pas à les réécrire, juste
    // à dire lesquelles portent sur cette leçon.
    const qcmSource = (Array.isArray(body.qcm_source) ? body.qcm_source : [])
      .map((q) => ({
        id: String((q as { id?: unknown })?.id ?? "").slice(0, 40),
        question: String((q as { question?: unknown })?.question ?? "").slice(0, 200),
      }))
      .filter((q) => q.id && q.question)
      .slice(0, 60);
    const eviter = lireEviter(body.eviter);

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
      hasImage ? null : `"image_caption": "Légende de l'illustration, en ${nomLangue(langue)} (1 phrase) — vide si besoin_image vaut false"`,
      hasVideo ? null : `"besoin_video": true ou false — cette leçon gagne-t-elle à être montrée en vidéo ?`,
      hasVideo
        ? null
        : `"video_search": "requête de recherche YouTube précise — UNIQUEMENT si besoin_video vaut true, sinon chaîne vide"`,
      `"citation": { "texte": "…", "auteur": "…", "role": "…" } ou null — voir les règles de mise en valeur`,
      `"accordeon": [{ "titre": "…", "contenu": "…" }] ou [] — voir les règles de mise en valeur`,
      `"chiffres": [{ "icone": "📊", "valeur": "87", "unite": "%", "libelle": "…" }] ou [] — voir les règles de mise en valeur`,
      `"exercise": "Exercice pratique concret et détaillé, avec les étapes attendues"`,
      `"quiz": [{ "question": "Question à choix multiples", "options": ["A", "B", "C", "D"], "correct_index": 0, "explanation": "Explication détaillée de la bonne réponse" }]`,
      qcmSource.length
        ? `"qcm_source_ids": ["identifiant", …] — voir « QUESTIONS DU SUPPORT » plus bas`
        : null,
    ].filter(Boolean);

    const sectionQcm = qcmSource.length
      ? `
QUESTIONS DU SUPPORT — le formateur a DÉJÀ écrit des questions d'évaluation. Elles valent mieux que les tiennes : ce sont les siennes, validées par lui.
- Dans "qcm_source_ids", liste les identifiants de celles qui portent sur CETTE leçon (${MAX_PAR_LECON} au plus). Ne retiens que celles dont la réponse se trouve dans ce que la leçon enseigne.
- Tableau vide si aucune ne concerne cette leçon — c'est fréquent, et ce n'est pas une faute.
- Écris tout de même tes 2 questions dans "quiz" : elles ne serviront que si le support n'en fournit pas assez pour cette leçon.
${qcmSource.map((q) => `  [${q.id}] ${q.question}`).join("\n")}
`
      : "";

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

    // Répétées ici mot pour mot, et placées juste avant le support : une
    // consigne noyée en tête de prompt pèse moins qu'une consigne lue au
    // moment d'écrire.
    const consigneFormateur = instructions
      ? `
--- CONSIGNES DU FORMATEUR (PRIORITÉ ABSOLUE — elles l'emportent sur les règles ci-dessus, sauf sur le format JSON) ---
${instructions}
`
      : "";

    const prompt = `Tu es un ingénieur pédagogique expert. Rédige UNE SEULE leçon complète EN ${EN_LANGUE}.

Contexte — Cours : "${courseTitle}"
Module : "${moduleTitle}"
Leçon à rédiger : "${lessonTitle}"

Réponds UNIQUEMENT avec un objet JSON valide (sans backticks, sans markdown) :
{
  ${fields.join(",\n  ")}
}

Règles :
- text_content : 600 à 900 mots. Jamais un résumé : explications complètes, exemples concrets, chiffres, cas d'usage professionnels.
- 2 questions de quiz avec 4 options chacune et une explication détaillée.
- Reste STRICTEMENT dans le périmètre de cette leçon, sans empiéter sur les autres.

EXPLOITATION DU SUPPORT — c'est le point le plus important :
- Le contenu source plus bas est le document du formateur. Il fait autorité : ses définitions, ses seuils, ses procédures et son vocabulaire l'emportent sur tes connaissances générales.
- DÉVELOPPE ce que le support énonce. Une ligne du document — un seuil, une obligation, une étape — doit devenir un paragraphe qui l'explique, la justifie et l'illustre. C'est la valeur pédagogique attendue.
- Reprends les chiffres, les références réglementaires, les noms d'équipements et les termes métier EXACTEMENT tels qu'ils figurent dans le support. Ne les arrondis pas, ne les traduis pas, ne les remplace pas par des équivalents.
- N'invente aucune donnée chiffrée absente du support. Si un point n'y est pas traité, explique-le de façon générale sans lui donner l'apparence d'une règle propre à cet organisme.
${critereMedias}
${hasImage ? "- Le formateur fournit déjà une image : ne renseigne PAS image_prompt.\n" : ""}${hasVideo ? "- Le formateur fournit déjà une vidéo : ne renseigne PAS video_search.\n" : ""}- Les prompts d'image sont EN ANGLAIS ; tout le reste en ${EN_LANGUE}.
${regleDeLangue(langue)}

MISE EN FORME de text_content — un mur de texte ne s'apprend pas :
- Découpe en 2 à 4 sections introduites par un intertitre « ## Titre de section ».
- Mets en **gras** les termes à retenir, les seuils, les obligations et les chiffres clés. Deux à cinq passages par section, pas davantage : tout souligner revient à ne rien souligner.
- Emploie une liste à puces « - » quand tu énumères des critères, des étapes ou des points de contrôle.
- TABLEAU : quand tu compares plusieurs éléments sur plusieurs critères — des zones et leurs règles, des équipements et leurs limites, des rôles et leurs responsabilités — emploie un tableau Markdown :
  | Colonne | Colonne |
  | --- | --- |
  | valeur | valeur |
  Un tableau vaut mieux qu'un paragraphe DÈS QUE deux dimensions se croisent. N'en mets pas pour une simple énumération : c'est le rôle de la liste à puces.
- LIEN : pour renvoyer à un texte officiel ou à une ressource, écris [libellé](https://adresse). Uniquement des adresses que tu connais réellement — jamais d'adresse inventée.
- ÉMOJI : au plus un en tête de certaines puces, pour marquer un danger ⚠️, une interdiction 🚫, un point de contrôle ✅ ou un point clé 💡. Jamais dans un titre, jamais pour décorer.
- Sépare les paragraphes par une ligne vide. Aucun HTML, aucun bloc de code.

BLOCS DE MISE EN VALEUR — trois formats à part, à n'employer QUE si la matière les appelle. Une leçon peut n'en avoir aucun ; c'est même le cas le plus fréquent.
- "citation" : une phrase courte qui résume l'enjeu, attribuée à un rôle professionnel crédible (« Chef d'escale », « Responsable HSE »). N'invente PAS de personne réelle ni de citation attribuée à quelqu'un d'identifiable. Laisse null si la leçon n'a pas de formule forte à mettre en avant.
- "accordeon" : de 3 à 8 fiches à dérouler, quand la leçon présente une SÉRIE d'éléments de même nature — des métiers, des étapes d'une procédure, des types d'équipement, des questions fréquentes. Chaque "contenu" fait 2 à 4 phrases. Tableau vide si la leçon n'a pas cette forme de liste.
- "chiffres" : de 2 à 4 chiffres-clés VENANT DU SUPPORT, jamais inventés. "valeur" est le nombre seul (« 87 »), "unite" ce qui le suit (« % », « min »), "libelle" ce qu'il mesure. "icone" est un émoji unique. Tableau vide si le support ne fournit pas de chiffre.
${sectionQcm}${consigneFormateur}
--- CONTENU SOURCE DU COURS ---

${extraitPertinent(source, `${lessonTitle} ${moduleTitle} ${courseTitle}`, 16_000)}`;

    const model = typeof body.model === "string" && body.model ? body.model : undefined;
    return reponseLongue(async () => {
    let via: { provider: string; label: string; model: string } | null = null;
    const lesson = await generateCourseJson<LessonContent>({
      orgId,
      model,
      prompt,
      tache: "lecon",
      eviter,
      // L'IA que le formateur a choisie pour cette étape, parmi SES clés :
      // elle passe devant, les autres restent en secours.
      provider: typeof body.provider === "string" ? body.provider : undefined,
      surCle: (info) => {
        via = info;
      },
      // Mesuré sur mistral-large-latest, leçon « Définition et Enjeux de la
      // Co-activité » : le modèle écrit 2 469 jetons quand on lui laisse la
      // place. Le plafond de 2 600 était donc frôlé à chaque leçon un peu
      // dense, et la coupure survenait en pleine chaîne JSON.
      //
      // Le rattrapage par budget doublé existe, mais il coûte un appel
      // ENTIER — 42 s perdues avant de recommencer, d'où l'impression que la
      // génération s'enlise sur la première leçon. Mieux vaut donner la place
      // du premier coup : le modèle s'arrête de lui-même bien avant.
      // Relevé de 5 000 : la leçon passe de 400-600 à 600-900 mots, et la
      // consigne d'exploiter le support la densifie encore. Trop juste, le
      // plafond coupe en pleine chaîne JSON et coûte un appel entier de
      // rattrapage.
      maxTokens: 7000,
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

      // Les blocs de mise en valeur sont remis à plat et bornés ici.
      //
      // Un modèle rend volontiers une chaîne là où le contrat demande un
      // objet, ou vingt volets là où trois suffisent. Sans ce filtre, un
      // accordéon de quarante entrées ou une citation vide atterrissaient
      // dans le cours.
      if (lesson.citation) {
        const texte = enTexte(lesson.citation.texte).trim();
        lesson.citation = texte
          ? {
              texte,
              auteur: enTexte(lesson.citation.auteur ?? "").trim() || undefined,
              role: enTexte(lesson.citation.role ?? "").trim() || undefined,
            }
          : undefined;
      }
      if (Array.isArray(lesson.accordeon)) {
        lesson.accordeon = lesson.accordeon
          .map((v) => ({
            titre: enTexte(v?.titre).trim(),
            contenu: enTexte(v?.contenu).trim(),
          }))
          .filter((v) => v.titre && v.contenu)
          .slice(0, 10);
      }
      if (Array.isArray(lesson.chiffres)) {
        lesson.chiffres = lesson.chiffres
          .map((c) => ({
            icone: enTexte(c?.icone ?? "").trim().slice(0, 4) || undefined,
            valeur: enTexte(c?.valeur).trim().slice(0, 12),
            unite: enTexte(c?.unite ?? "").trim().slice(0, 16) || undefined,
            libelle: enTexte(c?.libelle).trim(),
          }))
          .filter((c) => c.valeur && c.libelle)
          .slice(0, 4);
      }
      if (Array.isArray(lesson.quiz)) {
        lesson.quiz = lesson.quiz.map((q) => ({
          ...q,
          question: enTexte(q?.question),
          explanation: enTexte(q?.explanation),
        }));
      }

      // Seuls les identifiants RÉELLEMENT proposés sont gardés : un modèle
      // en invente volontiers un qui ressemble aux autres.
      const connus = new Set(qcmSource.map((q) => q.id));
      lesson.qcm_source_ids = (Array.isArray(lesson.qcm_source_ids) ? lesson.qcm_source_ids : [])
        .map((id) => String(id).replace(/^\[|\]$/g, "").trim())
        .filter((id, i, tous) => connus.has(id) && tous.indexOf(id) === i)
        .slice(0, MAX_PAR_LECON);
    }

    return { lesson, via };
    }, corpsDErreur);
  } catch (e) {
    if (e instanceof AuthError) return Response.json({ error: e.message }, { status: 401 });
    if (e instanceof TropDAppels) return Response.json({ error: e.message }, { status: 429 });
    const message = e instanceof Error ? e.message : "Erreur de génération";
    return Response.json({ error: message }, { status: 500 });
  }
}
