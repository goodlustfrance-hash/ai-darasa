import { NextRequest, NextResponse } from "next/server";
import { ingestSource } from "@/lib/ai-parsers/ingest";
import {
  generateCourseFromContent,
  type GenerationOptions,
} from "@/lib/ai-parsers/gemini";

export const runtime = "nodejs";
// 60 s max : compatible avec le plan gratuit (Hobby) de Vercel
export const maxDuration = 60;

// ============================================================
// POST /api/ai/generate-course
// - JSON  : { kind: "text" | "url" | "video", text?, url? }
// - Form  : file=<PDF|DOCX>
// Ingestion multi-sources → Gemini 1.5 Pro → cours structuré
// ============================================================

export async function POST(req: NextRequest) {
  try {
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
      sourceContent = await ingestSource({
        kind: isPdf ? "pdf" : "docx",
        buffer,
      });
      const instructions = form.get("instructions");
      if (typeof instructions === "string") options.instructions = instructions;
      const media = form.get("media");
      if (typeof media === "string") {
        try {
          options.media = JSON.parse(media);
        } catch {}
      }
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
      sourceContent = await ingestSource({
        kind,
        text: body.text,
        url: body.url,
      });
      if (typeof body.instructions === "string") options.instructions = body.instructions;
      if (Array.isArray(body.media)) options.media = body.media;
      if (typeof body.api_key === "string" && body.api_key) options.apiKey = body.api_key;
      if (typeof body.model === "string" && body.model) options.model = body.model;
    }

    if (sourceContent.trim().length < 20) {
      return NextResponse.json(
        { error: "Contenu source trop court ou illisible" },
        { status: 400 }
      );
    }

    const course = await generateCourseFromContent(sourceContent, options);
    // `demo: true` signale à l'UI qu'aucune clé Gemini n'est disponible
    return NextResponse.json({
      course,
      demo: !options.apiKey && !process.env.GEMINI_API_KEY,
    });
  } catch (e) {
    console.error("generate-course error:", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Erreur de génération" },
      { status: 500 }
    );
  }
}
