import { NextResponse } from "next/server";
import { AuthError, requireSuperAdmin } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// ============================================================
// POST /api/admin/test-email — envoi d'un email de test au Super Admin.
//
// Déclenché uniquement par le Super Admin, sur sa propre adresse. Sert à
// trancher une question qu'aucune autre vérification ne permet de régler
// sans accès aux journaux Vercel : les identifiants SMTP peuvent être
// valides et acceptés depuis un poste personnel, tout en étant refusés
// depuis les serveurs Vercel — les hébergements mutualisés bloquent
// fréquemment les IP de datacenter. L'erreur SMTP brute est renvoyée telle
// quelle, c'est elle qui nomme la cause.
// ============================================================

export async function POST() {
  try {
    const me = await requireSuperAdmin();

    const host = process.env.SMTP_HOST;
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;
    if (!host || !user || !pass) {
      return NextResponse.json(
        {
          ok: false,
          etape: "configuration",
          error:
            "Variables SMTP incomplètes sur le serveur (SMTP_HOST, SMTP_USER et SMTP_PASS sont requises).",
        },
        { status: 400 }
      );
    }

    const nodemailer = (await import("nodemailer")).default;
    const port = Number(process.env.SMTP_PORT ?? 465);
    const transport = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
      connectionTimeout: 15_000,
      socketTimeout: 15_000,
      tls: { rejectUnauthorized: false },
    });

    // Étape 1 — la connexion et l'authentification passent-elles depuis ce
    // serveur ? C'est ici qu'un blocage d'IP se manifeste.
    try {
      await transport.verify();
    } catch (e) {
      return NextResponse.json(
        {
          ok: false,
          etape: "connexion",
          error: e instanceof Error ? e.message : String(e),
          code: (e as { code?: string })?.code ?? null,
          indice:
            "La connexion SMTP échoue depuis le serveur alors qu'elle peut réussir depuis un poste personnel : Hostinger refuse probablement les IP de Vercel. Un service d'envoi transactionnel (Resend, Brevo, SendGrid) règle ce cas.",
          host,
          port,
        },
        { status: 502 }
      );
    }

    // Étape 2 — envoi réel vers l'adresse du Super Admin connecté
    try {
      const info = await transport.sendMail({
        from: `"AI Darasa" <${user}>`,
        to: me.email,
        subject: "✅ Test d'envoi — AI Darasa",
        html: `<div style="font-family:Arial,sans-serif;max-width:520px">
          <h2 style="color:#0f1f3d">L'envoi d'emails fonctionne</h2>
          <p style="color:#374151;line-height:1.6">
            Ce message confirme que la plateforme parvient à envoyer des emails
            depuis son serveur. Les notifications de validation de compte
            emprunteront exactement le même chemin.
          </p>
          <p style="color:#6b7280;font-size:13px">
            Envoyé le ${new Date().toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" })}
            via ${host}.
          </p>
        </div>`,
      });

      return NextResponse.json({
        ok: true,
        destinataire: me.email,
        messageId: info.messageId,
        accepted: info.accepted,
        rejected: info.rejected,
        indice:
          "Si rien n'arrive malgré ce succès, regardez les indésirables : l'expéditeur a besoin d'enregistrements SPF et DKIM sur le domaine.",
      });
    } catch (e) {
      return NextResponse.json(
        {
          ok: false,
          etape: "envoi",
          error: e instanceof Error ? e.message : String(e),
          code: (e as { code?: string })?.code ?? null,
        },
        { status: 502 }
      );
    }
  } catch (e) {
    if (e instanceof AuthError) {
      return NextResponse.json({ ok: false, error: e.message }, { status: 401 });
    }
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "Erreur serveur." },
      { status: 500 }
    );
  }
}
