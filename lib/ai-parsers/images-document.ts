import "server-only";
import zlib from "node:zlib";
import crypto from "node:crypto";

// ============================================================
// Récupération des images d'un support importé.
//
// L'ingestion ne rendait que du TEXTE : `pdf-parse` et
// `mammoth.extractRawText` jettent tout le reste. Les schémas, photos et
// plans du document du formateur ne quittaient donc jamais le fichier —
// l'IA ne les avait jamais vus, et aucune consigne n'aurait pu les lui
// faire reprendre. Ce n'était pas un défaut de rédaction mais un maillon
// absent de la chaîne.
//
// Ce module rend les images au format où elles sont stockées, sans les
// recompresser : une recompression dégraderait un schéma au trait, qui est
// précisément ce qu'on veut garder net.
// ============================================================

export interface ImageExtraite {
  /** Nom lisible, utilisé comme légende de repli. */
  nom: string;
  mime: string;
  donnees: Buffer;
  largeur?: number;
  hauteur?: number;
}

/**
 * En deçà, ce n'est pas une illustration.
 *
 * Un document Word ou PDF est plein de puces, de filets, de logos d'en-tête
 * et de dégradés de fond stockés comme images. Les reprendre polluerait le
 * cours de vignettes sans contenu.
 */
const OCTETS_MIN = 12_000;
const COTE_MIN = 120;

/** Au-delà, on cesse : un support peut contenir des centaines d'images. */
const NOMBRE_MAX = 40;

const MIME_PAR_EXTENSION: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  bmp: "image/bmp",
};

/** Écarte les doublons : un logo répété à chaque page ne compte qu'une fois. */
function dedoublonner(images: ImageExtraite[]): ImageExtraite[] {
  const vues = new Set<string>();
  const sortie: ImageExtraite[] = [];
  for (const img of images) {
    const empreinte = crypto.createHash("sha1").update(img.donnees).digest("hex");
    if (vues.has(empreinte)) continue;
    vues.add(empreinte);
    sortie.push(img);
  }
  return sortie;
}

// ------------------------------------------------------------
// Word (.docx)
// ------------------------------------------------------------

/**
 * Un .docx est une archive ZIP : ses images sont des fichiers entiers dans
 * `word/media/`. Rien à décoder, il suffit de les sortir.
 */
