"use client";

// ============================================================
// Génération du Certificat de Réussite PDF (client-side, jsPDF)
// ============================================================

export async function generateCertificatePdf({
  studentName,
  courseTitle,
  orgName,
  primaryColor = "#8b5cf6",
}: {
  studentName: string;
  courseTitle: string;
  orgName: string;
  primaryColor?: string;
}) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

  const W = 297;
  const H = 210;
  const rgb = hexToRgb(primaryColor);

  // Fond
  doc.setFillColor(13, 13, 18);
  doc.rect(0, 0, W, H, "F");

  // Cadre décoratif
  doc.setDrawColor(rgb.r, rgb.g, rgb.b);
  doc.setLineWidth(1.2);
  doc.rect(10, 10, W - 20, H - 20);
  doc.setLineWidth(0.3);
  doc.rect(13, 13, W - 26, H - 26);

  // Bandeau supérieur
  doc.setFillColor(rgb.r, rgb.g, rgb.b);
  doc.rect(10, 10, W - 20, 3, "F");

  // Titre
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(34);
  doc.text("CERTIFICAT DE RÉUSSITE", W / 2, 55, { align: "center" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(13);
  doc.setTextColor(180, 180, 190);
  doc.text("Ce certificat est décerné à", W / 2, 78, { align: "center" });

  // Nom de l'étudiant
  doc.setFont("times", "bolditalic");
  doc.setFontSize(30);
  doc.setTextColor(rgb.r, rgb.g, rgb.b);
  doc.text(studentName, W / 2, 96, { align: "center" });

  // Ligne décorative
  doc.setDrawColor(rgb.r, rgb.g, rgb.b);
  doc.setLineWidth(0.5);
  doc.line(W / 2 - 50, 102, W / 2 + 50, 102);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(13);
  doc.setTextColor(180, 180, 190);
  doc.text("pour avoir complété avec succès le cours", W / 2, 115, { align: "center" });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(255, 255, 255);
  const titleLines = doc.splitTextToSize(courseTitle, 220);
  doc.text(titleLines, W / 2, 128, { align: "center" });

  // Pied
  const date = new Date().toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.setTextColor(150, 150, 160);
  doc.text(`Délivré le ${date}`, 30, 180);
  doc.text(orgName, W - 30, 180, { align: "right" });

  doc.setFontSize(8);
  doc.setTextColor(110, 110, 120);
  doc.text(
    `ID : CERT-${Date.now().toString(36).toUpperCase()} · Vérifiable sur AI Darasa`,
    W / 2,
    192,
    { align: "center" }
  );

  doc.save(`certificat-${slug(courseTitle)}.pdf`);
}

function hexToRgb(hex: string) {
  const h = hex.replace("#", "");
  return {
    r: parseInt(h.substring(0, 2), 16),
    g: parseInt(h.substring(2, 4), 16),
    b: parseInt(h.substring(4, 6), 16),
  };
}

function slug(text: string) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40);
}
