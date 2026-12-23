import { NextResponse } from "next/server";
import { statfs } from "node:fs/promises";
import { sql } from "drizzle-orm";
import { getDb, isDbConfigured } from "@/lib/db";
import { AuthError, audit, requireSuperAdmin } from "@/lib/auth";
import { compacterMedias, supprimerMediasOrphelins } from "@/lib/db/menage-medias";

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
    const disk = await statfs(process.cwd()).then(({blocks,bsize,bavail,bfree}) => {
      if (blocks <= 0 || bsize <= 0 || bfree > blocks || bfree < 0) return null;
      const capacity = blocks * bsize;
      const available = Math.max(0, Math.min(bfree, bavail)) * bsize;
      const count = Number(c.n);
      // Include media, indexes and other database tables in the observed footprint.
      const average = total > 0 && count > 0 ? total / count : null;
      return {
        capacity, available, used: (blocks - bfree) * bsize,
        average,
        additional: average ? Math.floor(Math.max(0, available - capacity * 0.1) / average) : null,
      };
    }).catch(() => null);

    return NextResponse.json({
      disk,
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

// ============================================================
// POST — libère l'espace des fichiers devenus orphelins.
//
// Les formations supprimées avant que le ménage n'existe ont laissé leurs
// fichiers en base, sans plus rien pour les désigner. Cette action les
// retrouve et les efface, puis demande à MySQL de rendre l'espace : sans
// cette seconde étape, InnoDB garde le fichier de table à sa taille et le
// quota de l'hébergeur ne bouge pas d'un octet.
// ============================================================

export async function POST() {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }

  try {
    const me = await requireSuperAdmin();
    const db = getDb()!;

    const bilan = await supprimerMediasOrphelins();

    // Compactage même sans suppression : le ménage se fait aussi tout seul, à
    // chaque analyse de support, et il ne laisse aucune trace visible. Un
    // Super Admin qui cherchait à récupérer plusieurs dizaines de mégaoctets
    // lisait alors « rien à libérer » sans comprendre — l'espace était déjà
    // rendu, mais le fichier de table, lui, pouvait rester dilaté.
    const compacte = await compacterMedias();

    // Ce qui reste, pour que le compte rendu dise l'état et pas seulement
    // l'action.
    const [restant] = await db.execute(sql`
      SELECT COUNT(*) AS n, COALESCE(SUM(size), 0) AS octets FROM media
    `);
    const r = (Array.isArray(restant) ? (restant[0] as Record<string, unknown>) : {}) ?? {};

    await audit(me.id, "media.menage", "media", undefined, { ...bilan });

    return NextResponse.json({
      ...bilan,
      compacte,
      restants: Number(r.n ?? 0),
      octets_restants: Number(r.octets ?? 0),
    });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("super/storage POST error:", e);
    return NextResponse.json({ error: "Ménage impossible." }, { status: 500 });
  }
}
