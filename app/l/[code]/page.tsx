import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { RefusIntegration } from "@/components/embed/refus-integration";
import { AccueilLien } from "@/components/lien/accueil-lien";
import { CoursePlayer } from "@/components/player/course-player";
import { getCurrentUser } from "@/lib/auth";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { accesAuCours, ligneVersCours } from "@/lib/db/acces-cours";
import { formationDuLien } from "@/lib/db/liens-courts";
import { cheminLecteur, deciderAdhesion, deciderLien, lireCode } from "@/lib/lien-court";
import { estPayante } from "@/lib/paiement-formation";
import { getIp, rateLimit } from "@/lib/rate-limit";
import { SITE_NAME, SITE_URL } from "@/lib/seo";
import { cheminFormation } from "@/lib/slug";
import { correspondAuLien } from "@/lib/adresse-apprenant";

// ============================================================
// aidarasa.com/l/<code> — le lien court qu'un formateur envoie par courriel
// ou par WhatsApp.
//
// LA DÉCISION SE PREND ICI, SUR LE SERVEUR, comme pour l'iframe : le cours
// voyage avec la page, il n'existe aucune adresse où le demander avec le seul
// code. Ce que le lien donne à voir est décidé par `deciderLien` :
//
//   · lien avec suivi     → l'accueil où l'apprenant donne son nom, puis la
//                           formation dans son espace : exercices, QCM,
//                           progression et certificat y sont enregistrés ;
//   · lecture libre       → la formation, à lire sans compte — le fichier
//                           HTML exporté, sans les dizaines de mégaoctets ;
//   · formation payante   → sa fiche, où l'on s'inscrit — jamais son contenu ;
//   · lien désactivé, formation supprimée, organisme suspendu → rien.
//
// Cette page ne s'affiche dans aucune iframe (X-Frame-Options, posé sur tout
// le site hors /embed) : le lien court ne doit pas devenir un moyen de
// contourner les domaines autorisés de l'intégration.
// ============================================================

// Jamais mise en cache : désactiver un lien doit valoir tout de suite.
export const dynamic = "force-dynamic";

type Params = { params: { code: string; org?: string; formation?: string } };

/** Essais par adresse et par minute : de quoi rouvrir un lien, pas de quoi en deviner. */
const ESSAIS_PAR_MINUTE = 40;

async function resoudre(code: string, params: Params["params"]) {
  const trouve = await formationDuLien(getDb()!, code);
  if (!trouve || !correspondAuLien(params, trouve.organisme?.slug, trouve.cours.slug)) return null;
  return trouve;
}

/** Adresse absolue ou chemin du site — jamais autre chose dans une balise image. */
function imageSure(adresse: string | null | undefined): string | null {
  if (!adresse) return null;
  return /^https?:\/\//.test(adresse) || adresse.startsWith("/") ? adresse : null;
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
    const trouve = await resoudre(code, params);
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
    trouve = await resoudre(code, params);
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
    suivi: Boolean(trouve?.lien.suivi),
    publiee: Boolean(trouve?.cours.isPublished),
  });
  if (issue === "introuvable" || !trouve) return <RefusIntegration motif="lien-invalide" />;

  const { cours, organisme } = trouve;

  // Lecture libre : la formation, telle quelle, sans rien demander.
  if (issue === "lecture") return <CoursePlayer course={ligneVersCours(cours)} embedded />;

  const moi = await getCurrentUser();

  if (issue === "fiche") {
    // Celui qui a déjà son accès — l'apprenant inscrit, le formateur — lit la
    // formation ; les autres vont à la fiche, où l'on s'inscrit.
    if (moi && (await accesAuCours(moi, cours)).ok) {
      return <CoursePlayer course={ligneVersCours(cours)} embedded />;
    }
    redirect(cheminFormation({ id: cours.id, slug: cours.slug, organismeSlug: organisme?.slug }));
  }

  // ── Lien avec suivi ─────────────────────────────────────────────────────
  //
  const accueil = {
    code,
    titre: cours.title,
    organisme: organisme?.name ?? null,
    description: cours.description || null,
    couverture: imageSure(cours.coverImage),
  };

  // Le formateur de la formation voit LA PAGE DE SES APPRENANTS, avec un mot
  // qui le lui dit. Il recevait d'abord sa formation en relecture : en
  // essayant son propre lien sur son téléphone, où il est connecté, il en
  // concluait que ses apprenants tombaient eux aussi sur « la page du
  // formateur ». Un lien qu'on envoie doit montrer à celui qui l'envoie ce
  // que verra celui qui le reçoit — la relecture reste à un bouton de là.
  if (moi && moi.role !== "STUDENT" && (await accesAuCours(moi, cours)).ok) {
    return (
      <AccueilLien
        {...accueil}
        etat="apercu"
        coursId={cours.id}
        publiee={issue === "inscription"}
      />
    );
  }
  if (issue === "fermee") return <RefusIntegration motif="lien-ferme" titre={cours.title} />;

  if (!moi) return <AccueilLien {...accueil} etat="anonyme" />;

  const [inscription] = await getDb()!
    .select({ status: schema.enrollments.status })
    .from(schema.enrollments)
    .where(and(eq(schema.enrollments.userId, moi.id), eq(schema.enrollments.courseId, cours.id)))
    .limit(1);

  const adhesion = deciderAdhesion({
    role: moi.role,
    compteActif: moi.status === "ACTIVE",
    inscription: inscription?.status ?? null,
  });

  // Déjà inscrit : droit à la formation, dans son espace.
  if (adhesion === "deja") redirect(cheminLecteur(cours.id));
  if (adhesion === "inscrire") return <AccueilLien {...accueil} etat="connecte" nom={moi.name} />;
  if (adhesion === "formateur") return <AccueilLien {...accueil} etat="formateur" />;
  // Accès retiré, ou compte suspendu : même réponse, le formateur tranche.
  return <AccueilLien {...accueil} etat="retiree" />;
}
