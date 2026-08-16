import type { Metadata } from "next";
import { and, eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { SITE_NAME, SITE_URL, metadonneesPage } from "@/lib/seo";

// ============================================================
// Fiche publique d'une formation — la page qui compte le plus pour le
// référencement, et la seule qui n'avait aucune métadonnée.
//
// Chaque formation partageait le titre de l'accueil. Pour Google, cela
// ressemble à des dizaines de pages identiques : il n'en retient qu'une et
// écarte les autres comme doublons. Aucune ne pouvait donc se positionner
// sur son propre sujet — qui est pourtant tout l'intérêt du catalogue.
//
// Le titre est lu en base ici, côté serveur, AVANT l'envoi de la page : un
// robot le voit même s'il n'exécute pas le JavaScript.
// ============================================================

/** Coupe proprement, sur un mot, pour une description de résultat. */
function resumer(texte: string, max = 155): string {
  const propre = texte.replace(/\s+/g, " ").trim();
  if (propre.length <= max) return propre;
  const coupe = propre.slice(0, max);
  const espace = coupe.lastIndexOf(" ");
  return `${(espace > 60 ? coupe.slice(0, espace) : coupe).trimEnd()}…`;
}

async function lireFormation(courseId: string) {
  if (!isDbConfigured()) return null;
  try {
    const db = getDb();
    if (!db) return null;
    const [ligne] = await db
      .select({
        id: schema.courses.id,
        titre: schema.courses.title,
        description: schema.courses.description,
        couverture: schema.courses.coverImage,
        misAJour: schema.courses.updatedAt,
        creeLe: schema.courses.createdAt,
        organisme: schema.organizations.name,
      })
      .from(schema.courses)
      .leftJoin(schema.organizations, eq(schema.courses.orgId, schema.organizations.id))
      .where(and(eq(schema.courses.id, courseId), eq(schema.courses.isPublished, true)))
      .limit(1);
    return ligne ?? null;
  } catch {
    // Base injoignable : on retombe sur des métadonnées génériques plutôt
    // que de faire échouer le rendu de la page.
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: { courseId: string };
}): Promise<Metadata> {
  const f = await lireFormation(params.courseId);

  if (!f) {
    // Formation dépubliée ou identifiant inconnu : surtout ne pas laisser
    // Google indexer une page vide sous un titre générique.
    return {
      title: "Formation introuvable",
      robots: { index: false, follow: true },
    };
  }

  const titre = f.organisme ? `${f.titre} — ${f.organisme}` : f.titre;
  const description = f.description?.trim()
    ? resumer(f.description)
    : `Formation « ${f.titre} » disponible en ligne sur ${SITE_NAME} : leçons, quiz et certificat à la clé.`;

  const base = metadonneesPage({
    titre,
    description,
    chemin: `/share/${f.id}`,
    // Les couvertures importées sont parfois stockées en data:URL — les
    // réseaux sociaux ne savent pas les lire. On garde alors le logo.
    image: f.couverture && /^https?:\/\//.test(f.couverture) ? f.couverture : undefined,
  });

  return {
    ...base,
    // Titre SANS le suffixe de marque. Un intitulé de formation fait déjà
    // 60 signes ; en lui ajoutant « | AI Darasa » on dépassait 88, et Google
    // coupe autour de 60 — la marque passait, la fin du sujet non. Le nom de
    // l'organisme, lui, est conservé : c'est souvent ce qu'on cherche.
    title: { absolute: titre },
  };
}

export default async function ShareLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: { courseId: string };
}) {
  const f = await lireFormation(params.courseId);

  return (
    <>
      {f && (
        // Balisage « Course ». C'est lui qui permet à une formation
        // d'apparaître dans les résultats enrichis de Google plutôt qu'en
        // simple lien bleu. `provider` est requis pour y prétendre.
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Course",
              name: f.titre,
              description: f.description?.trim() || f.titre,
              url: `${SITE_URL}/share/${f.id}`,
              inLanguage: "fr-FR",
              dateModified: (f.misAJour ?? f.creeLe)?.toISOString?.(),
              provider: {
                "@type": "Organization",
                name: f.organisme ?? SITE_NAME,
                sameAs: SITE_URL,
              },
              ...(f.couverture && /^https?:\/\//.test(f.couverture)
                ? { image: f.couverture }
                : {}),
            }),
          }}
        />
      )}
      {children}
    </>
  );
}
