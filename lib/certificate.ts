"use client";

// ============================================================
// Génération du Certificat de Réussite PDF (client-side, jsPDF)
// Design : fond blanc, double bordure dorée, sceau en filigrane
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
  const cx = W / 2;   // 148.5
  const cy = H / 2;   // 105

  // ── Fond blanc ────────────────────────────────────────────
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, W, H, "F");

  // ── Double bordure dorée ──────────────────────────────────
  doc.setDrawColor(201, 162, 39);
  doc.setLineWidth(2.8);
  doc.rect(8, 8, W - 16, H - 16);   // cadre extérieur

  doc.setLineWidth(0.7);
  doc.rect(13, 13, W - 26, H - 26); // cadre intérieur fin

  // Petits coins ornementaux
  const corners = [[8, 8], [W - 8, 8], [8, H - 8], [W - 8, H - 8]] as const;
  doc.setFillColor(201, 162, 39);
  for (const [x, y] of corners) {
    doc.circle(x, y, 2.5, "F");
  }

  // ── Sceau / Filigrane centré ──────────────────────────────
  // Grand cercle de fond (crème très léger)
  doc.setFillColor(252, 248, 234);
  doc.setDrawColor(218, 185, 100);
  doc.setLineWidth(0.5);
  doc.circle(cx, cy, 57, "FD");

  // Cercle intérieur décoratif
  doc.setDrawColor(210, 178, 92);
  doc.setLineWidth(0.4);
  doc.circle(cx, cy, 38, "D");

  // Couronne de laurier gauche
  doc.setFillColor(200, 168, 78);
  for (let i = 0; i < 10; i++) {
    const angle = ((160 + i * 14) * Math.PI) / 180;
    const r = 47;
    const x = cx + r * Math.cos(angle);
    const y = cy + r * Math.sin(angle);
    doc.ellipse(x, y, 4.2, 2.2, "F");
  }

  // Couronne de laurier droite
  for (let i = 0; i < 10; i++) {
    const angle = ((20 - i * 14) * Math.PI) / 180;
    const r = 47;
    const x = cx + r * Math.cos(angle);
    const y = cy + r * Math.sin(angle);
    doc.ellipse(x, y, 4.2, 2.2, "F");
  }

  // Toque (graduation cap) – stylisée
  const gx = cx;
  const gy = cy - 8;
  doc.setFillColor(192, 152, 48);

  // Plateau horizontal de la toque
  doc.rect(gx - 18, gy - 11, 36, 5, "F");

  // Corps de la toque
  doc.rect(gx - 11, gy - 7, 22, 14, "F");

  // Bouton au sommet
  doc.circle(gx, gy - 13, 1.8, "F");

  // Ficelle du pompon
  doc.setDrawColor(175, 135, 40);
  doc.setLineWidth(0.7);
  doc.line(gx + 3, gy - 11, gx + 10, gy - 5);
  doc.line(gx + 10, gy - 5, gx + 10, gy + 2);
  doc.circle(gx + 10, gy + 3, 1.2, "F");

  // Parchemin en dessous
  doc.setFillColor(218, 185, 100);
  doc.rect(cx - 9, gy + 9, 18, 8, "F");
  doc.setFillColor(240, 215, 148);
  doc.rect(cx - 7, gy + 7, 14, 10, "F");
  doc.setDrawColor(200, 168, 82);
  doc.setLineWidth(0.3);
  doc.line(cx - 5, gy + 10, cx + 5, gy + 10);
  doc.line(cx - 4, gy + 13, cx + 4, gy + 13);

  // Étoile au sommet du sceau
  doc.setFillColor(201, 162, 39);
  doc.circle(cx, cy - 53, 2.5, "F");
  // Petits rayons de l'étoile
  for (let i = 0; i < 4; i++) {
    const a = (i * 90 * Math.PI) / 180;
    doc.setLineWidth(0.6);
    doc.setDrawColor(201, 162, 39);
    doc.line(
      cx + 2.5 * Math.cos(a),
      cy - 53 + 2.5 * Math.sin(a),
      cx + 4.5 * Math.cos(a),
      cy - 53 + 4.5 * Math.sin(a)
    );
  }

  // ── CERTIFICAT DE RÉUSSITE ────────────────────────────────
  doc.setFont("helvetica", "bold");
  doc.setFontSize(26);
  doc.setTextColor(55, 42, 8);
  doc.text("CERTIFICAT DE RÉUSSITE", cx, 38, { align: "center" });

  // Filets dorés flanquant le titre
  doc.setDrawColor(201, 162, 39);
  doc.setLineWidth(0.6);
  doc.line(22, 43, cx - 65, 43);
  doc.line(cx + 65, 43, W - 22, 43);

  // ── "ce diplôme atteste que" ──────────────────────────────
  doc.setFont("times", "italic");
  doc.setFontSize(12);
  doc.setTextColor(110, 92, 55);
  doc.text("ce diplôme atteste que", cx, 60, { align: "center" });

  // ── Nom de l'étudiant ─────────────────────────────────────
  doc.setFont("times", "bolditalic");
  doc.setFontSize(32);
  doc.setTextColor(40, 28, 4);
  doc.text(studentName, cx, 82, { align: "center" });

  // Ligne décorative sous le nom
  doc.setDrawColor(201, 162, 39);
  doc.setLineWidth(0.9);
  doc.line(cx - 58, 87, cx + 58, 87);

  // ── "pour avoir complété avec succès le cours" ────────────
  doc.setFont("times", "italic");
  doc.setFontSize(12);
  doc.setTextColor(110, 92, 55);
  doc.text("pour avoir complété avec succès le cours", cx, 100, { align: "center" });

  // ── Titre du cours ────────────────────────────────────────
  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.setTextColor(50, 37, 6);
  const titleLines = doc.splitTextToSize(courseTitle, 195);
  doc.text(titleLines, cx, 115, { align: "center" });

  // ── Pied de page ──────────────────────────────────────────
  const date = new Date().toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const footY = 168;

  // Ligne signature gauche
  doc.setDrawColor(180, 148, 58);
  doc.setLineWidth(0.4);
  doc.line(25, footY, 95, footY);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(118, 98, 50);
  doc.text("Formateur · Directeur pédagogique", 60, footY + 5, { align: "center" });
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(55, 42, 8);
  doc.text(orgName, 60, footY + 11, { align: "center" });

  // Date (centre)
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(100, 84, 42);
  doc.text(`Délivré le ${date}`, cx, footY + 8, { align: "center" });

  // Ligne signature droite
  doc.setDrawColor(180, 148, 58);
  doc.line(W - 95, footY, W - 25, footY);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(118, 98, 50);
  doc.text("Cachet officiel", W - 60, footY + 5, { align: "center" });

  // ── Identifiant unique ────────────────────────────────────
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(158, 138, 88);
  doc.text(
    `ID : CERT-${Date.now().toString(36).toUpperCase()} · Vérifiable sur AI Darasa`,
    cx,
    193,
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
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 40);
}
