import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, requireSuperAdmin } from "@/lib/auth";
import { generateCourseJson } from "@/lib/ai-parsers/generate-json";
import { connueNativement, tailleIntegree } from "@/lib/i18n-natif/serveur";
import {
  CLE_MANQUANTES,
  CLE_TRADUCTION,
  LANGUES_TRADUISIBLES,
} from "@/lib/ui-translations-key";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

// ============================================================
// Traduction de l'interface par l'IA déjà configurée.
//
// Le navigateur envoie les phrases qu'il n'a pas su traduire ; le serveur
// les fait traduire par lot et fusionne le résultat dans le dictionnaire de
// la langue. Rien n'est jamais écrasé : une phrase déjà traduite est
// ignorée, ce qui rend l'opération répétable sans coût.
// ============================================================

/** Un lot volontairement court : la fonction dispose de 60 s. */
const TAILLE_LOT = 60;

const lireJson = (v: unknown) => (typeof v === "string" ? JSON.parse(v) : v);

async function reglage(db: NonNullable<ReturnType<typeof getDb>>, cle: string) {
  const [ligne] = await db
    .select()
    .from(schema.platformSettings)
    .where(eq(schema.platformSettings.key, cle))
    .limit(1);
  return ligne ?? null;
}

// ============================================================
// GET /api/admin/super/translate?lang=xx
//
// État d'une langue : ce qui est déjà traduit, et ce qui attend de l'être.
// La file d'attente est alimentée par la navigation de tous les visiteurs —
// le panneau ne dépendait auparavant que de l'onglet ouvert, et affichait
// donc une liste partielle sans le dire.
// ============================================================

