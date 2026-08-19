"use client";

import type { jsPDF as TypeJsPdf } from "jspdf";

// ============================================================
// Certificat de réussite (PDF, A4 paysage).
//
// La version précédente dessinait un grand sceau doré AU CENTRE, puis posait
// le nom de l'étudiant par-dessus : la toque et le parchemin traversaient le
// nom et le titre du cours. Un diplôme illisible n'atteste de rien.
//
// La règle de ce dessin est donc simple : le centre appartient au texte.
// Chaque ornement vit dans une bande qui lui est réservée — cadre sur les
// bords, sceau en bas entre les deux signatures — et rien ne se superpose.
//
// Les polices sont celles fournies d'origine par jsPDF (Helvetica, Times).
// Embarquer une police d'affichage ajouterait plusieurs centaines de kilo-
// octets à chaque téléchargement, pour un rendu que Times en italique gras
// obtient déjà sur la ligne qui compte : le nom.
// ============================================================

/** Encres du document. Le doré sert d'ornement, le bleu nuit sert d'encre. */
const OR = [176, 141, 63] as const;
const OR_CLAIR = [222, 201, 149] as const;
const OR_PALE = [244, 236, 218] as const;
const NUIT = [16, 32, 58] as const;
const ARDOISE = [110, 118, 134] as const;
const IVOIRE = [253, 251, 246] as const;

const W = 297;
const H = 210;
const CX = W / 2;

export interface DonneesCertificat {
  studentName: string;
  courseTitle: string;
  orgName: string;
  /** Couleur de l'organisme : un mince filet en tête du document. */
  primaryColor?: string;
  /** Niveau attendu de la formation, s'il est renseigné. */
  level?: string | null;
  /** Logo de l'organisme (adresse ou data:URL). Ignoré s'il ne charge pas. */
  logoUrl?: string | null;
  /** Date de délivrance. Par défaut : aujourd'hui. */
  date?: Date;
}

