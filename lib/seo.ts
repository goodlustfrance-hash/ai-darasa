// ============================================================
// Socle de référencement.
//
// Un seul endroit décide de l'adresse canonique du site et de la forme des
// métadonnées. Sans cela, chaque page réinvente son titre — ou n'en a pas,
// ce qui était le cas ici : les dix pages publiques partageaient le titre
// et la description de l'accueil, parce qu'aucune ne pouvait en déclarer
// (toutes sont des composants client, et `export const metadata` est
// réservé aux composants serveur).
//
// La réponse est un `layout.tsx` serveur par route : il porte les
// métadonnées, et laisse la page cliente inchangée.
// ============================================================

import type { Metadata } from "next";

/**
 * Adresse publique du site, sans barre oblique finale.
 *
 * Elle sert de base à TOUTES les URL absolues : canoniques, images de
 * partage, plan du site. Une adresse fausse ne casse rien visuellement —
 * elle fait simplement pointer les canoniques vers un domaine qui n'est pas
 * le vôtre, ce qui est la façon la plus discrète de rester invisible.
 *
 * En développement, `NEXT_PUBLIC_APP_URL` vaut `http://localhost:3000` :
 * on l'écarte explicitement, sinon un `next build` lancé sur un poste de
 * travail publierait des canoniques vers localhost.
 */
export const SITE_URL = (() => {
  const brut = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (brut && !/localhost|127\.0\.0\.1/.test(brut)) return brut.replace(/\/+$/, "");
  return "https://aidarasa.com";
})();

export const SITE_NAME = "AI Darasa";

export const SITE_DESCRIPTION =
  "Créez votre académie de formation en ligne à votre marque avec AI Darasa : cours assistés par IA, voix off, quiz, certificats et suivi des étudiants. Sans commission AI Darasa sur vos nouvelles ventes de formations.";

/**
 * Image de partage. Faute d'un visuel dédié, le logo fait l'affaire.
 *
 * Écrite en ABSOLU. Une adresse relative est censée être résolue contre
 * `metadataBase`, mais la résolution retombait sur l'origine du serveur —
 * les vignettes sortaient en « http://localhost:3000/logo.png », c'est-à-dire
 * en rien du tout pour Facebook, LinkedIn ou X. Écrire l'adresse en entier
 * supprime la question.
 */
export const SITE_IMAGE = `${SITE_URL}/images/premium/ai-darasa-social.webp`;

/**
 * Métadonnées d'une page publique.
 *
 * `chemin` est relatif à la racine (« /formations ») : il devient la
 * canonique. Deux adresses qui servent le même contenu — avec et sans
 * paramètres de campagne, par exemple — se rejoignent ainsi sur une seule,
 * au lieu de se faire concurrence.
 */
export function metadonneesPage({
  titre,
  description,
  chemin,
  image,
  indexable = true,
}: {
  titre: string;
  description: string;
  chemin: string;
  image?: string;
  indexable?: boolean;
}): Metadata {
  const url = `${SITE_URL}${chemin}`;
  const visuel = image ?? SITE_IMAGE;
  return {
    title: titre,
    description,
    alternates: { canonical: url },
    robots: indexable
      ? { index: true, follow: true }
      : // Une page de connexion n'a rien à dire à quelqu'un qui arrive d'une
        // recherche. `follow` reste actif : les liens qu'elle porte gardent
        // leur valeur.
        { index: false, follow: true },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: "fr_FR",
      url,
      title: titre,
      description,
      images: [{ url: visuel, alt: SITE_NAME }],
    },
    twitter: {
      card: "summary_large_image",
      title: titre,
      description,
      images: [visuel],
    },
  };
}
