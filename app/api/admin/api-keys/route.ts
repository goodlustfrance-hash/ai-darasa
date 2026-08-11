import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, audit, requireProAdmin } from "@/lib/auth";
import { encryptSecret, previewKey } from "@/lib/crypto";
import { DEFAULT_MODELS, PROVIDER_LABELS, type Provider } from "@/lib/ai/providers";
import { fournisseursDisponibles } from "@/lib/ai-parsers/generate-json";
import { contexteDeGeneration } from "@/lib/ai-parsers/org-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// Gestion des clés API.
//
// scope = "platform" (Super Admin) ou "organization" (Admin PRO).
// Les clés sont chiffrées (AES-256-GCM) avant insertion et ne sont
// JAMAIS renvoyées en clair — seul un aperçu masqué est exposé.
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
const EXTRA_PROVIDERS = ["elevenlabs", "kie", "replicate"];
const ALL_PROVIDERS = [...PROVIDERS, ...EXTRA_PROVIDERS];

export async function GET(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    const me = await requireProAdmin();
    const scope = req.nextUrl.searchParams.get("scope") === "platform" ? "platform" : "organization";

    if (scope === "platform" && me.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Réservé au Super Admin." }, { status: 403 });
    }

    // Quelles clés seront RÉELLEMENT utilisées, et dans quel ordre ? La
    // réponse doit venir du MÊME calcul que le générateur, sinon le panneau
    // annonce une chose et la génération en fait une autre.
    const contexte = await contexteDeGeneration();
    let ordre: string[] = [];
    try {
      ordre = await fournisseursDisponibles(contexte.orgId);
    } catch (e) {
      console.error("api-keys: ordre des fournisseurs indisponible", e);
    }

    if (scope === "organization" && !me.orgId) {
      return NextResponse.json({
        scope,
        keys: [],
        catalog: catalog(),
        generation_order: ordre,
        generation_scope: contexte.libelle,
      });
    }

    const rows = await db
      .select()
      .from(schema.apiKeys)
      .where(
        scope === "platform"
          ? isNull(schema.apiKeys.orgId)
          : eq(schema.apiKeys.orgId, me.orgId!)
      );

    return NextResponse.json({
      scope,
      catalog: catalog(),
      generation_order: ordre,
      generation_scope: contexte.libelle,
      keys: rows.map((k) => ({
        provider: k.provider,
        preview: k.keyPreview,
        model: k.model,
        is_active: k.isActive,
        created_at: k.createdAt,
      })),
    });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("api-keys GET error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    const me = await requireProAdmin();
    const body = await req.json();
    const provider = String(body.provider ?? "");
    const apiKey = String(body.api_key ?? "").trim();
    const model = String(body.model ?? "").trim() || null;
    const scope = body.scope === "platform" ? "platform" : "organization";

    if (!ALL_PROVIDERS.includes(provider)) {
      return NextResponse.json({ error: "Fournisseur inconnu." }, { status: 400 });
    }
    if (scope === "platform" && me.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Réservé au Super Admin." }, { status: 403 });
    }
    if (
      scope === "organization" &&
      me.role === "PRO_ADMIN" &&
      !me.permissions.includes("apikeys:write")
    ) {
      return NextResponse.json(
        { error: "Le Super Admin ne vous a pas accordé la gestion des clés API." },
        { status: 403 }
      );
    }

    const orgId = scope === "platform" ? null : me.orgId;
    if (scope === "organization" && !orgId) {
      return NextResponse.json({ error: "Aucune organisation associée." }, { status: 400 });
    }

    // Clé vide = suppression
    if (!apiKey) {
      await db
        .delete(schema.apiKeys)
        .where(
          and(
            orgId ? eq(schema.apiKeys.orgId, orgId) : isNull(schema.apiKeys.orgId),
            eq(schema.apiKeys.provider, provider)
          )
        );
      await audit(me.id, "apikey.deleted", "api_key", provider, { scope });
      return NextResponse.json({ ok: true, deleted: true });
    }

    const encrypted = encryptSecret(apiKey);
    const preview = previewKey(apiKey);

    const existing = await db
      .select({ id: schema.apiKeys.id })
      .from(schema.apiKeys)
      .where(
        and(
          orgId ? eq(schema.apiKeys.orgId, orgId) : isNull(schema.apiKeys.orgId),
          eq(schema.apiKeys.provider, provider)
        )
      )
      .limit(1);

    if (existing[0]) {
      await db
        .update(schema.apiKeys)
        .set({ encryptedKey: encrypted, keyPreview: preview, model, isActive: true })
        .where(eq(schema.apiKeys.id, existing[0].id));
    } else {
      await db.insert(schema.apiKeys).values({
        orgId,
        provider,
        encryptedKey: encrypted,
        keyPreview: preview,
        model,
        createdBy: me.id,
      });
    }

    await audit(me.id, "apikey.updated", "api_key", provider, { scope });
    return NextResponse.json({ ok: true, preview });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("api-keys POST error:", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Erreur serveur." },
      { status: 500 }
    );
  }
}

// ============================================================
// PATCH /api/admin/api-keys — change le MODÈLE, sans toucher à la clé.
//
// L'enregistrement exigeait une clé : la laisser vide valait suppression.
// Changer de modèle imposait donc de retrouver la clé d'origine et de la
// ressaisir en entier — or elle n'est jamais réaffichée, par construction.
// ============================================================

