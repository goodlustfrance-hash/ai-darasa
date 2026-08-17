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

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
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

    const octets = new Uint8Array(row.data);
    const communs = {
      "Content-Type": typeReel(row.mime, row.name),
      // Le contenu ne change jamais : l'identifiant est propre à ce fichier.
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Disposition": nomDeFichier(row.name),
      "Accept-Ranges": "bytes",
    };

    // ── Téléchargement par plages ────────────────────────────────────────
    //
    // L'en-tête `Accept-Ranges` était posé sans que les plages soient
    // servies : le serveur PROMETTAIT un découpage qu'il n'honorait pas.
    // Une demande des 1 024 premiers octets recevait 200 et le fichier
    // entier, au lieu de 206 et la portion attendue — et rien ne le
    // signalait au client.
    //
    // Cela compte pour les documents Office : un lecteur OOXML commence par
    // lire la FIN de l'archive, où le ZIP range son répertoire central, avant
    // d'aller chercher les pièces une par une. S'il demande les derniers
    // kilo-octets et reçoit le début du fichier, il ne trouve pas le
    // répertoire et abandonne, sans erreur à afficher.
    const plage = req.headers.get("range");
    const m = plage ? /^bytes=(\d*)-(\d*)$/.exec(plage.trim()) : null;

    if (m && (m[1] !== "" || m[2] !== "")) {
      const taille = octets.length;
      let debut: number;
      let fin: number;

      if (m[1] === "") {
        // `bytes=-2048` : les N DERNIERS octets, la forme qu'emploie
        // justement un lecteur de ZIP.
        const derniers = Number(m[2]);
        debut = Math.max(0, taille - derniers);
        fin = taille - 1;
      } else {
        debut = Number(m[1]);
        fin = m[2] === "" ? taille - 1 : Math.min(Number(m[2]), taille - 1);
      }

      if (debut > fin || debut >= taille) {
        return new NextResponse("Plage demandée hors du fichier.", {
          status: 416,
          headers: { ...communs, "Content-Range": `bytes */${taille}` },
        });
      }

      const morceau = octets.subarray(debut, fin + 1);
      return new NextResponse(morceau, {
        status: 206,
        headers: {
          ...communs,
          "Content-Length": String(morceau.length),
          "Content-Range": `bytes ${debut}-${fin}/${taille}`,
        },
      });
    }

    return new NextResponse(octets, {
      headers: { ...communs, "Content-Length": String(row.size) },
    });
  } catch (e) {
    console.error("media GET error:", e);
    return new NextResponse("Erreur serveur.", { status: 500 });
  }
}
