import type { Metadata } from "next";
import { notFound } from "next/navigation";
import FicheFormation from "@/components/fiche-formation";
import { formationParSlugs } from "@/lib/lien-formation";
import { SITE_NAME, SITE_URL, metadonneesPage } from "@/lib/seo";

// ============================================================
// Fiche publique d'une formation, à son adresse lisible :
//
//     aidarasa.com/ai-darasa/securite-piste-aeroportuaire
//
// Le segment de tête est dynamique, donc placé à la RACINE du site. Next
// donne toujours la priorité aux segments fixes : `/formations`, `/tarifs`
// ou `/login` continuent d'être servis par leurs propres pages, et ne
// tombent jamais ici. C'est aussi pourquoi `SEGMENTS_RESERVES` interdit
// d'attribuer ces noms-là à une organisation — sans quoi elle serait
// simplement inatteignable, sans erreur pour le signaler.
// ============================================================

// Recalculée toutes les cinq minutes plutôt qu'à chaque visite : le titre
// et la description d'une formation ne bougent pas d'une seconde à l'autre,
// et cela évite une requête en base par ouverture de page.
export const revalidate = 300;

type Params = { params: { org: string; formation: string } };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const f = await formationParSlugs(params.org, params.formation);

  if (!f) {
    return { title: "Formation introuvable", robots: { index: false, follow: true } };
  }

  const titre = f.organisme ? `${f.titre} — ${f.organisme}` : f.titre;
  const description = f.description?.trim()
    ? resumer(f.description)
    : `Formation « ${f.titre} » disponible en ligne sur ${SITE_NAME} : leçons, quiz et certificat à la clé.`;

  const base = metadonneesPage({
    titre,
    description,
    chemin: `/${params.org}/${params.formation}`,
    image: f.couverture && /^https?:\/\//.test(f.couverture) ? f.couverture : undefined,
    // Une formation dépubliée reste consultable par son lien — l'organisme
    // peut vouloir la montrer à un client avant de la remettre en ligne —
    // mais elle n'a rien à faire dans un index.
    indexable: f.publiee,
  });

  return {
    ...base,
    // Sans suffixe de marque : un intitulé de formation fait déjà une
    // soixantaine de signes, et Google coupe autour de là.
    title: { absolute: titre },
  };
}

/** Coupe proprement, sur un mot, pour une description de résultat. */
function resumer(texte: string, max = 155): string {
  const propre = texte.replace(/\s+/g, " ").trim();
  if (propre.length <= max) return propre;
  const coupe = propre.slice(0, max);
  const espace = coupe.lastIndexOf(" ");
  return `${(espace > 60 ? coupe.slice(0, espace) : coupe).trimEnd()}…`;
}

export default async function PageFormationPublique({ params }: Params) {
  const f = await formationParSlugs(params.org, params.formation);

  // Ni organisation inconnue, ni formation inconnue ne doivent produire une
  // page vide : le visiteur doit voir une vraie erreur, et le moteur un 404.
  if (!f) notFound();

  return (
    <>
      {f.publiee && (
        // Balisage « Course » : c'est lui qui permet à une formation
        // d'apparaître en résultat enrichi plutôt qu'en simple lien.
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Course",
              name: f.titre,
              description: f.description?.trim() || f.titre,
              url: `${SITE_URL}/${params.org}/${params.formation}`,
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
      {/*
        En-tête rendu par le SERVEUR.

        Le corps de la fiche est monté par le navigateur : il interroge
        `/api/share/<id>` après affichage. Un robot qui n'exécute pas le
        script — ou qui l'exécute des jours plus tard, ce que Google fait
        pour le rendu différé — ne voyait donc AUCUN texte, et pas le moindre
        titre de niveau 1. Mesuré sur la production : 17 ko de page, zéro
        `h1`, le titre présent seulement dans l'onglet et le balisage.

        Ce bloc rétablit le strict nécessaire — intitulé, organisme,
        description, objectifs — dès la première réponse. Il est réservé aux
        lecteurs d'écran et aux robots parce que le composant qui suit
        présente déjà ces informations avec sa mise en forme : les afficher
        deux fois ferait doublon. Le texte est identique à celui qui
        s'affiche ensuite, et la page gagne au passage le titre de niveau 1
        qui lui manquait pour être correctement structurée.

        Ce n'est pas le rendu serveur complet de la fiche, qui reste le vrai
        chantier ; c'est ce qui manquait pour être lisible.
      */}
      <header className="sr-only">
        <h1>{f.titre}</h1>
        {f.organisme && <p>Formation proposée par {f.organisme}.</p>}
        {f.description?.trim() && <p>{f.description}</p>}
        {f.objectifs?.length > 0 && (
          <>
            <h2>Objectifs de la formation</h2>
            <ul>
              {f.objectifs.map((o, i) => (
                <li key={i}>{o}</li>
              ))}
            </ul>
          </>
        )}
      </header>
      <FicheFormation courseId={f.id} />
    </>
  );
}
