import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { AuthError, requireProAdmin } from "@/lib/auth";
import { TableExercicesAbsente, garantirTableExercices, ligneVersEnvoi } from "@/lib/db/exercices";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// GET /api/admin/exercices?statut=attente|corriges|tous
//
// Les réponses rendues par les apprenants, pour le formateur.
//
// Un Admin PRO ne lit que celles de SON organisation — le filtre porte sur la
// colonne `org_id` de la réponse, recopiée de la formation à l'envoi. Le
// Super Admin lit tout.
// ============================================================

const LIMITE = 200;

export async function GET(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de données non configurée." }, { status: 503 });
  }
  const db = getDb()!;

  try {
    const me = await requireProAdmin();
    if (me.role === "PRO_ADMIN" && !me.orgId) {
      return NextResponse.json({ envois: [], enAttente: 0 });
    }

    await garantirTableExercices(db);
    const t = schema.exerciseSubmissions;
    const deMonOrg = me.role === "SUPER_ADMIN" ? undefined : eq(t.orgId, me.orgId!);

    const statut = req.nextUrl.searchParams.get("statut") ?? "attente";
    const filtre =
      statut === "tous"
        ? undefined
        : statut === "corriges"
          ? ne(t.status, "SUBMITTED")
          : eq(t.status, "SUBMITTED");

    const lignes = await db
      .select()
      .from(t)
      .where(and(deMonOrg, filtre))
      // Les plus anciennes réponses en attente d'abord : c'est l'apprenant
      // qui patiente depuis le plus longtemps qu'il faut servir. Pour les
      // corrigées, l'inverse — on relit ce qu'on vient de faire.
      .orderBy(statut === "attente" ? t.updatedAt : desc(t.updatedAt))
      .limit(LIMITE);

    const [{ n: enAttente } = { n: 0 }] = await db
      .select({ n: sql<number>`count(*)` })
      .from(t)
      .where(and(deMonOrg, eq(t.status, "SUBMITTED")));

    // Noms des apprenants, des correcteurs et des formations, en trois
    // requêtes groupées plutôt qu'une par ligne.
    const idsComptes = Array.from(
      new Set(lignes.flatMap((l) => [l.userId, l.reviewedBy]).filter((v): v is string => Boolean(v)))
    );
    const idsCours = Array.from(new Set(lignes.map((l) => l.courseId)));

    const [comptes, cours] = await Promise.all([
      idsComptes.length
        ? db
            .select({ id: schema.users.id, name: schema.users.name, email: schema.users.email })
            .from(schema.users)
            .where(inArray(schema.users.id, idsComptes))
        : Promise.resolve([]),
      idsCours.length
        ? db
            .select({ id: schema.courses.id, title: schema.courses.title })
            .from(schema.courses)
            .where(inArray(schema.courses.id, idsCours))
        : Promise.resolve([]),
    ]);
    const parCompte = new Map(comptes.map((c) => [c.id, c]));
    const parCours = new Map(cours.map((c) => [c.id, c.title]));

    return NextResponse.json({
      enAttente: Number(enAttente) || 0,
      envois: lignes.map((l) => {
        const apprenant = parCompte.get(l.userId);
        return {
          ...ligneVersEnvoi(l),
          apprenant: {
            nom: apprenant?.name || apprenant?.email || "Compte supprimé",
            email: apprenant?.email ?? "",
          },
          formation: parCours.get(l.courseId) ?? "Formation supprimée",
          correcteur: l.reviewedBy ? parCompte.get(l.reviewedBy)?.name ?? null : null,
        };
      }),
    });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    if (e instanceof TableExercicesAbsente) {
      console.error("admin/exercices :", e.cause);
      return NextResponse.json({ error: e.message }, { status: 500 });
    }
    console.error("admin/exercices error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}
