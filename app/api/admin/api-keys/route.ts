import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, audit, requireProAdmin } from "@/lib/auth";
import { encryptSecret, previewKey } from "@/lib/crypto";
import {
  FOURNISSEURS,
  MODALITES,
  type Modalite,
  estFournisseurConnu,
  estOperationnel,
  validerFormatCle,
} from "@/lib/ai/catalogue";
import { itineraire } from "@/lib/ai/router";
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

/**
 * Le catalogue fait foi : ajouter un fournisseur là-bas suffit à le rendre
 * saisissable, testable et routable ici. Les trois listes en dur qui
 * coexistaient finissaient toujours par diverger.
 */
function catalog() {
  return FOURNISSEURS.map((f) => ({
    provider: f.id,
    label: f.label,
    purpose: f.purpose,
    console: f.console,
    // Le champ « modèle » ne vaut que pour les fournisseurs qui en acceptent
    // un : proposer un modèle à HeyGen n'aurait aucun sens.
    default_model: MODALITES.map((m) => f.aptitudes[m]?.modeleDefaut).find(Boolean) ?? "",
    modeles_par_modalite: Object.fromEntries(
      MODALITES.filter((m) => f.aptitudes[m]).map((m) => [m, f.aptitudes[m]!.modeleDefaut])
    ),
    modalites: MODALITES.filter((m) => f.aptitudes[m]),
    modalites_operationnelles: MODALITES.filter((m) => f.aptitudes[m] && estOperationnel(f.id, m)),
    modele_libre: Boolean(f.modeleLibre),
    format_attendu: f.formatCle?.attendu ?? null,
    model_examples: f.model_examples,
    models_url: f.models_url,
  }));
}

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
    let routage: Awaited<ReturnType<typeof itineraire>> | null = null;
    try {
      routage = await itineraire(contexte.orgId);
    } catch (e) {
      console.error("api-keys: itinéraire indisponible", e);
    }
    // `generation_order` reste rendu pour ne pas casser l'affichage existant :
    // c'est la file du texte, la seule que le panneau montrait jusqu'ici.
    const ordre = routage?.texte ?? [];

    if (scope === "organization" && !me.orgId) {
      return NextResponse.json({
        scope,
        keys: [],
        catalog: catalog(),
        generation_order: ordre,
        routage,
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
      routage,
      generation_scope: contexte.libelle,
      keys: rows.map((k) => ({
        provider: k.provider,
        preview: k.keyPreview,
        model: k.model,
        is_active: k.isActive,
        is_primary: k.isPrimary,
        priority: k.priority,
        modality_ranks: k.modalityRanks ?? null,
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

    if (!estFournisseurConnu(provider)) {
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

    // Une clé tronquée au copier-coller ne se découvrait qu'à la première
    // génération, plusieurs minutes plus tard, sur un message venu du
    // fournisseur. Le contrôle de forme la refuse tout de suite.
    const defautDeForme = validerFormatCle(provider, apiKey);
    if (defautDeForme) {
      return NextResponse.json({ error: defautDeForme }, { status: 400 });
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
// PATCH /api/admin/api-keys — change le MODÈLE ou désigne la clé
// PRINCIPALE, sans toucher au secret.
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
    const scope = body.scope === "platform" ? "platform" : "organization";
    // `model` absent = on ne touche pas au modèle ; chaîne vide = on le
    // remet au défaut. Les deux cas ne se confondent pas.
    const changeModele = body.model !== undefined;
    const model = changeModele ? String(body.model ?? "").trim() || null : null;
    const principale = body.is_primary === true;

    // Rangs par modalité : { "texte": 1, "image": 2 }. Un rang à 0 ou absent
    // rend la décision au routeur. Les valeurs sont bornées — un rang négatif
    // ou fantaisiste fausserait le tri sans que personne ne comprenne pourquoi.
    const changeRangs = body.modality_ranks !== undefined;
    let rangs: Record<string, number> | null = null;
    if (changeRangs && body.modality_ranks && typeof body.modality_ranks === "object") {
      const propres: Record<string, number> = {};
      for (const [m, v] of Object.entries(body.modality_ranks as Record<string, unknown>)) {
        if (!MODALITES.includes(m as Modalite)) continue;
        const n = Math.trunc(Number(v));
        if (Number.isFinite(n) && n >= 1 && n <= 20) propres[m] = n;
      }
      rangs = Object.keys(propres).length ? propres : null;
    }

    if (!estFournisseurConnu(provider)) {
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

    // Une seule clé principale par portefeuille : désigner celle-ci démarque
    // les autres. Deux « principales » ne voudraient rien dire pour le
    // routeur, qui n'a qu'une première place à donner.
    if (principale) {
      await db
        .update(schema.apiKeys)
        .set({ isPrimary: false })
        .where(orgId ? eq(schema.apiKeys.orgId, orgId) : isNull(schema.apiKeys.orgId));
    }

    await db
      .update(schema.apiKeys)
      .set({
        ...(changeModele ? { model } : {}),
        ...(body.is_primary !== undefined ? { isPrimary: principale } : {}),
        ...(changeRangs ? { modalityRanks: rangs } : {}),
      })
      .where(eq(schema.apiKeys.id, existing.id));

    await audit(me.id, "apikey.model", "api_key", provider, {
      scope,
      ...(changeModele ? { model } : {}),
      ...(body.is_primary !== undefined ? { principale } : {}),
      ...(changeRangs ? { rangs } : {}),
    });

    return NextResponse.json({ ok: true, model, is_primary: principale, modality_ranks: rangs });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("api-keys PATCH error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}

