import { NextRequest, NextResponse } from "next/server";
import { ingestSource } from "@/lib/ai-parsers/ingest";
import { AuthError, requireProAdmin } from "@/lib/auth";

export const runtime = "nodejs";
export const maxDuration = 60;

// Extraction du TEXTE d'une ressource, sans appel à l'IA (1 à 3 s).
//   • multipart/form-data → PDF ou DOCX
//   • application/json    → { kind: "url" | "video" | "text", url?, text? }
//
// Le Builder appelle cette route une fois par ressource, puis concatène
// le tout avant de lancer /api/ai/course-outline. C'est ce qui permet de
// combiner plusieurs sources dans un même cours.

export async function POST(req: NextRequest) {
  try {
    // Aucune session n'était exigée. Or cette route accepte un fichier
    // arbitraire à analyser et va CHERCHER une URL fournie par l'appelant :
    // ouverte à tous, elle offrait à la fois un service de conversion gratuit
    // et un relais pour sonder des adresses depuis le serveur.
    await requireProAdmin();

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

      const text = await ingestSource({ kind: isPdf ? "pdf" : "docx", buffer });

      if (text.trim().length < 20) {
        return NextResponse.json(
          { error: `« ${file.name} » ne contient pas de texte exploitable (document scanné ou vide ?)` },
          { status: 400 }
        );
      }
      return NextResponse.json({ text });
    }

    const body = await req.json();
    const kind = body.kind as "url" | "video" | "text";

    if (kind === "text") {
      const text = String(body.text ?? "");
      if (text.trim().length < 20) {
        return NextResponse.json({ error: "Texte trop court" }, { status: 400 });
      }
      return NextResponse.json({ text });
    }

    if (!["url", "video"].includes(kind)) {
      return NextResponse.json({ error: "Type de source invalide" }, { status: 400 });
    }

    const text = await ingestSource({ kind, url: String(body.url ?? "") });

    if (text.trim().length < 20) {
      return NextResponse.json(
        { error: `Rien d'exploitable n'a pu être lu depuis ${body.url}` },
        { status: 400 }
      );
    }
    return NextResponse.json({ text });
  } catch (e) {
    if (e instanceof AuthError) {
      return NextResponse.json({ error: e.message }, { status: 401 });
    }
    const message = e instanceof Error ? e.message : "Erreur de lecture de la ressource";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
