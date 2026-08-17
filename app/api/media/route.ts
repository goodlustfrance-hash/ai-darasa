import { NextRequest, NextResponse } from "next/server";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, requireProAdmin } from "@/lib/auth";
import { MAX_UPLOAD_BYTES, enMo } from "@/lib/limites-upload";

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

// La valeur vient de lib/limites-upload.ts : la dupliquer, c'est prendre le
// risque que le client accepte ce que le serveur refusera.
const MAX_BYTES = MAX_UPLOAD_BYTES;

/**
 * Extension du fichier, réduite à ce qui est sûr de figurer dans une adresse.
 *
 * Volontairement restrictive : seules des lettres et des chiffres, quatre
 * signes au plus. Un nom de fichier venant du poste d'un utilisateur peut
 * contenir n'importe quoi — plusieurs points, des accents, un point-virgule.
 * Rien de tout cela n'a sa place dans une adresse, et une extension douteuse
 * vaut moins qu'aucune.
 */
function extensionDe(nom: string): string {
  const m = /\.([A-Za-z0-9]{1,4})$/.exec(nom ?? "");
  return m ? `.${m[1].toLowerCase()}` : "";
}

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
          error: `Fichier trop volumineux (${enMo(file.size)}, maximum ${enMo(MAX_BYTES)}). Hébergez-le ailleurs — Google Drive, OneDrive, Canva — et collez son lien de partage.`,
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

    // L'EXTENSION FAIT PARTIE DE L'ADRESSE.
    //
    // Elle n'est pas cosmétique : la visionneuse Microsoft, seule capable
    // d'afficher un PowerPoint dans une page, va chercher le document
    // elle-même et se fie à l'extension de l'adresse pour savoir quoi en
    // faire. Sans elle, elle refuse le fichier — et le cadre reste vide.
    //
    // C'est aussi ce qui permet de reconnaître un PDF sans interroger la
    // base : le bloc « Diapositives » ne dispose que de l'adresse pour
    // choisir la bonne façon d'afficher.
    //
    // Les adresses déjà enregistrées dans les cours n'en ont pas ; la route
    // de lecture accepte les deux formes, rien n'est à migrer.
    return NextResponse.json({
      url: `/api/media/${id}${extensionDe(file.name)}`,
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
