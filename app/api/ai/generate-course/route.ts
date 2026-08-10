import { NextRequest } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { ingestSource } from "@/lib/ai-parsers/ingest";
import {
  generateCourseFromContent,
  type GenerationOptions,
} from "@/lib/ai-parsers/gemini";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { decryptSecret } from "@/lib/crypto";

export const runtime = "nodejs";
// 60 s max : compatible avec le plan Hobby étendu par le streaming SSE (30 s)
// et le plan Pro (60 s avec maxDuration).
export const maxDuration = 60;

// ============================================================
// POST /api/ai/generate-course  — réponse SSE pour éviter le
// FUNCTION_INVOCATION_TIMEOUT sur Vercel.
//
// Format de la réponse (text/event-stream) :
//   data: {"status":"generating"}\n\n   (heartbeat toutes les 5 s)
//   data: {"done":true,"course":{...},"demo":false}\n\n  (résultat)
//   data: {"done":true,"error":"..."}\n\n               (erreur)
// ============================================================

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

  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj: Record<string, unknown>) =>
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));

      // ── Heartbeat : garde la connexion Vercel vivante ──────────────────────
      const heartbeat = setInterval(() => {
        try { send({ status: "generating" }); } catch {}
      }, 5_000);

      try {
        let sourceContent = "";
        const options: GenerationOptions = {};
        const contentType = req.headers.get("content-type") ?? "";

        if (contentType.includes("multipart/form-data")) {
          const form = await req.formData();
          const file = form.get("file");
          if (!(file instanceof File)) {
            send({ done: true, error: "Fichier manquant" });
            return;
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
            send({ done: true, error: "Type de source invalide" });
            return;
          }
          sourceContent = await ingestSource({ kind, text: body.text, url: body.url });
          if (typeof body.instructions === "string") options.instructions = body.instructions;
          if (Array.isArray(body.media)) options.media = body.media;
          if (typeof body.api_key === "string" && body.api_key) options.apiKey = body.api_key;
          if (typeof body.model === "string" && body.model) options.model = body.model;
        }

        if (sourceContent.trim().length < 20) {
          send({ done: true, error: "Contenu source trop court ou illisible" });
          return;
        }

        // Fallback : clé Gemini plateforme stockée chiffrée en base
        if (!options.apiKey && !process.env.GEMINI_API_KEY) {
          const platformKey = await getPlatformGeminiKey();
          if (platformKey) options.apiKey = platformKey;
        }

        const course = await generateCourseFromContent(sourceContent, options);
        const demo = !options.apiKey && !process.env.GEMINI_API_KEY;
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
