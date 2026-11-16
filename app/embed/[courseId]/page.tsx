import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { EmbedDemo } from "@/components/embed/embed-demo";
import { RefusIntegration } from "@/components/embed/refus-integration";
import { CoursePlayer } from "@/components/player/course-player";
import { getCurrentUser } from "@/lib/auth";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { accesAuCours, ligneVersCours } from "@/lib/db/acces-cours";
import { deciderIntegration, domainesDeclares } from "@/lib/domaines-embed";
import { estPayante } from "@/lib/paiement-formation";
import { SITE_URL } from "@/lib/seo";
import { cheminFormation } from "@/lib/slug";

// ============================================================
// Formation intégrée dans le site d'un tiers, par une iframe.
//
// LA DÉCISION SE PREND ICI, SUR LE SERVEUR.
//
// Cette page était un simple composant de navigateur : elle demandait le
// cours à /api/courses/<id>, que cette route rendait en entier à n'importe
// qui. Le contrôle du domaine, annoncé dans Marque blanche et dans une note
// laissée ici même (« En production : vérifier document.referrer… »),
// n'avait jamais été écrit.
//
// Désormais le serveur regarde QUI affiche l'iframe avant de livrer quoi que
// ce soit, et le cours voyage avec la page : il n'existe plus d'adresse où
// le demander sans session.
//
//   1. Une personne connectée qui a droit à la formation la voit — c'est ce
//      qui permet au formateur d'essayer son intégration.
//   2. Sinon : formation gratuite, publiée, d'un organisme actif, affichée
//      sur l'un des domaines que cet organisme a déclarés.
//
// Le site hôte est lu dans l'en-tête Referer de la requête qui charge
// l'iframe. Voir lib/domaines-embed.ts pour ce que ce contrôle garantit, et
// ce qu'il ne prétend pas garantir.
// ============================================================

// Jamais mise en cache : la réponse dépend du site qui la demande.
export const dynamic = "force-dynamic";

export default async function EmbedPage({ params }: { params: { courseId: string } }) {
  if (!isDbConfigured()) return <EmbedDemo courseId={params.courseId} />;

  const db = getDb()!;

  let cours: typeof schema.courses.$inferSelect | undefined;
  let organisme:
    | { name: string; slug: string | null; domain: string | null; status: string }
    | undefined;

  try {
    [cours] = await db
      .select()
      .from(schema.courses)
      .where(eq(schema.courses.id, params.courseId))
      .limit(1);

    if (cours) {
      [organisme] = await db
        .select({
          name: schema.organizations.name,
          slug: schema.organizations.slug,
          domain: schema.organizations.domain,
          status: schema.organizations.status,
        })
        .from(schema.organizations)
        .where(eq(schema.organizations.id, cours.orgId))
        .limit(1);
    }
  } catch (e) {
    // Base injoignable : on refuse. Une panne ne doit jamais ouvrir.
    console.error("embed : lecture impossible", e);
    return <RefusIntegration motif="introuvable" />;
  }

  if (!cours) return <RefusIntegration motif="introuvable" />;

  // 1) Une personne connectée, avec ses droits habituels.
  const moi = await getCurrentUser();
  if (moi) {
    const acces = await accesAuCours(moi, cours);
    if (acces.ok) return <CoursePlayer course={ligneVersCours(cours)} embedded />;
    // Pas de droit propre : elle est traitée comme n'importe quel visiteur
    // du site hôte, ni mieux ni moins bien.
  }

  // 2) Un visiteur anonyme du site hôte.
  if (!cours.isPublished || organisme?.status !== "ACTIVE") {
    return <RefusIntegration motif="introuvable" />;
  }

  const decision = deciderIntegration({
    payante: estPayante(cours.contentJson),
    domaines: domainesDeclares(organisme.domain),
    referent: headers().get("referer"),
  });

  if (!decision.autorise) {
    return (
      <RefusIntegration
        motif={decision.motif}
        hote={decision.hote}
        organisme={organisme.name}
        titre={cours.title}
        lien={`${SITE_URL}${cheminFormation({
          id: cours.id,
          slug: cours.slug,
          organismeSlug: organisme.slug,
        })}`}
      />
    );
  }

  return <CoursePlayer course={ligneVersCours(cours)} embedded />;
}
