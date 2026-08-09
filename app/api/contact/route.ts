import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { getIp, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  // Rate-limiting : 3 messages par IP sur 10 minutes
  const ip = getIp(req);
  if (!rateLimit(`contact:${ip}`, 3, 10 * 60_000)) {
    return NextResponse.json(
      { error: "Trop de messages envoyés. Réessayez dans quelques minutes." },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const name    = String(body.name    ?? "").trim().slice(0, 100);
    const email   = String(body.email   ?? "").trim().slice(0, 200);
    const subject = String(body.subject ?? "").trim().slice(0, 200);
    const message = String(body.message ?? "").trim().slice(0, 5000);

    if (!name || !email || !message) {
      return NextResponse.json({ error: "Champs obligatoires manquants." }, { status: 400 });
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return NextResponse.json({ error: "Adresse email invalide." }, { status: 400 });
    }

    const smtpConfigured =
      process.env.SMTP_HOST &&
      process.env.SMTP_USER &&
      process.env.SMTP_PASS;

    if (smtpConfigured) {
      const port = Number(process.env.SMTP_PORT ?? 465);
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port,
        secure: port === 465,
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      });

      const dest = process.env.CONTACT_EMAIL ?? process.env.SMTP_USER!;
      const subjectLine = `[Contact] ${subject || "Nouveau message"} — ${name}`;

      await transporter.sendMail({
        from: `"AI Darasa" <${process.env.SMTP_USER}>`,
        replyTo: `"${name}" <${email}>`,
        to: dest,
        subject: subjectLine,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px;">
            <h2 style="color: #0f1f3d;">Nouveau message de contact</h2>
            <table style="width:100%; border-collapse:collapse; margin-bottom:16px;">
              <tr><td style="padding:6px 0; color:#6b7280; width:80px;">Nom</td><td style="padding:6px 0; font-weight:600;">${escHtml(name)}</td></tr>
              <tr><td style="padding:6px 0; color:#6b7280;">Email</td><td style="padding:6px 0;"><a href="mailto:${escHtml(email)}">${escHtml(email)}</a></td></tr>
              <tr><td style="padding:6px 0; color:#6b7280;">Sujet</td><td style="padding:6px 0;">${escHtml(subject || "—")}</td></tr>
            </table>
            <div style="background:#f9fafb; border-left:4px solid #f97316; padding:16px; border-radius:4px;">
              <p style="margin:0; white-space:pre-wrap; color:#374151;">${escHtml(message)}</p>
            </div>
            <hr style="margin:24px 0; border-color:#e5e7eb;" />
            <p style="font-size:12px; color:#9ca3af;">Message envoyé via le formulaire de contact AI Darasa</p>
          </div>
        `,
        text: `Nom: ${name}\nEmail: ${email}\nSujet: ${subject || "—"}\n\n${message}`,
      });
    } else {
      console.log("[CONTACT] (SMTP non configuré — ajoutez SMTP_HOST/SMTP_USER/SMTP_PASS dans .env)", {
        name, email, subject, message: message.slice(0, 100), date: new Date().toISOString(),
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[CONTACT] Erreur:", err);
    return NextResponse.json({ error: "Erreur lors de l'envoi. Veuillez réessayer." }, { status: 500 });
  }
}

function escHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