export async function GET(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  try {
    await requireSuperAdmin();
    const lang = String(req.nextUrl.searchParams.get("lang") ?? "");
    if (!LANGUES_TRADUISIBLES[lang]) {
      return NextResponse.json({ error: "Langue non prise en charge." }, { status: 400 });
    }

    const db = getDb()!;
    const [ligneDico, ligneListe] = await Promise.all([
      reglage(db, CLE_TRADUCTION(lang)),
      reglage(db, CLE_MANQUANTES(lang)),
    ]);

    const dico: Record<string, string> = lireJson(ligneDico?.value) ?? {};
    const brute = lireJson(ligneListe?.value);
    // Ce que le dictionnaire intégré traduit déjà n'attend plus rien.
    const attente: string[] = Array.isArray(brute)
      ? brute.filter((s) => !dico[s] && !connueNativement(lang, s))
      : [];

    return NextResponse.json({
      lang,
      integrees: tailleIntegree(lang),
      total: Object.keys(dico).length,
      enAttente: attente.length,
      phrases: attente,
    });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("translate GET error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }

  try {
    await requireSuperAdmin();
    const body = await req.json();
    const lang = String(body.lang ?? "");
    const nom = LANGUES_TRADUISIBLES[lang];
    if (!nom) return NextResponse.json({ error: "Langue non prise en charge." }, { status: 400 });

    const db = getDb()!;
    const cle = CLE_TRADUCTION(lang);
    const cleAttente = CLE_MANQUANTES(lang);

    const [row, ligneListe] = await Promise.all([
      reglage(db, cle),
      reglage(db, cleAttente),
    ]);

    const dico: Record<string, string> = lireJson(row?.value) ?? {};
    const brutAttente = lireJson(ligneListe?.value);
    const enAttente: string[] = Array.isArray(brutAttente) ? brutAttente : [];

    // Ce que l'onglet vient de relever, PLUS ce que la navigation a déposé au
    // fil du temps. Le panneau ne voyait auparavant que le premier : une page
    // jamais ouverte dans cette langue n'était jamais traduite, alors que la
    // liste affichée donnait l'impression d'être complète.
    const duNavigateur: string[] = Array.isArray(body.strings)
      ? body.strings.filter((s: unknown) => typeof s === "string" && s.trim().length > 1)
      : [];
    const proposees = duNavigateur
      .concat(enAttente)
      .map((s: string) => s.trim())
      .filter((s: string, i: number, tous: string[]) => s.length > 1 && tous.indexOf(s) === i);

    if (!proposees.length) {
      return NextResponse.json({ error: "Aucune phrase à traduire." }, { status: 400 });
    }

    // Ne traduire que l'inconnu : reprendre l'existant coûterait des jetons
    // pour un résultat identique — et risquerait de le dégrader.
    // … ni ce que le dictionnaire intégré traduit déjà, et mieux.
    const aFaire = proposees
      .filter((s) => !dico[s] && !connueNativement(lang, s))
      .slice(0, TAILLE_LOT);
    if (!aFaire.length) {
      return NextResponse.json({ ok: true, traduites: 0, restantes: 0, total: Object.keys(dico).length });
    }

    // Les phrases sont désignées par leur RANG, jamais réécrites par le modèle.
    //
    // Elles servaient auparavant de clés JSON : il suffisait qu'une seule
    // contienne un guillemet pour que la réponse soit un JSON invalide, et le
    // lot entier de 60 phrases était perdu. Constaté en production sur une
    // phrase se terminant par un guillemet — la traduction restait bloquée,
    // sans moyen de passer outre. Un indice numérique n'a rien à échapper.
    const prompt = `Tu traduis l'interface d'une plateforme de formation en ligne, du français vers ${nom}.

Règles :
- Ton neutre et professionnel, vocabulaire de l'e-learning.
- Conserve la ponctuation, les emoji et les symboles (✦, €, %, …).
- Ne traduis PAS les noms propres : AI Darasa, Gemini, OpenAI, Mistral, OpenRouter, Groq, DeepSeek, SCORM, PDF, HTML.
- Un nom de domaine ou une adresse email se recopie tel quel.
- Les libellés courts de boutons restent courts.

Voici les ${aFaire.length} phrases source, dans un tableau JSON :
${JSON.stringify(aFaire)}

Réponds UNIQUEMENT avec un objet JSON dont les CLÉS sont les indices du
tableau écrits en chaîne ("0", "1", … "${aFaire.length - 1}") et les VALEURS
les traductions. N'utilise jamais la phrase française comme clé.`;

    // La plateforme paie : le Super Admin traduit son propre site.
    const traduit = await generateCourseJson<Record<string, string>>({
      orgId: null,
      prompt,
      maxTokens: 4096,
    });

    let ajoutees = 0;
    aFaire.forEach((source, rang) => {
      // Le modèle peut rendre un indice numérique ou textuel selon le
      // fournisseur : les deux sont acceptés plutôt que d'en perdre la moitié.
      const valeur = traduit?.[String(rang)] ?? traduit?.[rang as unknown as string];
      if (typeof valeur === "string" && valeur.trim()) {
        dico[source] = valeur.trim();
        ajoutees += 1;
      }
    });

    if (row) {
      await db
        .update(schema.platformSettings)
        .set({ value: dico, updatedAt: new Date() })
        .where(eq(schema.platformSettings.key, cle));
    } else {
      await db.insert(schema.platformSettings).values({ key: cle, value: dico });
    }

    // La file d'attente est purgée de ce qui vient d'être traduit, et reçoit
    // au passage ce que l'onglet a relevé sans que le serveur l'ait encore vu.
    // Sans cette purge, elle grossirait indéfiniment et le compteur de phrases
    // restantes n'atteindrait jamais zéro.
    const attenteSuivante = enAttente
      .concat(duNavigateur)
      .map((s) => s.trim())
      .filter(
        (s, i, tous) => s.length > 1 && !dico[s] && !connueNativement(lang, s) && tous.indexOf(s) === i
      );

    if (ligneListe) {
      await db
        .update(schema.platformSettings)
        .set({ value: attenteSuivante, updatedAt: new Date() })
        .where(eq(schema.platformSettings.key, cleAttente));
    } else if (attenteSuivante.length) {
      await db
        .insert(schema.platformSettings)
        .values({ key: cleAttente, value: attenteSuivante });
    }

    return NextResponse.json({
      ok: true,
      traduites: ajoutees,
      restantes: attenteSuivante.length,
      total: Object.keys(dico).length,
    });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("translate POST error:", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Traduction impossible." },
      { status: 500 }
    );
  }
}
