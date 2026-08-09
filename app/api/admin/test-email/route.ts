import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";

export const runtime = "nodejs";

// POST /api/admin/test-email
// Envoie un email de test pour vérifier que le SMTP est correctement configuré.
// Réservé au Super Admin.

export async function POST(req: NextRequest) {
  try {
    const me = await requireUser();
    if (me.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Accès réservé au Super Admin." }, { status: 403 });
    }

    const { to } = await req.json();
    const recipient = String(to ?? me.email ?? "").trim();
    if (!recipient) {
      return NextResponse.json({ error: "Adresse de destination manquante." }, { status: 400 });
    }

    // Vérification de la configuration SMTP
    const missing: string[] = [];
    if (!process.env.SMTP_HOST) missing.push("SMTP_HOST");
    if (!process.env.SMTP_USER) missing.push("SMTP_USER");
    if (!process.env.SMTP_PASS) missing.push("SMTP_PASS");
    if (missing.length > 0) {
      return NextResponse.json({
        ok: false,
        error: `Variables SMTP manquantes : ${missing.join(", ")}. Ajoutez-les dans .env (local) et dans les variables d'environnement Vercel (production).`,
      }, { status: 500 });
    }

    // Import dynamique pour éviter de charger nodemailer dans les modules client
    const nodemailer = await import("nodemailer");
    const port = Number(process.env.SMTP_PORT ?? 465);
    const transport = nodemailer.default.createTransport({
      host:   process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });

    // Vérification de la connexion SMTP
    await transport.verify();

    // Envoi de l'email de test
    const info = await transport.sendMail({
      from:    `"AI Darasa" <${process.env.SMTP_USER}>`,
      to:      recipient,
      subject: "✅ Test SMTP — AI Darasa",
      html: `
        <div style="font-family:Arial,sans-serif;max-width:500px;margin:0 auto;padding:32px;">
          <h2 style="color:#0f1f3d;">Test SMTP réussi ✅</h2>
          <p style="color:#374151;">
            Si vous recevez cet email, la configuration SMTP d'AI Darasa fonctionne correctement.
          </p>
          <hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0;">
          <p style="color:#6b7280;font-size:12px;">
            Serveur : ${process.env.SMTP_HOST}:${process.env.SMTP_PORT ?? 465}<br>
            Expéditeur : ${process.env.SMTP_USER}
          </p>
        </div>
      `,
    });

    return NextResponse.json({
      ok: true,
      message: `Email de test envoyé à ${recipient}`,
      messageId: info.messageId,
    });

  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[TEST-EMAIL] Erreur :", err);
    return NextResponse.json({
      ok: false,
      error: `Échec SMTP : ${message}`,
    }, { status: 500 });
  }
}
