import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, requireProAdmin } from "@/lib/auth";
import { decryptSecret } from "@/lib/crypto";
import {
  DEFAULT_MODELS,
  generateText,
  parseJsonResponse,
  type Provider,
} from "@/lib/ai/providers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// ============================================================
// POST /api/admin/api-keys/test
//
// Essaie POUR DE BON la clé enregistrée et le modèle configuré : une
// génération minuscule, avec le code qui sert aux vraies générations.
//
// Le seul contrôle existant réclamait la clé en clair et ne connaissait que
// Gemini — inutilisable pour une clé déjà en base, qui ne redescend jamais.
// On découvrait donc qu'un modèle n'existait pas au bout d'un cours entier.
// ============================================================

const PROVIDERS: Provider[] = [
  "anthropic",
  "openai",
  "gemini",
  "openrouter",
  "groq",
  "mistral",
  "deepseek",
];

export async function POST(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    const me = await requireProAdmin();
    const body = await req.json();
    const provider = String(body.provider ?? "") as Provider;
    const scope = body.scope === "platform" ? "platform" : "organization";

    if (!PROVIDERS.includes(provider)) {
      return NextResponse.json(
        { error: "Ce fournisseur ne génère pas de texte." },
        { status: 400 }
      );
    }
    if (scope === "platform" && me.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Réservé au Super Admin." }, { status: 403 });
    }

    const orgId = scope === "platform" ? null : me.orgId;
    if (scope === "organization" && !orgId) {
      return NextResponse.json({ error: "Aucune organisation associée." }, { status: 400 });
    }

    const [ligne] = await db
      .select()
      .from(schema.apiKeys)
      .where(
        and(
          orgId ? eq(schema.apiKeys.orgId, orgId) : isNull(schema.apiKeys.orgId),
          eq(schema.apiKeys.provider, provider)
        )
      )
      .limit(1);

    if (!ligne) {
      return NextResponse.json(
        { error: "Aucune clé enregistrée pour ce fournisseur." },
        { status: 404 }
      );
    }

    let apiKey: string;
    try {
      apiKey = decryptSecret(ligne.encryptedKey);
    } catch {
      return NextResponse.json({
        ok: false,
        error:
          "Clé indéchiffrable — la variable ENCRYPTION_KEY a changé depuis son enregistrement. Ressaisissez la clé.",
      });
    }

    // Le modèle envoyé prime : on veut pouvoir essayer un identifiant AVANT
    // de l'enregistrer, plutôt que de le découvrir invalide en génération.
    const model = String(body.model ?? "").trim() || ligne.model || DEFAULT_MODELS[provider];
    const debut = Date.now();

    try {
      const brut = await generateText(
        { provider, apiKey, model, source: "platform" },
        {
          system: "Tu réponds uniquement par un objet JSON, sans aucun commentaire.",
          prompt: 'Réponds exactement ceci : {"ok": true}',
          maxTokens: 200,
        }
      );
      // La réponse doit être exploitable : un modèle qui bavarde au lieu de
      // rendre du JSON produira des cours illisibles.
      let jsonLisible = true;
      try {
        parseJsonResponse(brut);
      } catch {
        jsonLisible = false;
      }

      return NextResponse.json({
        ok: true,
        model,
        json: jsonLisible,
        duree_ms: Date.now() - debut,
        apercu: brut.slice(0, 120),
      });
    } catch (e) {
      return NextResponse.json({
        ok: false,
        model,
        error: e instanceof Error ? e.message.slice(0, 300) : "Échec inconnu.",
      });
    }
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("api-keys/test error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}
