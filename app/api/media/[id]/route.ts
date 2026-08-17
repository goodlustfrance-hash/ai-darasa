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
        "Content-Type": row.mime,
        "Content-Length": String(row.size),
        // Le contenu ne change jamais : l'identifiant est propre à ce fichier.
        "Cache-Control": "public, max-age=31536000, immutable",
        "Content-Disposition": `inline; filename="${encodeURIComponent(row.name)}"`,
      },
    });
  } catch (e) {
    console.error("media GET error:", e);
    return new NextResponse("Erreur serveur.", { status: 500 });
  }
}