export async function generateCertificatePdf(donnees: DonneesCertificat) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

  const nom = (donnees.studentName || "").trim() || "Apprenant";
  const date = donnees.date ?? new Date();

  fond(doc, donnees.primaryColor);
  cadre(doc);

  // ── En-tête : logo de l'organisme, puis son nom ──────────────
  const logo = await chargerLogo(donnees.logoUrl);
  let y = 30;
  if (logo) {
    // La hauteur est imposée, la largeur suit le rapport d'origine : un logo
    // étiré est pire que pas de logo du tout.
    const hauteur = 13;
    const largeur = Math.min(46, (logo.largeur / logo.hauteur) * hauteur);
    try {
      doc.addImage(logo.dataUrl, CX - largeur / 2, 20, largeur, hauteur);
      y = 41;
    } catch {
      // Format non reconnu par jsPDF : on continue sans.
    }
  }

  centre(doc, donnees.orgName.toUpperCase(), y, {
    police: "helvetica",
    style: "bold",
    taille: 9,
    couleur: ARDOISE,
    espacement: 2.2,
  });

  // ── Titre ────────────────────────────────────────────────────
  centre(doc, "CERTIFICAT DE RÉUSSITE", y + 16, {
    police: "helvetica",
    style: "bold",
    taille: 25,
    couleur: NUIT,
    espacement: 1.4,
  });
  filetOrne(doc, y + 22, 46);

  // ── Attestation ──────────────────────────────────────────────
  const yAtteste = y + 36;
  centre(doc, "Ce certificat atteste que", yAtteste, {
    police: "times",
    style: "italic",
    taille: 12.5,
    couleur: ARDOISE,
  });

  // Le nom est la ligne qui porte le document : il prend la plus grande
  // taille qui tienne dans la largeur utile, sans jamais déborder du cadre.
  const yNom = yAtteste + 18;
  doc.setFont("times", "bolditalic");
  let tailleNom = 34;
  doc.setFontSize(tailleNom);
  while (doc.getTextWidth(nom) > 200 && tailleNom > 14) {
    tailleNom -= 1;
    doc.setFontSize(tailleNom);
  }
  doc.setTextColor(...NUIT);
  doc.text(nom, CX, yNom, { align: "center" });

  // Filet sous le nom, ajusté à sa largeur — un trait fixe sous un nom court
  // flotte dans le vide, sous un nom long il le coupe.
  const demiFilet = Math.min(112, Math.max(45, doc.getTextWidth(nom) / 2 + 12));
  doc.setDrawColor(...OR);
  doc.setLineWidth(0.5);
  doc.line(CX - demiFilet, yNom + 5, CX + demiFilet, yNom + 5);

  centre(doc, "a suivi et validé avec succès la formation", yNom + 16, {
    police: "times",
    style: "italic",
    taille: 12.5,
    couleur: ARDOISE,
  });

  // ── Titre de la formation ────────────────────────────────────
  doc.setFont("helvetica", "bold");
  let tailleTitre = 16;
  doc.setFontSize(tailleTitre);
  let lignes: string[] = doc.splitTextToSize(donnees.courseTitle, 205);
  // Au-delà de deux lignes, le titre mange la place du sceau : on réduit
  // plutôt que de laisser le bas du document se chevaucher.
  while (lignes.length > 2 && tailleTitre > 11) {
    tailleTitre -= 1;
    doc.setFontSize(tailleTitre);
    lignes = doc.splitTextToSize(donnees.courseTitle, 205);
  }
  doc.setTextColor(...NUIT);
  doc.text(lignes.slice(0, 3), CX, yNom + 28, { align: "center", lineHeightFactor: 1.35 });

  if (donnees.level) {
    centre(doc, `Niveau ${donnees.level.toLowerCase()}`, yNom + 28 + lignes.length * tailleTitre * 0.48 + 6, {
      police: "helvetica",
      style: "normal",
      taille: 9.5,
      couleur: ARDOISE,
      espacement: 0.6,
    });
  }

  // ── Bas de page : signature, sceau, date ─────────────────────
  sceau(doc, 171);

  const yLigne = 178;
  doc.setDrawColor(...OR_CLAIR);
  doc.setLineWidth(0.4);
  doc.line(26, yLigne, 96, yLigne);
  doc.line(W - 96, yLigne, W - 26, yLigne);

  centre(doc, "Pour l'organisme de formation", yLigne + 5, {
    police: "helvetica",
    style: "normal",
    taille: 8,
    couleur: ARDOISE,
    x: 61,
  });
  centre(doc, donnees.orgName, yLigne + 11, {
    police: "helvetica",
    style: "bold",
    taille: 10,
    couleur: NUIT,
    x: 61,
  });

  centre(doc, "Délivré le", yLigne + 5, {
    police: "helvetica",
    style: "normal",
    taille: 8,
    couleur: ARDOISE,
    x: W - 61,
  });
  centre(
    doc,
    date.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }),
    yLigne + 11,
    { police: "helvetica", style: "bold", taille: 10, couleur: NUIT, x: W - 61 }
  );

  // ── Identifiant ──────────────────────────────────────────────
  // Stable, et non tiré de l'horloge : deux téléchargements du même
  // certificat portaient deux numéros différents, ce qui rend toute
  // vérification impossible.
  const identifiant = identifiantCertificat(nom, donnees.courseTitle, donnees.orgName);
  centre(doc, `Certificat n° ${identifiant} · Vérifiable auprès de ${donnees.orgName}`, 197, {
    police: "helvetica",
    style: "normal",
    taille: 7.5,
    couleur: [158, 150, 132],
  });

  doc.save(`certificat-${slug(nom)}-${slug(donnees.courseTitle)}.pdf`);
}

// ─── Éléments de dessin ───────────────────────────────────────

