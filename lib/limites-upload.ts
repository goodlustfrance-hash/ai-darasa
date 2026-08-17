// ============================================================
// Taille maximale d'un fichier importé.
//
// Cette valeur vivait en double — une fois dans le client, une fois dans la
// route — et valait 4 Mo « parce que Vercel refuse les requêtes au-delà de
// 4,5 Mo ». Or le site a quitté Vercel depuis des mois : la contrainte avait
// disparu, la limite était restée.
//
// Elle coûtait cher, et pas seulement en confort. Un support PowerPoint de
// formation dépasse couramment cette taille ; le formateur le recompressait
// donc avec un utilitaire d'archivage pour le faire entrer. Or un `.pptx`
// recompressé n'est plus un paquet OPC valide — il gagne des entrées de
// répertoire que PowerPoint ne produit jamais — et la visionneuse Microsoft
// le refuse ensuite en silence. La limite ne bloquait pas l'import : elle
// poussait à fabriquer un fichier cassé.
//
// Ce que la chaîne accepte réellement, mesuré le 17 août 2026 :
//
//   colonne `data`      longblob        4 Go
//   max_allowed_packet  MySQL           1 Go
//   client_max_body_size nginx          25 Mo   <- le vrai plafond
//
// D'où 20 Mo : confortable pour une présentation, et assez loin des 25 Mo
// de nginx pour que l'enveloppe multipart ne fasse pas basculer la requête.
// Pour aller au-delà, monter `client_max_body_size` AVANT cette valeur —
// sans quoi nginx rejette la requête avec une erreur 413 que l'application
// ne voit jamais passer.
// ============================================================

/** Plafond en production : le fichier part en base de données. */
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

/**
 * Plafond en mode démonstration, sans base de données.
 *
 * Le fichier est alors encodé en `data:` et rangé dans le navigateur, où
 * l'espace disponible tourne autour de 5 Mo — et l'encodage gonfle déjà le
 * contenu d'un tiers. Accepter 20 Mo ici ne produirait pas un import lent,
 * mais un cours qui refuse de s'enregistrer.
 */
export const MAX_UPLOAD_BYTES_DEMO = 2 * 1024 * 1024;

/** Taille lisible, pour un message destiné à l'utilisateur. */
export function enMo(octets: number): string {
  return `${(octets / 1024 / 1024).toFixed(octets < 10 * 1024 * 1024 ? 1 : 0)} Mo`;
}
