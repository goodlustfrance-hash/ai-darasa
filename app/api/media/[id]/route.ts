import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// GET /api/media/[id] — sert un fichier importé.
//
// Volontairement accessible sans session : ces URL apparaissent dans les
// cours partagés, les intégrations en iframe et les exports. L'identifiant
// est un UUID v4, non devinable.
// ============================================================

/**
 * Types que les navigateurs déclarent mal, ou pas du tout.
 *
 * Le type est enregistré tel que le navigateur l'annonce à l'import. Selon le
 * système et les logiciels installés, un même `.pptx` arrive en
 * `application/octet-stream`, voire avec un type vide. Servi ainsi, il n'est
 * plus reconnu par personne — et surtout pas par une visionneuse de documents,
 * qui refuse alors de l'ouvrir sans dire pourquoi.
 *
 * Le nom du fichier, lui, a été conservé intact : il fait autorité quand le
 * type déclaré n'apprend rien.
 */
const TYPES_PAR_EXTENSION: Record<string, string> = {
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ppsx: "application/vnd.openxmlformats-officedocument.presentationml.slideshow",
  ppt: "application/vnd.ms-powerpoint",
  pps: "application/vnd.ms-powerpoint",
  odp: "application/vnd.oasis.opendocument.presentation",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  doc: "application/msword",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xls: "application/vnd.ms-excel",
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
  mp4: "video/mp4",
  webm: "video/webm",
  mp3: "audio/mpeg",
};

/** Type à servir : celui déclaré s'il dit quelque chose, sinon celui du nom. */
function typeReel(mime: string, nom: string): string {
  const generique = !mime || mime === "application/octet-stream" || mime === "binary/octet-stream";
  if (!generique) return mime;
  const ext = /\.([A-Za-z0-9]+)$/.exec(nom ?? "")?.[1]?.toLowerCase();
  return (ext && TYPES_PAR_EXTENSION[ext]) || mime || "application/octet-stream";
}

/**
 * En-tête `Content-Disposition` correctement formé.
 *
 * Le nom était encodé pour URL À L'INTÉRIEUR des guillemets — « Modifié »
 * ressortait en « Modifi%C3%A9 ». Ce n'est pas la forme prévue : la norme
 * demande un nom simple entre guillemets, et une seconde forme `filename*`
 * pour les caractères non latins. Un client qui lit strictement l'en-tête
 * pouvait s'y perdre.
 */
function nomDeFichier(nom: string): string {
  const propre = (nom || "document").replace(/["\\\r\n]/g, "");
  const asciiSeul = propre.replace(/[^\x20-\x7E]/g, "_");
  return `inline; filename="${asciiSeul}"; filename*=UTF-8''${encodeURIComponent(propre)}`;
}

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  if (!isDbConfigured()) {
    return new NextResponse("Base de données non configurée.", { status: 503 });
  }

  try {
    // L'adresse porte désormais l'extension du fichier — `<uuid>.pptx` — pour
    // que la visionneuse Microsoft accepte le document et que le bloc
    // « Diapositives » sache quoi afficher. Elle ne fait pas partie de
    // l'identifiant : on la retire avant d'interroger la base.
    //
    // Les deux formes sont acceptées. Les cours enregistrés avant ce
    // changement portent des adresses sans extension, et doivent continuer
    // de fonctionner sans qu'on touche à leurs données.
    const id = params.id.replace(/\.[A-Za-z0-9]{1,4}$/, "");

    const [row] = await getDb()!
      .select()
      .from(schema.media)
      .where(eq(schema.media.id, id))
      .limit(1);

    if (!row) return new NextResponse("Fichier introuvable.", { status: 404 });

    return new NextResponse(new Uint8Array(row.data), {
      headers: {
        "Content-Type": typeReel(row.mime, row.name),
        "Content-Length": String(row.size),
        // Le contenu ne change jamais : l'identifiant est propre à ce fichier.
        "Cache-Control": "public, max-age=31536000, immutable",
        "Content-Disposition": nomDeFichier(row.name),
        // Le téléchargement par plages sert aux visionneuses de documents,
        // qui lisent parfois l'en-tête d'un fichier avant le reste.
        "Accept-Ranges": "bytes",
      },
    });
  } catch (e) {
    console.error("media GET error:", e);
    return new NextResponse("Erreur serveur.", { status: 500 });
  }
}