/** Fond ivoire et filet de couleur de l'organisme en tête. */
function fond(doc: TypeJsPdf, couleur?: string) {
  doc.setFillColor(...IVOIRE);
  doc.rect(0, 0, W, H, "F");

  const rvb = versRvb(couleur);
  if (rvb) {
    doc.setFillColor(rvb[0], rvb[1], rvb[2]);
    doc.rect(0, 0, W, 4, "F");
  }
}

/** Double filet doré et équerres aux quatre coins. */
function cadre(doc: TypeJsPdf) {
  doc.setDrawColor(...OR);
  doc.setLineWidth(1.6);
  doc.rect(9, 9, W - 18, H - 18);

  doc.setDrawColor(...OR_CLAIR);
  doc.setLineWidth(0.4);
  doc.rect(13, 13, W - 26, H - 26);

  // Équerres : deux traits courts en retrait, plutôt que des pastilles
  // posées sur le trait du cadre — elles y faisaient des pâtés.
  doc.setDrawColor(...OR);
  doc.setLineWidth(0.9);
  const m = 18;
  const l = 9;
  const coins: [number, number, number, number][] = [
    [m, m, 1, 1],
    [W - m, m, -1, 1],
    [m, H - m, 1, -1],
    [W - m, H - m, -1, -1],
  ];
  for (const [x, y, dx, dy] of coins) {
    doc.line(x, y, x + l * dx, y);
    doc.line(x, y, x, y + l * dy);
  }
}

/** Deux filets séparés par un losange, sous le titre. */
function filetOrne(doc: TypeJsPdf, y: number, ecart: number) {
  doc.setDrawColor(...OR);
  doc.setLineWidth(0.5);
  doc.line(CX - ecart - 46, y, CX - ecart, y);
  doc.line(CX + ecart, y, CX + ecart + 46, y);

  doc.setFillColor(...OR);
  doc.triangle(CX, y - 2.2, CX - 2, y, CX, y + 2.2, "F");
  doc.triangle(CX, y - 2.2, CX + 2, y, CX, y + 2.2, "F");
}

/**
 * Sceau, centré entre les deux lignes de signature.
 *
 * Il est en bas et au milieu justement parce que c'est la seule bande du
 * document où aucun texte ne passe.
 */
function sceau(doc: TypeJsPdf, cy: number) {
  doc.setFillColor(...OR_PALE);
  doc.circle(CX, cy, 14.5, "F");

  doc.setDrawColor(...OR);
  doc.setLineWidth(0.7);
  doc.circle(CX, cy, 14.5, "D");

  doc.setDrawColor(...OR_CLAIR);
  doc.setLineWidth(0.35);
  doc.circle(CX, cy, 11.4, "D");

  // Couronne de points entre les deux cercles
  doc.setFillColor(...OR);
  for (let i = 0; i < 28; i++) {
    const a = (i * 2 * Math.PI) / 28;
    doc.circle(CX + 13 * Math.cos(a), cy + 13 * Math.sin(a), 0.35, "F");
  }

  // Étoile centrale à huit branches
  doc.setDrawColor(...OR);
  doc.setLineWidth(0.8);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    doc.line(CX, cy, CX + 7.2 * Math.cos(a), cy + 7.2 * Math.sin(a));
  }
  doc.setFillColor(...OR);
  doc.circle(CX, cy, 2, "F");

  // Rubans
  doc.setFillColor(...OR_CLAIR);
  doc.triangle(CX - 5, cy + 12, CX - 1.5, cy + 13.6, CX - 4.5, cy + 22, "F");
  doc.triangle(CX + 5, cy + 12, CX + 1.5, cy + 13.6, CX + 4.5, cy + 22, "F");
}

// ─── Utilitaires ──────────────────────────────────────────────

interface OptionsTexte {
  police: "helvetica" | "times";
  style: "normal" | "bold" | "italic" | "bolditalic";
  taille: number;
  couleur: readonly [number, number, number] | number[];
  espacement?: number;
  /** Centre horizontal ; par défaut celui de la page. */
  x?: number;
}

