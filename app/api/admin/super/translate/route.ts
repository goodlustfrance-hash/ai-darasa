import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, requireSuperAdmin } from "@/lib/auth";
import { generateCourseJson } from "@/lib/ai-parsers/generate-json";
import { CLE_TRADUCTION, LANGUES_TRADUISIBLES } from "@/lib/ui-translations-key";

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

    const proposees: string[] = Array.isArray(body.strings)
      ? body.strings.filter((s: unknown) => typeof s === "string" && s.trim().length > 1)
      : [];
    if (!proposees.length) {
      return NextResponse.json({ error: "Aucune phrase à traduire." }, { status: 400 });
    }

    const db = getDb()!;
    const cle = CLE_TRADUCTION(lang);

    const [row] = await db
      .select()
      .from(schema.platformSettings)
      .where(eq(schema.platformSettings.key, cle))
      .limit(1);

    const brut = row ? row.value : null;
    const dico: Record<string, string> =
      (typeof brut === "string" ? JSON.parse(brut) : brut) ?? {};

    // Ne traduire que l'inconnu : reprendre l'existant coûterait des jetons
    // pour un résultat identique — et risquerait de le dégrader.
    const aFaire = proposees.filter((s) => !dico[s]).slice(0, TAILLE_LOT);
    if (!aFaire.length) {
      return NextResponse.json({ ok: true, traduites: 0, restantes: 0, total: Object.keys(dico).length });
    }

    const prompt = `Tu traduis l'interface d'une plateforme de formation en ligne, du français vers ${nom}.

Règles :
- Traduis chaque valeur, garde les clés EXACTEMENT identiques.
- Ton neutre et professionnel, vocabulaire de l'e-learning.
- Conserve la ponctuation, les emoji et les symboles (✦, €, %, …).
- Ne traduis PAS les noms propres : AI Darasa, Gemini, OpenAI, Mistral, OpenRouter, Groq, DeepSeek, SCORM, PDF, HTML.
- Les libellés courts de boutons restent courts.

Réponds UNIQUEMENT avec un objet JSON { "phrase française": "traduction" } contenant les ${aFaire.length} entrées.

${JSON.stringify(Object.fromEntries(aFaire.map((s) => [s, ""])), null, 0)}`;

    // La plateforme paie : le Super Admin traduit son propre site.
    const traduit = await generateCourseJson<Record<string, string>>({
      orgId: null,
      prompt,
      maxTokens: 4096,
    });

    let ajoutees = 0;
    for (const source of aFaire) {
      const valeur = traduit?.[source];
      if (typeof valeur === "string" && valeur.trim()) {
        dico[source] = valeur.trim();
        ajoutees += 1;
      }
    }

    if (row) {
      await db
        .update(schema.platformSettings)
        .set({ value: dico, updatedAt: new Date() })
        .where(eq(schema.platformSettings.key, cle));
    } else {
      await db.insert(schema.platformSettings).values({ key: cle, value: dico });
    }

    const restantes = proposees.filter((s) => !dico[s]).length;
    return NextResponse.json({
      ok: true,
      traduites: ajoutees,
      restantes,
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