export async function PATCH(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    const me = await requireProAdmin();
    const body = await req.json();
    const provider = String(body.provider ?? "");
    const model = String(body.model ?? "").trim() || null;
    const scope = body.scope === "platform" ? "platform" : "organization";

    if (!ALL_PROVIDERS.includes(provider)) {
      return NextResponse.json({ error: "Fournisseur inconnu." }, { status: 400 });
    }
    if (scope === "platform" && me.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Réservé au Super Admin." }, { status: 403 });
    }
    if (
      scope === "organization" &&
      me.role === "PRO_ADMIN" &&
      !me.permissions.includes("apikeys:write")
    ) {
      return NextResponse.json(
        { error: "Le Super Admin ne vous a pas accordé la gestion des clés API." },
        { status: 403 }
      );
    }

    const orgId = scope === "platform" ? null : me.orgId;
    if (scope === "organization" && !orgId) {
      return NextResponse.json({ error: "Aucune organisation associée." }, { status: 400 });
    }

    const [existing] = await db
      .select({ id: schema.apiKeys.id })
      .from(schema.apiKeys)
      .where(
        and(
          orgId ? eq(schema.apiKeys.orgId, orgId) : isNull(schema.apiKeys.orgId),
          eq(schema.apiKeys.provider, provider)
        )
      )
      .limit(1);

    if (!existing) {
      return NextResponse.json(
        { error: "Enregistrez d'abord une clé pour ce fournisseur." },
        { status: 404 }
      );
    }

    await db.update(schema.apiKeys).set({ model }).where(eq(schema.apiKeys.id, existing.id));
    await audit(me.id, "apikey.model", "api_key", provider, { scope, model });

    return NextResponse.json({ ok: true, model });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("api-keys PATCH error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}

function catalog() {
  return [
    {
      provider: "anthropic",
      label: PROVIDER_LABELS.anthropic,
      purpose: "Génération de cours — qualité rédactionnelle maximale",
      default_model: DEFAULT_MODELS.anthropic,
      console: "https://console.anthropic.com/settings/keys",
    },
    {
      provider: "openai",
      label: PROVIDER_LABELS.openai,
      purpose: "Génération de cours — GPT-4o",
      default_model: DEFAULT_MODELS.openai,
      console: "https://platform.openai.com/api-keys",
    },
    {
      provider: "gemini",
      label: PROVIDER_LABELS.gemini,
      purpose: "Génération de cours — offre gratuite généreuse",
      default_model: DEFAULT_MODELS.gemini,
      console: "https://aistudio.google.com/apikey",
    },
    {
      provider: "openrouter",
      label: PROVIDER_LABELS.openrouter,
      purpose:
        "Une seule clé pour des centaines de modèles (Claude, GPT, Llama, Mistral…). Le modèle s'écrit « fournisseur/modèle » — copiez l'identifiant exact depuis le catalogue OpenRouter, il ne s'invente pas.",
      default_model: DEFAULT_MODELS.openrouter,
      console: "https://openrouter.ai/keys",
      model_examples: [
        "openai/gpt-4o-mini",
        "anthropic/claude-3.5-haiku",
        "google/gemini-flash-1.5",
        "mistralai/mistral-small",
        "meta-llama/llama-3.3-70b-instruct",
      ],
      models_url: "https://openrouter.ai/models",
    },
    {
      provider: "groq",
      label: PROVIDER_LABELS.groq,
      purpose: "Génération de cours — Llama 3.3 70B, inférence ultra-rapide, gratuit",
      default_model: DEFAULT_MODELS.groq,
      console: "https://console.groq.com/keys",
    },
    {
      provider: "mistral",
      label: PROVIDER_LABELS.mistral,
      purpose:
        "Génération de cours. Préférez un modèle « small » : les gros modèles dépassent souvent la limite de 60 s d'une leçon.",
      default_model: DEFAULT_MODELS.mistral,
      console: "https://console.mistral.ai/api-keys/",
      model_examples: ["mistral-small-latest", "open-mistral-nemo", "mistral-large-latest"],
      models_url: "https://docs.mistral.ai/getting-started/models/models_overview/",
    },
    {
      provider: "deepseek",
      label: PROVIDER_LABELS.deepseek,
      purpose: "Génération de cours — très performant et peu coûteux",
      default_model: DEFAULT_MODELS.deepseek,
      console: "https://platform.deepseek.com/api_keys",
    },
    {
      provider: "elevenlabs",
      label: "ElevenLabs",
      purpose: "Voix off ultra-réalistes (sinon Edge-TTS gratuit)",
      default_model: "",
      console: "https://elevenlabs.io/app/settings/api-keys",
    },
    {
      provider: "replicate",
      label: "Replicate",
      purpose: "Génération d'images et de vidéos premium",
      default_model: "",
      console: "https://replicate.com/account/api-tokens",
    },
    {
      provider: "kie",
      label: "kie.ai",
      purpose: "Images et vidéos IA premium (Flux, Veo)",
      default_model: "",
      console: "https://kie.ai/api-key",
    },
  ];
}