export async function imagesDocx(buffer: Buffer): Promise<ImageExtraite[]> {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(buffer);

  const entrees = Object.keys(zip.files).filter(
    (n) => /^word\/media\//i.test(n) && !zip.files[n].dir
  );

  const sortie: ImageExtraite[] = [];
  for (const nom of entrees.sort()) {
    if (sortie.length >= NOMBRE_MAX) break;
    const ext = /\.([A-Za-z0-9]+)$/.exec(nom)?.[1]?.toLowerCase() ?? "";
    const mime = MIME_PAR_EXTENSION[ext];
    // EMF et WMF sont des formats vectoriels Windows qu'aucun navigateur
    // n'affiche : les reprendre donnerait des images cassées.
    if (!mime) continue;

    const donnees = await zip.files[nom].async("nodebuffer");
    if (donnees.length < OCTETS_MIN) continue;

    sortie.push({ nom: nom.replace(/^word\/media\//i, ""), mime, donnees });
  }
  return dedoublonner(sortie);
}

// ------------------------------------------------------------
// PDF
// ------------------------------------------------------------

/**
 * Les images d'un PDF sont des objets « XObject » de sous-type Image.
 *
 * On lit la structure du fichier plutôt que de passer par pdf.js : la
 * version embarquée avec `pdf-parse` date de 2018 et n'expose pas les
 * images. Le format, lui, est stable depuis vingt ans.
 *
 * Deux cas couvrent l'essentiel d'un support de formation :
 *   • DCTDecode — le flux EST un JPEG, on l'écrit tel quel ;
 *   • FlateDecode — un bitmap compressé, qu'on ré-encode en PNG.
 *
 * Sont écartés, faute de pouvoir en faire une image affichable :
 * JPXDecode (JPEG 2000), CCITTFaxDecode et JBIG2Decode (documents scannés),
 * les espaces indexés et le CMJN.
 */
export function imagesPdf(buffer: Buffer): ImageExtraite[] {
  const sortie: ImageExtraite[] = [];
  const marqueur = Buffer.from("stream");
  const fin = Buffer.from("endstream");
  const ouverture = Buffer.from("<<");

  let position = 0;
  let numero = 0;

  while (sortie.length < NOMBRE_MAX) {
    const debutFlux = buffer.indexOf(marqueur, position);
    if (debutFlux === -1) break;

    // Le dictionnaire de l'objet précède le mot-clé `stream`. On remonte
    // jusqu'à son ouverture, sans dépasser une distance raisonnable.
    const debutDico = buffer.lastIndexOf(ouverture, debutFlux);
    const dico =
      debutDico !== -1 && debutFlux - debutDico < 4000
        ? buffer.subarray(debutDico, debutFlux).toString("latin1")
        : "";

    // `stream` est suivi de CRLF ou LF, jamais d'autre chose.
    let apres = debutFlux + marqueur.length;
    if (buffer[apres] === 0x0d) apres += 1;
    if (buffer[apres] === 0x0a) apres += 1;

    const finFlux = buffer.indexOf(fin, apres);
    if (finFlux === -1) break;
    position = finFlux + fin.length;

    if (!/\/Subtype\s*\/Image/.test(dico)) continue;

    // Fin exacte des données.
    //
    // Le saut de ligne qui précède `endstream` n'appartient PAS au flux :
    // il sépare les données du mot-clé. Compté dedans, il ajoutait un octet
    // après le marqueur de fin d'image — un JPEG que la plupart des visionneuses
    // acceptent, mais qui n'est plus le fichier d'origine.
    //
    // `/Length` fait foi quand il est écrit en clair. Il peut être une
    // référence indirecte (« 12 0 R ») : on retire alors la fin de ligne.
    let finDonnees = finFlux;
    const longueur = Number(/\/Length\s+(\d+)(?!\s+\d+\s+R)/.exec(dico)?.[1] ?? 0);
    if (longueur > 0 && apres + longueur <= finFlux) {
      finDonnees = apres + longueur;
    } else {
      if (buffer[finDonnees - 1] === 0x0a) finDonnees -= 1;
      if (buffer[finDonnees - 1] === 0x0d) finDonnees -= 1;
    }

    const largeur = Number(/\/Width\s+(\d+)/.exec(dico)?.[1] ?? 0);
    const hauteur = Number(/\/Height\s+(\d+)/.exec(dico)?.[1] ?? 0);
    if (largeur < COTE_MIN || hauteur < COTE_MIN) continue;

    const brut = buffer.subarray(apres, finDonnees);
    if (brut.length < OCTETS_MIN) continue;

    numero += 1;

    if (/\/DCTDecode/.test(dico)) {
      sortie.push({
        nom: `image-${numero}.jpg`,
        mime: "image/jpeg",
        donnees: Buffer.from(brut),
        largeur,
        hauteur,
      });
      continue;
    }

    if (/\/FlateDecode/.test(dico) && !/\/(JPXDecode|CCITTFaxDecode|JBIG2Decode)/.test(dico)) {
      const bits = Number(/\/BitsPerComponent\s+(\d+)/.exec(dico)?.[1] ?? 8);
      const gris = /\/DeviceGray/.test(dico);
      const rvb = /\/DeviceRGB/.test(dico);
      if (bits !== 8 || (!gris && !rvb)) continue;

      try {
        const pixels = zlib.inflateSync(brut);
        const canaux = gris ? 1 : 3;
        if (pixels.length < largeur * hauteur * canaux) continue;
        sortie.push({
          nom: `image-${numero}.png`,
          mime: "image/png",
          donnees: encoderPng(pixels, largeur, hauteur, canaux),
          largeur,
          hauteur,
        });
      } catch {
        // Flux prédictif ou chiffré : on passe, sans faire échouer l'import.
      }
    }
  }

  return dedoublonner(sortie);
}

// ------------------------------------------------------------
// Encodage PNG
// ------------------------------------------------------------

function crc32(donnees: Buffer): number {
  let c = ~0;
  for (let i = 0; i < donnees.length; i++) {
    c ^= donnees[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function morceau(type: string, contenu: Buffer): Buffer {
  const longueur = Buffer.alloc(4);
  longueur.writeUInt32BE(contenu.length, 0);
  const corps = Buffer.concat([Buffer.from(type, "latin1"), contenu]);
  const somme = Buffer.alloc(4);
  somme.writeUInt32BE(crc32(corps), 0);
  return Buffer.concat([longueur, corps, somme]);
}

/**
 * Encode un bitmap brut en PNG.
 *
 * Écrit à la main plutôt qu'ajouté en dépendance : un encodeur sans
 * filtrage tient en quelques lignes une fois qu'on dispose de zlib, alors
 * qu'une bibliothèque de traitement d'images pèse des dizaines de mégaoctets
 * et exige souvent une compilation native.
 */
function encoderPng(pixels: Buffer, largeur: number, hauteur: number, canaux: number): Buffer {
  const octetsParLigne = largeur * canaux;
  // Chaque ligne est précédée de son octet de filtre — 0, aucun filtre.
  const avecFiltres = Buffer.alloc((octetsParLigne + 1) * hauteur);
  for (let y = 0; y < hauteur; y++) {
    avecFiltres[y * (octetsParLigne + 1)] = 0;
    pixels.copy(
      avecFiltres,
      y * (octetsParLigne + 1) + 1,
      y * octetsParLigne,
      (y + 1) * octetsParLigne
    );
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(largeur, 0);
  ihdr.writeUInt32BE(hauteur, 4);
  ihdr[8] = 8; // profondeur
  ihdr[9] = canaux === 1 ? 0 : 2; // 0 = gris, 2 = RVB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filtrage
  ihdr[12] = 0; // entrelacement

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    morceau("IHDR", ihdr),
    morceau("IDAT", zlib.deflateSync(avecFiltres, { level: 6 })),
    morceau("IEND", Buffer.alloc(0)),
  ]);
}

// ------------------------------------------------------------

/**
 * Poids total accepté pour UN document.
 *
 * Les images sont rangées en base, et cette base est hébergée sur un
 * abonnement mutualisé à l'espace compté. Un manuel richement illustré
 * pourrait à lui seul y verser plusieurs dizaines de mégaoctets sans que
 * personne ne l'ait demandé. On s'arrête donc, en gardant les premières —
 * celles des premières pages, généralement les plus structurantes.
 */
const OCTETS_TOTAL_MAX = 8_000_000;

/** Images d'un support, quel que soit son format. */
export async function imagesDuDocument(
  buffer: Buffer,
  estPdf: boolean
): Promise<ImageExtraite[]> {
  try {
    const toutes = estPdf ? imagesPdf(buffer) : await imagesDocx(buffer);

    const retenues: ImageExtraite[] = [];
    let total = 0;
    for (const img of toutes) {
      if (total + img.donnees.length > OCTETS_TOTAL_MAX) break;
      retenues.push(img);
      total += img.donnees.length;
    }
    return retenues;
  } catch {
    // Un support illisible côté images ne doit pas empêcher la lecture du
    // texte : c'est lui qui porte l'essentiel du cours.
    return [];
  }
}
