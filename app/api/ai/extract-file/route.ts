import { NextRequest, NextResponse } from "next/server";
import { ingestSource } from "@/lib/ai-parsers/ingest";

export const runtime = "nodejs";
export const maxDuration = 60;

// Extraction du texte d'un PDF/DOCX uniquement (rapide, 1 à 3 s).
// La génération du cours passe ensuite par le même pipeline découpé
// que les autres sources : /api/ai/course-outline puis /api/ai/course-lesson.

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Fichier manquant" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const isPdf =
      file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");

    const text = await ingestSource({ kind: isPdf ? "pdf" : "docx", buffer });

    if (text.trim().length < 20) {
      return NextResponse.json(
        { error: "Impossible d'extraire du texte de ce fichier (document scanné ou vide ?)" },
        { status: 400 }
      );
    }

    return NextResponse.json({ text });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Erreur de lecture du fichier";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
