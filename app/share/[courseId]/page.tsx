import { permanentRedirect } from "next/navigation";
import FicheFormation from "@/components/fiche-formation";
import { cheminFormation, formationParId } from "@/lib/lien-formation";

// ============================================================
// Ancienne adresse d'une fiche : /share/<identifiant>.
//
// Elle a été partagée, envoyée par email, collée dans des supports qu'on
// ne peut plus reprendre. Elle DOIT continuer de fonctionner — mais elle
// n'est plus l'adresse de référence.
//
// D'où une redirection définitive (301) et non un simple affichage :
//   — le visiteur arrive sur la belle adresse et la voit dans sa barre,
//     donc c'est celle-là qu'il recopiera la prochaine fois ;
//   — Google transfère à la nouvelle adresse ce que l'ancienne avait
//     accumulé, au lieu de traiter les deux comme des pages rivales.
//
// Une formation sans slug — créée avant leur introduction, ou rattachée à
// une organisation qui n'en a pas — n'a nulle part où être redirigée : on
// l'affiche ici, comme avant.
// ============================================================

export const revalidate = 300;

export default async function PagePartageHeritee({
  params,
}: {
  params: { courseId: string };
}) {
  const f = await formationParId(params.courseId);

  if (f) {
    const chemin = cheminFormation({
      id: f.id,
      slug: f.slug,
      organismeSlug: f.organismeSlug,
    });
    // Ne rediriger que si l'on a VRAIMENT une autre adresse à proposer :
    // sans cette garde, une formation sans slug se redirigerait vers
    // elle-même, en boucle.
    if (chemin !== `/share/${f.id}`) permanentRedirect(chemin);
  }

  return <FicheFormation courseId={params.courseId} />;
}