/**
 * Texte centre.
 *
 * jsPDF centre sur la largeur du texte SANS l'espacement des lettres, puis
 * ajoute cet espacement au trace : tout titre espace partait donc vers la
 * droite — le nom de l'organisme et « CERTIFICAT DE REUSSITE » n'etaient pas
 * dans l'axe du document. La largeur reelle est calculee ici, et le texte
 * pose a gauche a la bonne abscisse.
 */
function centre(doc: TypeJsPdf, texte: string, y: number, o: OptionsTexte) {
  doc.setFont(o.police, o.style);
  doc.setFontSize(o.taille);
  doc.setTextColor(o.couleur[0], o.couleur[1], o.couleur[2]);

  const espacement = o.espacement ?? 0;
  const milieu = o.x ?? CX;

  if (!espacement) {
    doc.text(texte, milieu, y, { align: "center" });
    return;
  }

  // L'espacement s'ajoute APRES chaque lettre ; la derniere ne compte pas
  // dans la largeur visible.
  const largeur = doc.getTextWidth(texte) + espacement * Math.max(0, texte.length - 1);
  doc.text(texte, milieu - largeur / 2, y, { charSpace: espacement });
}

/**
 * Charge le logo et mesure ses proportions.
 *
 * Tout échec est silencieux et sans conséquence : un certificat sans logo
 * reste un certificat, un téléchargement qui plante n'en est pas un.
 */
async function chargerLogo(
  url: string | null | undefined
): Promise<{ dataUrl: string; largeur: number; hauteur: number } | null> {
  if (!url || typeof window === "undefined") return null;
  try {
    const dataUrl = url.startsWith("data:") ? url : await versDataUrl(url);
    if (!dataUrl) return null;
    const taille = await mesurer(dataUrl);
    return taille ? { dataUrl, ...taille } : null;
  } catch {
    return null;
  }
}

async function versDataUrl(url: string): Promise<string | null> {
  const res = await fetch(url);
  if (!res.ok) return null;
  const blob = await res.blob();
  // jsPDF ne sait lire que PNG et JPEG : inutile de tenter un SVG.
  if (!/^image\/(png|jpe?g)$/i.test(blob.type)) return null;
  return await new Promise<string | null>((resoudre) => {
    const lecteur = new FileReader();
    lecteur.onload = () => resoudre(typeof lecteur.result === "string" ? lecteur.result : null);
    lecteur.onerror = () => resoudre(null);
    lecteur.readAsDataURL(blob);
  });
}

function mesurer(dataUrl: string): Promise<{ largeur: number; hauteur: number } | null> {
  return new Promise((resoudre) => {
    const img = new Image();
    img.onload = () => resoudre({ largeur: img.naturalWidth || 1, hauteur: img.naturalHeight || 1 });
    img.onerror = () => resoudre(null);
    img.src = dataUrl;
  });
}

function versRvb(hex?: string): [number, number, number] | null {
  const h = (hex ?? "").replace("#", "").trim();
  if (!/^[0-9a-f]{6}$/i.test(h)) return null;
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

/** Numéro reproductible : les mêmes données donnent toujours le même numéro. */
function identifiantCertificat(nom: string, cours: string, org: string): string {
  const source = `${nom}|${cours}|${org}`.toLowerCase();
  let h = 5381;
  for (let i = 0; i < source.length; i++) {
    h = ((h << 5) + h + source.charCodeAt(i)) >>> 0;
  }
  let g = 52711;
  for (let i = source.length - 1; i >= 0; i--) {
    g = ((g << 5) + g + source.charCodeAt(i)) >>> 0;
  }
  const bloc = (n: number) => n.toString(36).toUpperCase().padStart(7, "0").slice(-7);
  return `${bloc(h)}-${bloc(g)}`;
}

function slug(texte: string) {
  return texte
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
}
