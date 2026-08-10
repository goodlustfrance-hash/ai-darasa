import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { ingestSource } from "@/lib/ai-parsers/ingest";
import {
  generateCourseFromContent,
  type GenerationOptions,
} from "@/lib/ai-parsers/gemini";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { decryptSecret } from "@/lib/crypto";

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
  const encoder = new TextEncoder();

  // ── Lire le body de la requête AVANT de créer le stream ──────────────────
  // (req.json() / req.formData() ne fonctionnent pas de façon fiable
  // à l'intérieur du callback start() d'un ReadableStream en Next.js)
  let sourceContent = "";
  let options: GenerationOptions = {};
  let parseError: string | null = null;

  try {
    const contentType = req.headers.get("content-type") ?? "";

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File)) {
        parseError = "Fichier manquant";
      } else {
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
      }
    } else {
      const body = await req.json();
      const kind = body.kind as "text" | "url" | "video";
      if (!["text", "url", "video"].includes(kind)) {
        parseError = "Type de source invalide";
      } else {
        sourceContent = await ingestSource({ kind, text: body.text, url: body.url });
        if (typeof body.instructions === "string") options.instructions = body.instructions;
        if (Array.isArray(body.media)) options.media = body.media;
        if (typeof body.api_key === "string" && body.api_key) options.apiKey = body.api_key;
        if (typeof body.model === "string" && body.model) options.model = body.model;
      }
    }
  } catch (e) {
    parseError = e instanceof Error ? e.message : "Requête invalide";
  }

  // Erreur de parsing → réponse JSON classique (pas de stream nécessaire)
  if (parseError) {
    return NextResponse.json({ error: parseError }, { status: 400 });
  }

  // ── Créer le stream SSE avec les données déjà parsées ────────────────────
  const capturedContent = sourceContent;
  const capturedOptions = options;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj: Record<string, unknown>) =>
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));

      const heartbeat = setInterval(() => {
        try { send({ status: "generating" }); } catch {}
      }, 5_000);

      try {
        if (capturedContent.trim().length < 20) {
          send({ done: true, error: "Contenu source trop court ou illisible" });
          return;
        }

        if (!capturedOptions.apiKey && !process.env.GEMINI_API_KEY) {
          const platformKey = await getPlatformGeminiKey();
          if (platformKey) capturedOptions.apiKey = platformKey;
        }

        // Sur Vercel Hobby la limite est 10 s — on coupe à 8,5 s pour avoir
        // le temps d'envoyer un message d'erreur propre au client.
        const TIMEOUT_MS = Number(process.env.GENERATION_TIMEOUT_MS ?? 8_500);
        const coursePromise = generateCourseFromContent(capturedContent, capturedOptions);
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(
            () => reject(new Error(
              "Délai dépassé. Sur Vercel Hobby la limite est 10 s : passez sur un plan Pro ou ajoutez GENERATION_TIMEOUT_MS=55000 dans vos variables d'environnement Vercel Pro."
            )),
            TIMEOUT_MS
          )
        );
        const course = await Promise.race([coursePromise, timeoutPromise]);
        const demo = !capturedOptions.apiKey && !process.env.GEMINI_API_KEY;
        send({ done: true, course, demo });
      } catch (e) {
        send({ done: true, error: e instanceof Error ? e.message : "Erreur de génération" });
      } finally {
        clearInterval(heartbeat);
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
