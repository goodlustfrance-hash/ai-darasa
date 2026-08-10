import { NextRequest, NextResponse } from "next/server";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, requireProAdmin } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// ============================================================
// POST /api/media  —  importe UN fichier et renvoie son URL.
//
// Les fichiers importés étaient jusqu'ici encodés en data:URL et rangés
// dans le JSON du cours. Un support de cours de 2 Mo devenait 2,7 Mo de
// base64 : l'enregistrement du cours dépassait alors la taille maximale
// d'une requête Vercel (4,5 Mo) et échouait sans explication. Chaque
// fichier vit maintenant dans sa propre ligne ; le cours ne retient
// qu'une URL de quelques dizaines d'octets.
// ============================================================

/** Vercel refuse les requêtes au-delà de 4,5 Mo — on garde une marge. */
const MAX_BYTES = 4 * 1024 * 1024;

export async function POST(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    const me = await requireProAdmin();

    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Aucun fichier reçu." }, { status: 400 });
    }
    if (file.size === 0) {
      return NextResponse.json({ error: "Fichier vide." }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        {
          error: `Fichier trop volumineux (${(file.size / 1024 / 1024).toFixed(1)} Mo, maximum 4 Mo). Compressez-le, ou hébergez-le ailleurs et collez son URL.`,
        },
        { status: 413 }
      );
    }

    const data = Buffer.from(await file.arrayBuffer());
    const id = crypto.randomUUID();

    await db.insert(schema.media).values({
      id,
      orgId: me.orgId ?? null,
      name: file.name || "document",
      mime: file.type || "application/octet-stream",
      size: data.length,
      data,
      createdBy: me.id,
    });

    return NextResponse.json({
      url: `/api/media/${id}`,
      name: file.name || "document",
      size: data.length,
      mime: file.type || "application/octet-stream",
    });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("media POST error:", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Import impossible." },
      { status: 500 }
    );
  }
}
