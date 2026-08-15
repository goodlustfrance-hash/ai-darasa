import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { ingestSource } from "@/lib/ai-parsers/ingest";
import {
  generateCourseFromContent,
  type GenerationOptions,
} from "@/lib/ai-parsers/gemini";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { decryptSecret } from "@/lib/crypto";
import { AuthError, requireProAdmin } from "@/lib/auth";

export const runtime = "nodejs";
export const maxDuration = 60;

async function getPlatformGeminiKey(): Promise<string | null> {
  if (!isDbConfigured()) return null;
  try {
    const db = getDb()!;
    const rows = await db
      .select({ encryptedKey: schema.apiKeys.encryptedKey })
      .from(schema.apiKeys)
      .where(
        and(
          isNull(schema.apiKeys.orgId),
          eq(schema.apiKeys.provider, "gemini"),
          eq(schema.apiKeys.isActive, true)
        )
      )
      .limit(1);
    if (!rows[0]?.encryptedKey) return null;
    return decryptSecret(rows[0].encryptedKey);
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  try {
    // Cette route consomme la clé Gemini DE LA PLATEFORME. Sans contrôle,
    // n'importe qui sur Internet pouvait la faire travailler à vos frais :
    // aucune session n'était exigée, alors que toutes les autres routes de
    // génération en demandent une. Une facture d'API n'est pas un incident
    // que l'on remarque le jour même.
    await requireProAdmin();

    let sourceContent = "";
    const options: GenerationOptions = {};
    const contentType = req.headers.get("content-type") ?? "";

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json({ error: "Fichier manquant" }, { status: 400 });
      }
      const buffer = Buffer.from(await file.arrayBuffer());
      const isPdf =
        file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
      sourceContent = await ingestSource({ kind: isPdf ? "pdf" : "docx", buffer });
      const instructions = form.get("instructions");
      if (typeof instructions === "string") options.instructions = instructions;
      const media = form.get("media");
      if (typeof media === "string") { try { options.media = JSON.parse(media); } catch {} }
      const apiKey = form.get("api_key");
      if (typeof apiKey === "string" && apiKey) options.apiKey = apiKey;
      const model = form.get("model");
      if (typeof model === "string" && model) options.model = model;
    } else {
      const body = await req.json();
      const kind = body.kind as "text" | "url" | "video";
      if (!["text", "url", "video"].includes(kind)) {
        return NextResponse.json({ error: "Type de source invalide" }, { status: 400 });
      }
      sourceContent = await ingestSource({ kind, text: body.text, url: body.url });
      if (typeof body.instructions === "string") options.instructions = body.instructions;
      if (Array.isArray(body.media)) options.media = body.media;
      if (typeof body.model === "string" && body.model) options.model = body.model;
    }

    if (sourceContent.trim().length < 20) {
      return NextResponse.json({ error: "Contenu source trop court ou illisible" }, { status: 400 });
    }

    if (!options.apiKey && !process.env.GEMINI_API_KEY) {
      const platformKey = await getPlatformGeminiKey();
      if (platformKey) options.apiKey = platformKey;
    }

    const course = await generateCourseFromContent(sourceContent, options);
    const demo = !options.apiKey && !process.env.GEMINI_API_KEY;

    return NextResponse.json({ course, demo });
  } catch (e) {
    if (e instanceof AuthError) {
      return NextResponse.json({ error: e.message }, { status: 401 });
    }
    const message = e instanceof Error ? e.message : "Erreur de génération";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
