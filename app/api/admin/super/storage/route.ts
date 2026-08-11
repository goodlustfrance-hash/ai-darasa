import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb, isDbConfigured } from "@/lib/db";
import { AuthError, requireSuperAdmin } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// Stockage réellement occupé en base.
//
// Le tableau de bord affichait une estimation du localStorage du navigateur
// — un chiffre de mode démonstration, sans rapport avec la production. Ici
// les octets sont ceux que la base occupe vraiment.
// ============================================================

export async function GET() {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }

  try {
    await requireSuperAdmin();
    const db = getDb()!;

    // Taille par table, telle que MySQL la connaît. `information_schema` peut
    // retarder de quelques minutes après une écriture massive : c'est un
    // ordre de grandeur, pas une comptabilité.
    const [tables] = await db.execute(sql`
      SELECT TABLE_NAME AS nom,
             DATA_LENGTH + INDEX_LENGTH AS octets,
             TABLE_ROWS AS lignes
      FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE()
      ORDER BY (DATA_LENGTH + INDEX_LENGTH) DESC
    `);

    // Les fichiers importés dominent le volume : on les compte exactement.
    const [medias] = await db.execute(sql`
      SELECT COUNT(*) AS n, COALESCE(SUM(size), 0) AS octets FROM media
    `);

    const [cours] = await db.execute(sql`
      SELECT COUNT(*) AS n,
             COALESCE(SUM(LENGTH(content_json)), 0) AS octets_contenu,
             COALESCE(SUM(LENGTH(COALESCE(cover_image, ''))), 0) AS octets_couvertures
      FROM courses
    `);

    // mysql2 rend un tableau de lignes pour un SELECT ; le type déclaré par
    // Drizzle couvre aussi les écritures, d'où le passage par `unknown`.
    const enLignes = (r: unknown): Record<string, unknown>[] =>
      Array.isArray(r) ? (r as Record<string, unknown>[]) : [];

    const lignes = enLignes(tables);
    const total = lignes.reduce((a, t) => a + Number(t.octets ?? 0), 0);

    const m = enLignes(medias)[0] ?? {};
    const c = enLignes(cours)[0] ?? {};

    return NextResponse.json({
      total_bytes: total,
      tables: lignes.slice(0, 8).map((t) => ({
        name: String(t.nom),
        bytes: Number(t.octets ?? 0),
        rows: Number(t.lignes ?? 0),
      })),
      media: { count: Number(m.n ?? 0), bytes: Number(m.octets ?? 0) },
      courses: {
        count: Number(c.n ?? 0),
        content_bytes: Number(c.octets_contenu ?? 0),
        cover_bytes: Number(c.octets_couvertures ?? 0),
      },
    });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("super/storage error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}
