import { NextRequest, NextResponse } from "next/server";
import { ingestSource } from "@/lib/ai-parsers/ingest";
import { imagesDuDocument } from "@/lib/ai-parsers/images-document";
import { AuthError, requireProAdmin } from "@/lib/auth";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { purgerBrouillons } from "@/lib/db/menage-medias";

export const runtime = "nodejs";
export const maxDuration = 60;

// Extraction du TEXTE d'une ressource, sans appel à l'IA (1 à 3 s).
//   • multipart/form-data → PDF ou DOCX
//   • application/json    → { kind: "url" | "video" | "text", url?, text? }
//
// Le Builder appelle cette route une fois par ressource, puis concatène
// le tout avant de lancer /api/ai/course-outline. C'est ce qui permet de
// combiner plusieurs sources dans un même cours.

/**
 * Range les images d'un support et renvoie leurs adresses.
 *
 * Un échec ici ne doit jamais faire échouer l'import : le texte porte
 * l'essentiel du cours, les images en sont l'accompagnement.
 */
async function enregistrerImages(
  buffer: Buffer,
  estPdf: boolean,
  nomSource: string,
  orgId: string | null,
  auteur: string
): Promise<{ url: string; label: string }[]> {
  if (!isDbConfigured()) return [];
  try {
    // Avant d'en ajouter : on retire les images des essais abandonnés de ce
    // formateur. Sans cela, chaque génération tentée puis non enregistrée
    // laisserait son lot en base, définitivement.
    try {
      await purgerBrouillons(auteur);
    } catch (err) {
      console.error("purge des brouillons:", err);
    }

    const extraites = await imagesDuDocument(buffer, estPdf);
    if (!extraites.length) return [];

    const db = getDb()!;
    const sortie: { url: string; label: string }[] = [];
    const base = nomSource.replace(/\.[^.]+$/, "");

    for (const img of extraites) {
      const id = crypto.randomUUID();
      await db.insert(schema.media).values({
        id,
        orgId,
        name: `${base} — ${img.nom}`,
        mime: img.mime,
        size: img.donnees.length,
        data: img.donnees,
        createdBy: auteur,
      });
      const ext = /\.([A-Za-z0-9]{1,4})$/.exec(img.nom)?.[0]?.toLowerCase() ?? "";
      sortie.push({
        url: `/api/media/${id}${ext}`,
        // Le nom du document sert de légende de repli : « Manuel de piste —
        // image-3 » situe l'illustration, là où « image-3 » seul n'apprend rien.
        label: `${base} — illustration ${sortie.length + 1}`,
      });
    }
    return sortie;
  } catch {
    return [];
  }
}

export async function POST(req: NextRequest) {
  try {
    // Aucune session n'était exigée. Or cette route accepte un fichier
    // arbitraire à analyser et va CHERCHER une URL fournie par l'appelant :
    // ouverte à tous, elle offrait à la fois un service de conversion gratuit
    // et un relais pour sonder des adresses depuis le serveur.
    const me = await requireProAdmin();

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

      // Les illustrations du support suivent le même chemin que celles que
      // le formateur joint à la main : rangées dans `media`, puis proposées
      // à l'IA qui les répartit dans les leçons. Le mécanisme existait déjà ;
      // il n'était simplement jamais alimenté depuis le document lui-même.
      const images = await enregistrerImages(buffer, isPdf, file.name, me.orgId ?? null, me.id);

      return NextResponse.json({ text, images });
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
