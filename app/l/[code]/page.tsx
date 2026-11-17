import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { RefusIntegration } from "@/components/embed/refus-integration";
import { CoursePlayer } from "@/components/player/course-player";
import { getCurrentUser } from "@/lib/auth";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { accesAuCours, ligneVersCours } from "@/lib/db/acces-cours";
import { lienParCode } from "@/lib/db/liens-courts";
import { deciderLien, lireCode } from "@/lib/lien-court";
import { estPayante } from "@/lib/paiement-formation";
import { getIp, rateLimit } from "@/lib/rate-limit";
import { SITE_NAME, SITE_URL } from "@/lib/seo";
import { cheminFormation } from "@/lib/slug";

// ============================================================
// aidarasa.com/l/<code> — le lien court qu'un formateur envoie par courriel
// ou par WhatsApp.
//
// Qui l'ouvre lit la formation dans son navigateur, sans compte, voix off
// comprise : c'est le fichier HTML exporté, sans les dizaines de mégaoctets.
//
// LA DÉCISION SE PREND ICI, SUR LE SERVEUR, comme pour l'iframe : le cours
// voyage avec la page, il n'existe aucune adresse où le demander avec le seul
// code. Ce que le lien donne à voir est décidé par `deciderLien` :
//
//   · formation gratuite  → la formation, à lire ;
//   · formation payante   → sa fiche, où l'on s'inscrit — jamais son contenu ;
//   · lien désactivé, formation supprimée, organisme suspendu → rien.
//
// Cette page ne s'affiche dans aucune iframe (X-Frame-Options, posé sur tout
// le site hors /embed) : le lien court ne doit pas devenir un moyen de
// contourner les domaines autorisés de l'intégration.
// ============================================================

// Jamais mise en cache : désactiver un lien doit valoir tout de suite.
export const dynamic = "force-dynamic";

type Params = { params: { code: string } };

/** Essais par adresse et par minute : de quoi rouvrir un lien, pas de quoi en deviner. */
const ESSAIS_PAR_MINUTE = 40;

async function resoudre(code: string) {
  const db = getDb()!;
  const lien = await lienParCode(db, code);
  if (!lien) return null;

  const [cours] = await db
    .select()
    .from(schema.courses)
    .where(eq(schema.courses.id, lien.courseId))
    .limit(1);
  if (!cours) return null;

  const [organisme] = await db
    .select({
      name: schema.organizations.name,
      slug: schema.organizations.slug,
      status: schema.organizations.status,
    })
    .from(schema.organizations)
    .where(eq(schema.organizations.id, cours.orgId))
    .limit(1);

  return { cours, organisme };
}

/**
 * L'aperçu que WhatsApp ou une messagerie affiche sous le lien.
 *
 * Seulement le titre et l'organisme : c'est ce que le formateur écrit de
 * toute façon dans son message. Hors index, toujours — cette adresse est une
 * clé, pas une page à référencer.
 */
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const horsIndex = { index: false, follow: false } as const;
  const defaut: Metadata = { title: "Formation", robots: horsIndex };
  const code = lireCode(params.code);
  if (!code || !isDbConfigured()) return defaut;

  try {
    const trouve = await resoudre(code);
    if (!trouve || trouve.organisme?.status !== "ACTIVE") return defaut;
    const { cours, organisme } = trouve;
    const titre = organisme?.name ? `${cours.title} — ${organisme.name}` : cours.title;
    const description = `Formation en ligne sur ${SITE_NAME}. Ouvrez le lien pour la suivre.`;
    const image = cours.coverImage
      ? /^https?:\/\//.test(cours.coverImage)
        ? cours.coverImage
        : cours.coverImage.startsWith("/")
          ? `${SITE_URL}${cours.coverImage}`
          : undefined
      : undefined;
    return {
      title: { absolute: titre },
      description,
      robots: horsIndex,
      openGraph: {
        type: "website",
        siteName: SITE_NAME,
        title: titre,
        description,
        ...(image ? { images: [{ url: image }] } : {}),
      },
    };
  } catch {
    return defaut;
  }
}

export default async function PageLienCourt({ params }: Params) {
  // Sans base, les formations ne vivent que dans le navigateur du formateur :
  // il n'y a rien qu'un lien puisse retrouver.
  if (!isDbConfigured()) return <RefusIntegration motif="lien-invalide" />;

  if (!rateLimit(`lien-court:${getIp({ headers: headers() })}`, ESSAIS_PAR_MINUTE, 60_000)) {
    return <RefusIntegration motif="lien-patientez" />;
  }

  const code = lireCode(params.code);
  if (!code) return <RefusIntegration motif="lien-invalide" />;

  let trouve: Awaited<ReturnType<typeof resoudre>>;
  try {
    trouve = await resoudre(code);
  } catch (e) {
    // Base injoignable : on refuse. Une panne ne doit jamais ouvrir.
    console.error("lien court : lecture impossible", e);
    return <RefusIntegration motif="lien-invalide" />;
  }

  const payante = trouve ? estPayante(trouve.cours.contentJson) : false;
  const issue = deciderLien({
    lien: Boolean(trouve),
    formation: Boolean(trouve?.cours),
    organismeActif: trouve?.organisme?.status === "ACTIVE",
    payante,
  });
  if (issue === "introuvable" || !trouve) return <RefusIntegration motif="lien-invalide" />;

  const { cours, organisme } = trouve;

  if (issue === "fiche") {
    // Celui qui a déjà son accès — l'apprenant inscrit, le formateur — lit la
    // formation ; les autres vont à la fiche, où l'on s'inscrit.
    const moi = await getCurrentUser();
    if (moi && (await accesAuCours(moi, cours)).ok) {
      return <CoursePlayer course={ligneVersCours(cours)} embedded />;
    }
    redirect(cheminFormation({ id: cours.id, slug: cours.slug, organismeSlug: organisme?.slug }));
  }

  return <CoursePlayer course={ligneVersCours(cours)} embedded />;
}
