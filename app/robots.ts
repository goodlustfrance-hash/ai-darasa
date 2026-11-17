import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

// ============================================================
// /robots.txt
//
// Le fichier n'existait pas. Son absence n'interdit rien — tout est
// autorisé par défaut — mais elle laissait les robots explorer le tableau
// de bord, les routes d'API et les aperçus formateur. Ils y trouvent des
// pages qui exigent une session : autant de visites dépensées pour rien,
// sur un budget d'exploration qui n'est pas illimité.
//
// Ce qui est fermé ici n'est PAS protégé pour autant : `robots.txt` est une
// convention, pas une serrure. La protection reste l'authentification.
// ============================================================

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/admin-super/",
          "/admin-pro/",
          "/student/",
          "/settings",
          // Aperçu réservé au formateur, et intégration destinée à être
          // affichée dans le site d'un tiers : ni l'un ni l'autre ne doit
          // apparaître dans les résultats à la place de la vraie fiche.
          "/preview/",
          "/embed/",
          // Liens courts de lecture : chacun est une clé remise par un
          // formateur à ses destinataires, pas une page à référencer.
          "/l/",
          "/verify-email",
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
