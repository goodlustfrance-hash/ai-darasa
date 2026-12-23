// Service d'envoi d'emails transactionnels AI Darasa
// Utilise nodemailer + SMTP Hostinger

import { adresseApprenant, type Formation } from "@/lib/adresse-apprenant";
import nodemailer from "nodemailer";
import { getDb, schema } from "@/lib/db";

const APP_URL   = (process.env.NEXT_PUBLIC_APP_URL ?? "https://aidarasa.com").replace(/\/$/, "");
// Pour les emails, toujours utiliser l'URL de production (localhost ne fonctionne pas dans les clients mail)
const EMAIL_BASE_URL = APP_URL.includes("localhost") ? "https://aidarasa.com" : APP_URL;
const SMTP_FROM = `"AI Darasa" <${process.env.SMTP_USER ?? "contact@aidarasa.com"}>`;

// Destinataires administrateurs (toujours notifiés des nouvelles inscriptions)
const ADMIN_NOTIFY = ["contact@aidarasa.com", "goodlustfrance@gmail.com"];

// ─── Transport ────────────────────────────────────────────────────────────────

function getTransport() {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) return null;
  const port = Number(process.env.SMTP_PORT ?? 465);
  return nodemailer.createTransport({
    host:             process.env.SMTP_HOST,
    port,
    secure:           port === 465,   // SSL direct sur 465, STARTTLS sur 587
    auth:             { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    connectionTimeout: 15_000,        // 15 s max pour établir la connexion
    socketTimeout:    15_000,
    tls: {
      rejectUnauthorized: false,      // compatible avec tous les certificats Hostinger
    },
  });
}

/**
 * Envoi à UN destinataire.
 *
 * Un message adressé à plusieurs personnes ne part pas du tout dès qu'une
 * seule adresse est refusée par le serveur SMTP : les administrateurs ne
 * recevaient rien à cause d'une adresse de la liste, alors que l'étudiant —
 * destinataire unique — recevait bien la sienne. Chaque adresse a donc
 * maintenant son propre message, et un refus n'emporte que celui-là.
 */
/**
 * Journal des envois.
 *
 * « L'organisation n'a pas reçu le mail » était une question sans réponse :
 * la seule trace d'un envoi était une ligne de console que personne ne lit,
 * et rien ne permettait de distinguer un message jamais parti d'un message
 * parti puis classé en indésirables. Chaque tentative laisse maintenant une
 * ligne en base, consultable depuis le panneau Super Admin.
 *
 * Le journal ne doit jamais faire échouer un envoi : toute erreur d'écriture
 * est avalée.
 */
async function journaliser(
  destinataire: string,
  sujet: string,
  resultat: "envoye" | "echec" | "non-configure",
  details?: Record<string, unknown>
) {
  try {
    const db = getDb();
    if (!db) return;
    await db.insert(schema.auditLog).values({
      actorId: null,
      action: `email.${resultat}`,
      targetType: "email",
      targetId: destinataire.slice(0, 190),
      metadata: { sujet, ...details },
    });
  } catch {
    // Sans journal, l'envoi reste l'essentiel.
  }
}

/** Le site sait-il envoyer des courriels ? Sans cela, un envoi ne lève pas : il ne part pas. */
export function courrielConfigure(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

async function sendOne(to: string, subject: string, html: string, replyTo?: string) {
  const t = getTransport();
  if (!t) {
    console.warn("[EMAIL] SMTP non configuré — email non envoyé :", subject, to);
    await journaliser(to, subject, "non-configure");
    return;
  }
  try {
    const info = await t.sendMail({ from: SMTP_FROM, to, subject, html, ...(replyTo ? { replyTo } : {}) });
    console.log("[EMAIL] ✓ Envoyé :", subject, "→", to, "| id:", info.messageId);
    // `accepted` et `rejected` viennent du serveur SMTP lui-même : c'est la
    // seule preuve qu'il a bien pris le message en charge pour CETTE adresse.
    await journaliser(to, subject, "envoye", {
      messageId: info.messageId ?? null,
      acceptes: info.accepted ?? null,
      refuses: info.rejected ?? null,
      reponse: typeof info.response === "string" ? info.response.slice(0, 300) : null,
    });
  } catch (err) {
    console.error("[EMAIL] ✗ Échec envoi :", subject, "→", to, err);
    await journaliser(to, subject, "echec", {
      erreur: err instanceof Error ? err.message : String(err),
      code: (err as { code?: string })?.code ?? null,
    });
    throw err;
  }
}

async function send(to: string | string[], subject: string, html: string) {
  const destinataires = (Array.isArray(to) ? to : [to]).filter(Boolean);
  if (destinataires.length === 1) return sendOne(destinataires[0], subject, html);

  const resultats = await Promise.allSettled(
    destinataires.map((adresse) => sendOne(adresse, subject, html))
  );
  const echecs = resultats.filter((r) => r.status === "rejected").length;
  if (echecs === destinataires.length) {
    throw new Error(`Aucun des ${destinataires.length} destinataires n'a pu être joint.`);
  }
  if (echecs > 0) {
    console.warn(`[EMAIL] ${echecs}/${destinataires.length} destinataires en échec :`, subject);
  }
}

// ─── Template de base ─────────────────────────────────────────────────────────

function tpl(title: string, body: string, cta?: { label: string; href: string }, apres = "") {
  const ctaBtn = cta ? `
    <div style="text-align:center;margin:32px 0;">
      <a href="${cta.href}"
         style="background:#f97316;color:#ffffff;text-decoration:none;
                padding:14px 32px;border-radius:999px;font-weight:700;
                font-size:15px;display:inline-block;">
        ${cta.label}
      </a>
    </div>` : "";

  return `<!DOCTYPE html>
<html lang="fr">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:32px 16px;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">

        <!-- En-tête -->
        <tr>
          <td style="background:#ffffff;border-radius:16px 16px 0 0;padding:32px 32px 20px;text-align:center;border-bottom:3px solid #f97316;">
            <img src="${EMAIL_BASE_URL}/logo.png" alt="AI Darasa" height="100"
                 style="height:100px;width:auto;max-width:260px;display:block;margin:0 auto 10px;">
            <p style="margin:0;color:#6b7280;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;font-weight:600;">
              Plateforme E-Learning IA
            </p>
          </td>
        </tr>

        <!-- Corps -->
        <tr>
          <td style="background:#ffffff;padding:40px 40px 32px;border-left:1px solid #e2e8f0;border-right:1px solid #e2e8f0;">
            <h1 style="margin:0 0 16px;color:#0f1f3d;font-size:22px;font-weight:800;line-height:1.3;">${title}</h1>
            ${body}
            ${ctaBtn}
            ${apres}
          </td>
        </tr>

        <!-- Pied -->
        <tr>
          <td style="background:#0a1628;border-radius:0 0 16px 16px;padding:20px 40px;text-align:center;">
            <p style="margin:0;color:#475569;font-size:12px;">
              © ${new Date().getFullYear()} AI Darasa · Tous droits réservés
            </p>
            <p style="margin:6px 0 0;font-size:11px;color:#334155;">
              <a href="${EMAIL_BASE_URL}" style="color:#f97316;text-decoration:none;">aidarasa.com</a>
              &nbsp;·&nbsp;
              <a href="mailto:contact@aidarasa.com" style="color:#64748b;text-decoration:none;">contact@aidarasa.com</a>
            </p>
          </td>
        </tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function row(label: string, value: string) {
  return `<tr>
    <td style="padding:6px 0;color:#64748b;font-size:13px;white-space:nowrap;width:130px;">${label}</td>
    <td style="padding:6px 0;color:#0f1f3d;font-size:13px;font-weight:600;">${esc(value)}</td>
  </tr>`;
}

/**
 * Lien vers un écran de l'application, en passant par la connexion.
 *
 * Un lien direct s'ouvre avec la session déjà présente dans le navigateur.
 * Le Super Admin qui vient de valider un compte, puis clique sur le lien
 * envoyé à l'organisation, retombait donc sur SON propre tableau de bord —
 * et croyait à un défaut de cloisonnement. La connexion tranche : chacun
 * arrive sur l'espace du compte avec lequel il s'identifie.
 */
function lienConnexion(chemin: string) {
  return `${EMAIL_BASE_URL}/login?next=${encodeURIComponent(chemin)}`;
}

function esc(s: string) {
  return s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}

function roleLabel(role: string) {
  if (role === "PRO_ADMIN")  return "Admin PRO";
  if (role === "STUDENT")    return "Étudiant";
  if (role === "SUPER_ADMIN") return "Super Admin";
  return role;
}

// ─── Emails publics ───────────────────────────────────────────────────────────

/** Envoyé à l'utilisateur juste après son inscription (compte en attente) */
export async function emailCompteEnAttente(opts: {
  to: string;
  name: string;
  role: string;
  orgName?: string;
  /** Code d'inscription de l'organisation rejointe (slug) */
  orgCode?: string;
  /** Formation à l'origine de l'inscription */
  courseTitle?: string;
}) {
  const isPro = opts.role === "PRO_ADMIN";
  const subject = "Votre demande d'inscription AI Darasa — en attente de validation";

  const codeBlock = opts.orgCode ? `
    <div style="background:#eff6ff;border-left:4px solid #3b82f6;border-radius:0 8px 8px 0;padding:16px 20px;margin:0 0 24px;">
      <p style="margin:0;color:#1e40af;font-size:13px;font-weight:700;">Votre code d'organisation</p>
      <p style="margin:8px 0 0;">
        <code style="background:#ffffff;border:1px solid #bfdbfe;border-radius:6px;
                     padding:6px 12px;font-size:15px;font-weight:700;color:#1e3a8a;">${esc(opts.orgCode)}</code>
      </p>
      <p style="margin:8px 0 0;color:#1d4ed8;font-size:12px;line-height:1.6;">
        Conservez-le : il identifie votre organisation lors de vos prochaines démarches.
      </p>
    </div>` : "";

  const body = `
    <p style="color:#374151;font-size:15px;line-height:1.7;margin:0 0 20px;">
      Bonjour <strong>${esc(opts.name)}</strong>,
    </p>
    <p style="color:#374151;font-size:15px;line-height:1.7;margin:0 0 24px;">
      Votre demande de création de compte <strong>${roleLabel(opts.role)}</strong>
      ${opts.orgName ? `pour l'organisation <strong>${esc(opts.orgName)}</strong>` : ""}
      a bien été enregistrée sur la plateforme AI Darasa.
    </p>

    <div style="background:#fff7ed;border-left:4px solid #f97316;border-radius:0 8px 8px 0;padding:16px 20px;margin:0 0 24px;">
      <p style="margin:0;color:#92400e;font-size:14px;font-weight:600;">⏳ Validation en cours</p>
      <p style="margin:6px 0 0;color:#b45309;font-size:13px;line-height:1.6;">
        ${isPro
          ? "Un Super Admin doit valider votre compte. Vous recevrez un email dès que votre accès sera activé."
          : "Votre formateur doit valider votre compte. Vous recevrez un email dès que votre accès sera activé."}
      </p>
    </div>

    ${codeBlock}

    <table cellpadding="0" cellspacing="0" style="width:100%;background:#f8fafc;border-radius:10px;padding:16px;margin:0 0 24px;">
      <tbody>
        ${row("Nom", opts.name)}
        ${row("Email", opts.to)}
        ${row("Rôle", roleLabel(opts.role))}
        ${opts.orgName ? row("Organisation", opts.orgName) : ""}
        ${opts.courseTitle ? row("Formation demandée", opts.courseTitle) : ""}
      </tbody>
    </table>

    <p style="color:#6b7280;font-size:13px;line-height:1.6;margin:0;">
      Si vous n'avez pas effectué cette inscription, ignorez cet email ou contactez-nous à
      <a href="mailto:contact@aidarasa.com" style="color:#f97316;">contact@aidarasa.com</a>.
    </p>`;

  const html = tpl("Demande d'inscription reçue !", body);
  await send(opts.to, subject, html);
}

/**
 * Envoyé aux admins à chaque nouvelle inscription.
 *
 * `approvers` : adresses des Admin PRO de l'organisation concernée. Un
 * étudiant est validé par l'Admin PRO de son organisation, pas par le Super
 * Admin — sans cette liste, la personne censée approuver n'était jamais
 * prévenue et la demande restait en attente indéfiniment.
 */
export async function emailNouvelleInscription(opts: {
  name: string;
  email: string;
  role: string;
  orgName?: string;
  approvers?: string[];
  /** L'organisation visée n'a plus aucun Admin PRO actif */
  sansAdministrateur?: boolean;
  /** La validation revient au Super Admin (compte PRO, ou étudiant sans organisation) */
  validationSuperAdmin?: boolean;
}) {
  const subject = `🔔 Nouvelle inscription — ${opts.name} (${roleLabel(opts.role)})`;

  const alerte = opts.sansAdministrateur ? `
    <div style="background:#fef2f2;border-left:4px solid #ef4444;border-radius:0 8px 8px 0;padding:16px 20px;margin:0 0 24px;">
      <p style="margin:0;color:#991b1b;font-size:13px;font-weight:700;">Aucun administrateur actif</p>
      <p style="margin:6px 0 0;color:#b91c1c;font-size:13px;line-height:1.6;">
        Cette organisation n'a plus de compte Admin PRO en activité : personne
        sur place ne peut valider cette demande. Elle est à traiter depuis le
        panneau Super Admin.
      </p>
    </div>` : "";

  const body = `
    <p style="color:#374151;font-size:15px;line-height:1.7;margin:0 0 20px;">
      Une nouvelle demande d'inscription vient d'être soumise sur la plateforme.
    </p>

    ${alerte}

    <table cellpadding="0" cellspacing="0" style="width:100%;background:#f8fafc;border-radius:10px;padding:16px;margin:0 0 28px;">
      <tbody>
        ${row("Nom",          opts.name)}
        ${row("Email",        opts.email)}
        ${row("Rôle",         roleLabel(opts.role))}
        ${opts.orgName ? row("Organisation", opts.orgName) : ""}
        ${row("Date",         new Date().toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" }))}
      </tbody>
    </table>

    <p style="color:#374151;font-size:14px;margin:0 0 4px;">
      Rendez-vous sur le panneau d'administration pour valider ou refuser ce compte :
    </p>`;

  // Un étudiant rattaché à un organisme est validé côté Admin PRO ; un compte
  // PRO et un étudiant sans organisme le sont côté Super Admin. Le lien doit
  // mener au bon panneau, sinon le destinataire tombe sur une page à laquelle
  // il n'a pas accès. Une organisation privée d'administrateur bascule elle
  // aussi côté Super Admin.
  const cotePlateforme =
    opts.validationSuperAdmin || opts.sansAdministrateur || opts.role !== "STUDENT";
  // Deux messages, pas un seul adressé à tout le monde.
  //
  // Le même message partait aux adresses de la plateforme ET à l'organisme,
  // avec un unique lien d'action — celui du panneau de l'organisme, que le
  // Super Admin ne peut pas utiliser. Chacun reçoit maintenant SON message,
  // vers SON écran ; et un envoi qui échoue d'un côté ne se confond plus
  // avec l'autre dans le journal.
  const plateforme = ADMIN_NOTIFY.filter(Boolean);
  const organisme = (opts.approvers ?? [])
    .map((a) => (a ?? "").trim())
    .filter(Boolean)
    .filter(
      (a, i, tous) => tous.findIndex((x) => x.toLowerCase() === a.toLowerCase()) === i
    )
    // Une adresse déjà servie côté plateforme ne reçoit pas deux fois.
    .filter((a) => !plateforme.some((x) => x.toLowerCase() === a.toLowerCase()));

  const versPlateforme = tpl("Nouvelle demande d'inscription", body, {
    label: "Me connecter pour valider →",
    href: lienConnexion("/admin-super/approvals"),
  });

  const envois: Promise<void>[] = [send(plateforme, subject, versPlateforme)];

  if (organisme.length > 0) {
    const versOrganisme = tpl("Nouvelle demande d'inscription", body, {
      label: "Me connecter pour valider →",
      href: lienConnexion(cotePlateforme ? "/admin-super/approvals" : "/admin-pro/approvals"),
    });
    envois.push(send(organisme, subject, versOrganisme));
  } else if (opts.role === "STUDENT") {
    // Aucune adresse côté organisme : le dire, plutôt que de laisser croire
    // que le message est parti et s'est perdu.
    console.warn("[EMAIL] Inscription de", opts.email, "— aucun destinataire côté organisme.");
    await journaliser(
      "(organisme sans destinataire)",
      subject,
      "echec",
      { erreur: "Aucun Admin PRO actif ni adresse de contact pour cette organisation.", organisation: opts.orgName ?? null }
    );
  }

  // `allSettled` : l'échec d'un côté ne doit pas empêcher l'autre de partir.
  const resultats = await Promise.allSettled(envois);
  const echecs = resultats.filter((r) => r.status === "rejected");
  if (echecs.length === resultats.length && resultats.length > 0) {
    throw new Error("Aucune notification d'inscription n'a pu être envoyée.");
  }
}

/** Envoyé à l'utilisateur quand son compte est validé */
export async function emailCompteValide(opts: {
  to: string;
  name: string;
  role: string;
  orgName?: string;
  courses?: string[];
}) {
  const subject = "✅ Votre compte AI Darasa est activé — Bienvenue !";
  const isPro = opts.role === "PRO_ADMIN";
  const dashHref = isPro ? `${EMAIL_BASE_URL}/admin-pro` : `${EMAIL_BASE_URL}/student`;

  const coursesSection = opts.courses?.length ? `
    <div style="background:#f0fdf4;border-left:4px solid #22c55e;border-radius:0 8px 8px 0;padding:16px 20px;margin:0 0 24px;">
      <p style="margin:0 0 8px;color:#15803d;font-size:13px;font-weight:700;">Formations accordées :</p>
      <ul style="margin:0;padding-left:18px;color:#166534;font-size:13px;line-height:1.8;">
        ${opts.courses.map(c => `<li>${esc(c)}</li>`).join("")}
      </ul>
    </div>` : "";

  const body = `
    <p style="color:#374151;font-size:15px;line-height:1.7;margin:0 0 20px;">
      Bonjour <strong>${esc(opts.name)}</strong>,
    </p>

    <div style="background:#f0fdf4;border-left:4px solid #22c55e;border-radius:0 8px 8px 0;padding:16px 20px;margin:0 0 24px;">
      <p style="margin:0;color:#15803d;font-size:14px;font-weight:700;">🎉 Compte activé avec succès</p>
      <p style="margin:6px 0 0;color:#166534;font-size:13px;line-height:1.6;">
        Votre compte <strong>${roleLabel(opts.role)}</strong>
        ${opts.orgName ? `pour l'organisation <strong>${esc(opts.orgName)}</strong>` : ""}
        a été validé. Vous pouvez maintenant vous connecter à la plateforme.
      </p>
    </div>

    ${coursesSection}

    <table cellpadding="0" cellspacing="0" style="width:100%;background:#f8fafc;border-radius:10px;padding:16px;margin:0 0 24px;">
      <tbody>
        ${row("Nom",   opts.name)}
        ${row("Email", opts.to)}
        ${row("Rôle",  roleLabel(opts.role))}
        ${opts.orgName ? row("Organisation", opts.orgName) : ""}
      </tbody>
    </table>

    <p style="color:#6b7280;font-size:13px;margin:0;">
      Besoin d'aide ? Contactez-nous :
      <a href="mailto:contact@aidarasa.com" style="color:#f97316;">contact@aidarasa.com</a>
    </p>`;

  const html = tpl("Votre compte est activé !", body, {
    label: isPro ? "Me connecter à mon espace Admin →" : "Me connecter à mes cours →",
    href:  lienConnexion(dashHref.replace(EMAIL_BASE_URL, "")),
  });

  await send(opts.to, subject, html);
}

/**
 * Envoyé aux formateurs quand un étudiant déjà inscrit demande l'accès à
 * une formation depuis le catalogue.
 *
 * Seule la création de COMPTE déclenchait un email. Une demande de formation
 * n'en déclenchait aucun : elle apparaissait dans l'écran « Validations » que
 * personne n'avait de raison d'ouvrir, et l'étudiant attendait sans que le
 * formateur sache seulement qu'il y avait quelque chose à valider.
 */
export async function emailDemandeFormation(opts: {
  /** Adresses des Admin PRO de l'organisation propriétaire du cours */
  approvers: string[];
  studentName: string;
  studentEmail: string;
  courseTitle: string;
  orgName?: string;
  /** Règlement déclaré par l'étudiant sur une formation payante */
  paiement?: {
    montant: number;
    devise: string;
    moyen: string;
    reference?: string | null;
  } | null;
}) {
  // Les adresses de la plateforme sont ajoutées d'office, comme pour une
  // nouvelle inscription. Sans elles, une déclaration de règlement ne
  // partait qu'aux formateurs de l'organisme : le Super Admin — qui est le
  // recours quand l'organisme tarde, et qui l'a demandé — n'était
  // jamais prévenu. Et si l'organisme n'a plus aucun destinataire valide,
  // le message partait dans le vide.
  const destinataires = ADMIN_NOTIFY.concat(opts.approvers)
    .map((adresse) => (adresse ?? "").trim())
    .filter(Boolean)
    .filter(
      (adresse, i, tous) =>
        tous.findIndex((a) => a.toLowerCase() === adresse.toLowerCase()) === i
    );
  if (destinataires.length === 0) {
    console.warn("[EMAIL] Demande de formation : aucun destinataire —", opts.courseTitle);
    return;
  }

  const p = opts.paiement;
  const subject = p
    ? `💰 Paiement déclaré — ${opts.studentName} · ${opts.courseTitle}`
    : `📚 Demande d'accès — ${opts.studentName} · ${opts.courseTitle}`;

  // Sans ce rappel, le formateur ouvrait l'accès sans savoir qu'un règlement
  // était annoncé — ni lequel vérifier sur son relevé.
  const encartPaiement = p
    ? `<div style="background:#fff7ed;border-left:4px solid #f97316;border-radius:0 8px 8px 0;padding:16px 20px;margin:0 0 24px;">
        <p style="margin:0;color:#92400e;font-size:14px;font-weight:700;">Formation payante — règlement à vérifier</p>
        <p style="margin:6px 0 0;color:#b45309;font-size:13px;line-height:1.6;">
          L'étudiant déclare avoir réglé <strong>${p.montant} ${esc(p.devise)}</strong>.
          Vérifiez la réception sur votre compte avant d'ouvrir l'accès : la
          plateforme n'encaisse rien et ne peut rien constater à votre place.
        </p>
      </div>`
    : "";

  const body = `
    <p style="color:#374151;font-size:15px;line-height:1.7;margin:0 0 20px;">
      Un de vos étudiants demande l'accès à une formation de votre catalogue.
    </p>

    ${encartPaiement}

    <table cellpadding="0" cellspacing="0" style="width:100%;background:#f8fafc;border-radius:10px;padding:16px;margin:0 0 28px;">
      <tbody>
        ${row("Étudiant", opts.studentName)}
        ${row("Email", opts.studentEmail)}
        ${row("Formation", opts.courseTitle)}
        ${opts.orgName ? row("Organisation", opts.orgName) : ""}
        ${p ? row("Montant annoncé", `${p.montant} ${p.devise}`) : ""}
        ${p ? row("Moyen de règlement", MOYENS_LABEL[p.moyen] ?? p.moyen) : ""}
        ${p?.reference ? row("Référence", p.reference) : ""}
        ${row("Date", new Date().toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" }))}
      </tbody>
    </table>

    <p style="color:#374151;font-size:14px;margin:0 0 4px;">
      Son compte est déjà validé : il ne lui manque que l'ouverture de cette formation.
    </p>`;

  const html = tpl("Demande d'accès à une formation", body, {
    label: "Me connecter pour ouvrir l'accès →",
    href: lienConnexion("/admin-pro/approvals"),
  });

  await send(destinataires, subject, html);
}

/**
 * Envoyé à un étudiant déjà actif quand son formateur lui ouvre une
 * formation supplémentaire (demande faite depuis le catalogue).
 */
export async function emailAccesFormation(opts: {
  to: string;
  name: string;
  courseTitle: string;
}) {
  const subject = `✅ Accès accordé — ${opts.courseTitle}`;

  const body = `
    <p style="color:#374151;font-size:15px;line-height:1.7;margin:0 0 20px;">
      Bonjour <strong>${esc(opts.name)}</strong>,
    </p>

    <div style="background:#f0fdf4;border-left:4px solid #22c55e;border-radius:0 8px 8px 0;padding:16px 20px;margin:0 0 24px;">
      <p style="margin:0;color:#15803d;font-size:14px;font-weight:700;">🎉 Votre accès est ouvert</p>
      <p style="margin:6px 0 0;color:#166534;font-size:13px;line-height:1.6;">
        Votre formateur vous a donné accès à la formation
        <strong>${esc(opts.courseTitle)}</strong>. Elle vous attend dans votre espace.
      </p>
    </div>`;

  const html = tpl("Nouvelle formation accessible", body, {
    label: "Commencer la formation →",
    href: lienConnexion("/student"),
  });

  await send(opts.to, subject, html);
}

// ─── Abonnements ──────────────────────────────────────────────────────────────

const MOYENS_LABEL: Record<string, string> = {
  transfer: "Virement bancaire",
  mobile_money: "Mobile money",
  card: "Carte bancaire",
  paypal: "PayPal",
  cash: "Espèces, en main propre",
};

/**
 * Envoyé à la plateforme dès qu'une organisation demande un abonnement.
 *
 * Rien ne partait : la demande naissait en base et attendait que quelqu'un
 * ouvre l'écran « Abonnements ». Une organisation pouvait donc régler un
 * virement sans que personne ne sache qu'il fallait activer son accès.
 */
export async function emailDemandeAbonnement(opts: {
  orgName: string;
  plan: string;
  periode: string;
  montant: string;
  moyen: string;
  reference?: string | null;
  demandeur?: string;
  /** La demande accompagne une inscription pas encore validée */
  aLInscription?: boolean;
}) {
  const subject = `💳 Demande d'abonnement — ${opts.orgName} (${opts.plan})`;

  const contexte = opts.aLInscription
    ? `<div style="background:#eff6ff;border-left:4px solid #3b82f6;border-radius:0 8px 8px 0;padding:16px 20px;margin:0 0 24px;">
        <p style="margin:0;color:#1e40af;font-size:13px;font-weight:700;">Demande jointe à une inscription</p>
        <p style="margin:6px 0 0;color:#1d4ed8;font-size:13px;line-height:1.6;">
          Le compte administrateur de cette organisation attend encore votre
          validation. Validez-le d'abord, puis activez l'abonnement.
        </p>
      </div>`
    : "";

  const body = `
    <p style="color:#374151;font-size:15px;line-height:1.7;margin:0 0 20px;">
      Une organisation vient de choisir une formule.
    </p>

    ${contexte}

    <table cellpadding="0" cellspacing="0" style="width:100%;background:#f8fafc;border-radius:10px;padding:16px;margin:0 0 28px;">
      <tbody>
        ${row("Organisation", opts.orgName)}
        ${row("Formule", opts.plan)}
        ${row("Périodicité", opts.periode)}
        ${row("Montant", opts.montant)}
        ${row("Règlement", MOYENS_LABEL[opts.moyen] ?? opts.moyen)}
        ${opts.reference ? row("Référence", opts.reference) : ""}
        ${opts.demandeur ? row("Demandé par", opts.demandeur) : ""}
        ${row("Date", new Date().toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" }))}
      </tbody>
    </table>

    <p style="color:#374151;font-size:14px;margin:0 0 4px;">
      L'accès aux outils reste fermé tant que l'abonnement n'est pas activé.
    </p>`;

  const html = tpl("Nouvelle demande d'abonnement", body, {
    label: "Me connecter pour activer →",
    href: lienConnexion("/admin-super/subscriptions"),
  });

  await send(ADMIN_NOTIFY, subject, html);
}

/** Accusé de réception envoyé à l'organisation qui vient de souscrire. */
export async function emailAbonnementRecu(opts: {
  to: string[];
  orgName: string;
  plan: string;
  montant: string;
  moyen: string;
}) {
  const destinataires = opts.to.filter(Boolean);
  if (destinataires.length === 0) return;

  const subject = `Votre demande d'abonnement — ${opts.plan}`;

  const body = `
    <p style="color:#374151;font-size:15px;line-height:1.7;margin:0 0 20px;">
      Bonjour,
    </p>
    <p style="color:#374151;font-size:15px;line-height:1.7;margin:0 0 24px;">
      Nous avons bien reçu la demande d'abonnement de
      <strong>${esc(opts.orgName)}</strong>.
    </p>

    <table cellpadding="0" cellspacing="0" style="width:100%;background:#f8fafc;border-radius:10px;padding:16px;margin:0 0 24px;">
      <tbody>
        ${row("Formule", opts.plan)}
        ${row("Montant", opts.montant)}
        ${row("Règlement choisi", MOYENS_LABEL[opts.moyen] ?? opts.moyen)}
      </tbody>
    </table>

    <div style="background:#fff7ed;border-left:4px solid #f97316;border-radius:0 8px 8px 0;padding:16px 20px;margin:0 0 24px;">
      <p style="margin:0;color:#92400e;font-size:14px;font-weight:600;">⏳ Prochaine étape</p>
      <p style="margin:6px 0 0;color:#b45309;font-size:13px;line-height:1.6;">
        Nous revenons vers vous avec les modalités de règlement. Vos outils
        s'ouvrent dès que le paiement est constaté ; vos formations et vos
        étudiants déjà enregistrés restent intacts d'ici là.
      </p>
    </div>`;

  const html = tpl("Demande d'abonnement reçue", body, {
    label: "Voir ma demande →",
    href: lienConnexion("/admin-pro/abonnement"),
  });

  await send(destinataires, subject, html);
}

/** Envoyé à l'organisation quand le Super Admin active son abonnement. */
export async function emailAbonnementActif(opts: {
  to: string[];
  orgName: string;
  plan: string;
  periode: string;
  echeance?: string | null;
}) {
  const destinataires = opts.to.filter(Boolean);
  if (destinataires.length === 0) return;

  const subject = `✅ Abonnement actif — ${opts.plan}`;

  const body = `
    <p style="color:#374151;font-size:15px;line-height:1.7;margin:0 0 20px;">
      Bonjour,
    </p>

    <div style="background:#f0fdf4;border-left:4px solid #22c55e;border-radius:0 8px 8px 0;padding:16px 20px;margin:0 0 24px;">
      <p style="margin:0;color:#15803d;font-size:14px;font-weight:700;">🎉 Vos outils sont ouverts</p>
      <p style="margin:6px 0 0;color:#166534;font-size:13px;line-height:1.6;">
        L'abonnement de <strong>${esc(opts.orgName)}</strong> est activé. Le
        Course Builder, la marque blanche, les analyses et les exports vous
        sont accessibles.
      </p>
    </div>

    <table cellpadding="0" cellspacing="0" style="width:100%;background:#f8fafc;border-radius:10px;padding:16px;margin:0 0 24px;">
      <tbody>
        ${row("Formule", opts.plan)}
        ${row("Périodicité", opts.periode)}
        ${row("Échéance", opts.echeance ?? "aucune — licence à vie")}
      </tbody>
    </table>`;

  const html = tpl("Abonnement activé", body, {
    label: "Me connecter à mon espace →",
    href: lienConnexion("/admin-pro"),
  });

  await send(destinataires, subject, html);
}

/** Envoyé à l'utilisateur quand son compte est refusé */
export async function emailCompteRefuse(opts: {
  to: string;
  name: string;
  role: string;
  reason?: string;
}) {
  const subject = "Demande d'inscription AI Darasa — non retenue";

  const reasonBlock = opts.reason ? `
    <div style="background:#fef2f2;border-left:4px solid #ef4444;border-radius:0 8px 8px 0;padding:16px 20px;margin:0 0 24px;">
      <p style="margin:0;color:#991b1b;font-size:13px;font-weight:700;">Motif :</p>
      <p style="margin:6px 0 0;color:#b91c1c;font-size:13px;line-height:1.6;">${esc(opts.reason)}</p>
    </div>` : "";

  const body = `
    <p style="color:#374151;font-size:15px;line-height:1.7;margin:0 0 20px;">
      Bonjour <strong>${esc(opts.name)}</strong>,
    </p>
    <p style="color:#374151;font-size:15px;line-height:1.7;margin:0 0 24px;">
      Après examen, votre demande de compte <strong>${roleLabel(opts.role)}</strong>
      n'a pas pu être acceptée.
    </p>
    ${reasonBlock}
    <p style="color:#374151;font-size:14px;line-height:1.7;margin:0 0 24px;">
      Si vous pensez qu'il s'agit d'une erreur ou si vous souhaitez plus d'informations,
      n'hésitez pas à nous contacter.
    </p>
    <p style="color:#6b7280;font-size:13px;margin:0;">
      <a href="mailto:contact@aidarasa.com" style="color:#f97316;">contact@aidarasa.com</a>
    </p>`;

  const html = tpl("Demande d'inscription non retenue", body);
  await send(opts.to, subject, html);
}

export async function emailResetPassword(to: string, token: string) {
  // Le fragment reste côté navigateur, hors des journaux HTTP.
  const href = `https://aidarasa.com/reset-password#${encodeURIComponent(token)}`;
  const body = `<p>Vous avez demandé à changer votre mot de passe AI Darasa.</p>
    <p>Ce lien personnel fonctionne une seule fois pendant <strong>30 minutes</strong>.
    Seul le dernier lien demandé est valide. Ne le partagez avec personne.</p>
    <p>Si vous n’avez pas fait cette demande, ignorez ce message. Votre mot de passe reste inchangé.</p>`;
  await send(to, "Réinitialisez votre mot de passe — AI Darasa",
    tpl("Mot de passe oublié", body, {label:"Choisir un nouveau mot de passe", href}));
}

export async function emailPasswordChanged(to: string) {
  await send(to, "Mot de passe modifié — AI Darasa", tpl("Votre mot de passe a changé",
    "<p>Vos sessions ont été fermées. Si vous n’avez pas effectué ce changement, demandez immédiatement un nouveau lien et contactez support@aidarasa.com.</p>",
    {label:"Protéger mon compte",href:"https://aidarasa.com/forgot-password"}));
}

/**
 * Confirmation de l'adresse email, envoyée à l'inscription.
 *
 * Ce message part AVANT toute validation humaine : il ne prouve pas que le
 * compte sera accepté, seulement que l'adresse existe et appartient bien à
 * la personne qui s'inscrit. Le lien ne passe pas par `lienConnexion` — on
 * ne peut pas demander de se connecter à quelqu'un dont le compte est encore
 * fermé.
 */
export async function emailVerificationAdresse(opts: {
  to: string;
  name: string;
  token: string;
  formation?: Formation & { titre: string; code: string };
}) {
  const lien = `${EMAIL_BASE_URL}/verify-email?token=${encodeURIComponent(opts.token)}`;
  const cours = opts.formation;
  const acces = cours ? `
    <div style="padding:20px;background:#f8fafc;border-radius:8px;text-align:center;">
      <p style="margin:0 0 12px;color:#374151;">Après confirmation, retrouvez votre formation
        <strong>${esc(cours.titre)}</strong> avec le lien ci-dessous. Si nécessaire, connectez-vous avec cette adresse e-mail.</p>
      <a style="color:#1466cc;font-weight:700;" href="${esc(adresseApprenant(EMAIL_BASE_URL, cours, cours.code))}">Accéder à ma formation →</a>
    </div>` : "";
  const body = `
    <p style="color:#374151;font-size:15px;line-height:1.7;margin:0 0 20px;">
      Bonjour <strong>${esc(opts.name)}</strong>,
    </p>
    <p style="color:#374151;font-size:15px;line-height:1.7;margin:0 0 20px;">
      Confirmez cette adresse email pour poursuivre votre inscription sur
      AI Darasa. Ce lien est valable <strong>48 heures</strong>.
    </p>
    <div style="background:#f8fafc;border-left:4px solid #94a3b8;border-radius:0 8px 8px 0;padding:14px 18px;margin:0 0 24px;">
      <p style="margin:0;color:#475569;font-size:13px;line-height:1.6;">
        Si vous n'êtes pas à l'origine de cette inscription, ignorez ce message :
        ${cours ? "ne confirmez pas cette adresse." : "sans confirmation, le compte ne sera jamais activé."}
      </p>
    </div>`;

  const html = tpl("Confirmez votre adresse email", body, {
    label: "Confirmer mon adresse →",
    href: lien,
  }, acces);
  await send(opts.to, "Confirmez votre adresse email — AI Darasa", html);
}

// ─── Exercices pratiques ──────────────────────────────────────────────────────

/** Un texte long, ramené à un extrait qui tient dans un courriel. */
function extrait(texte: string, max = 600) {
  const t = texte.trim();
  return t.length > max ? `${t.slice(0, max).trimEnd()}…` : t;
}

/** Texte saisi par quelqu'un : échappé, sauts de ligne conservés. */
function paragraphe(texte: string) {
  return esc(texte).replace(/\n/g, "<br>");
}

export async function emailQuestionFormateur(
  destinataire: string, email: string, formation: string, lecon: string, message: string
) {
  if (!courrielConfigure()) throw new Error("Envoi indisponible");
  const corps = `<table>${row("Formation", formation)}${row("Leçon", lecon)}${row("Apprenant", email)}</table>
    <p>${paragraphe(message)}</p><p>Répondez à ce courriel pour écrire directement à votre apprenant.</p>`;
  await sendOne(destinataire, "AI Darasa — Question sur une leçon", tpl("Question d’un apprenant", corps), email);
}

/**
 * Envoyé aux formateurs quand un apprenant rend un exercice.
 *
 * Sans lui, la réponse attendrait dans « Exercices à corriger » que quelqu'un
 * pense à ouvrir l'écran — et l'apprenant, de son côté, attendrait un retour
 * dont personne ne sait qu'il est dû.
 */
export async function emailExerciceRendu(opts: {
  to: string[];
  studentName: string;
  courseTitle: string;
  lessonTitle: string;
  answer: string;
  attempt: number;
}) {
  if (!opts.to.length) return;
  const subject = `📝 Exercice à corriger — ${opts.studentName}`;

  const body = `
    <p style="color:#374151;font-size:15px;line-height:1.7;margin:0 0 20px;">
      <strong>${esc(opts.studentName)}</strong> vient de vous envoyer sa réponse à un exercice${
        opts.attempt > 1 ? `, après la reprise que vous aviez demandée (version ${opts.attempt})` : ""
      }.
    </p>

    <table cellpadding="0" cellspacing="0" style="margin:0 0 20px;">
      ${row("Formation", opts.courseTitle)}
      ${row("Leçon", opts.lessonTitle)}
    </table>

    <div style="background:#f8fafc;border-left:4px solid #1466cc;border-radius:0 8px 8px 0;padding:16px 20px;margin:0 0 24px;">
      <p style="margin:0 0 6px;color:#64748b;font-size:12px;font-weight:700;">Sa réponse</p>
      <p style="margin:0;color:#0f1f3d;font-size:14px;line-height:1.6;">${paragraphe(extrait(opts.answer))}</p>
    </div>

    <p style="color:#6b7280;font-size:13px;line-height:1.6;margin:0;">
      Vous pouvez la valider ou demander une reprise, avec votre correction : l'apprenant la reçoit aussitôt.
    </p>`;

  const html = tpl("Un exercice attend votre correction", body, {
    label: "Corriger l'exercice →",
    href: lienConnexion("/admin-pro/exercices"),
  });

  await send(opts.to, subject, html);
}

/** Envoyé à l'apprenant quand son formateur a corrigé sa réponse. */
export async function emailExerciceCorrige(opts: {
  to: string;
  name: string;
  courseId: string;
  courseTitle: string;
  lessonTitle: string;
  valide: boolean;
  feedback: string;
}) {
  const subject = opts.valide
    ? `✅ Exercice validé — ${opts.courseTitle}`
    : `✏️ Exercice à reprendre — ${opts.courseTitle}`;

  const couleurs = opts.valide
    ? { fond: "#f0fdf4", bord: "#22c55e", titre: "#15803d", texte: "#166534" }
    : { fond: "#fffbeb", bord: "#f59e0b", titre: "#b45309", texte: "#92400e" };

  const body = `
    <p style="color:#374151;font-size:15px;line-height:1.7;margin:0 0 20px;">
      Bonjour <strong>${esc(opts.name)}</strong>,
    </p>

    <div style="background:${couleurs.fond};border-left:4px solid ${couleurs.bord};border-radius:0 8px 8px 0;padding:16px 20px;margin:0 0 20px;">
      <p style="margin:0;color:${couleurs.titre};font-size:14px;font-weight:700;">
        ${opts.valide ? "Votre formateur a validé votre réponse" : "Votre formateur vous demande de reprendre votre réponse"}
      </p>
      <p style="margin:6px 0 0;color:${couleurs.texte};font-size:13px;line-height:1.6;">
        Exercice de la leçon <strong>${esc(opts.lessonTitle)}</strong>, formation
        <strong>${esc(opts.courseTitle)}</strong>.
      </p>
    </div>

    ${
      opts.feedback.trim()
        ? `<div style="background:#f8fafc;border-radius:8px;padding:16px 20px;margin:0 0 24px;">
      <p style="margin:0 0 6px;color:#64748b;font-size:12px;font-weight:700;">Sa correction</p>
      <p style="margin:0;color:#0f1f3d;font-size:14px;line-height:1.6;">${paragraphe(extrait(opts.feedback, 1500))}</p>
    </div>`
        : ""
    }

    <p style="color:#6b7280;font-size:13px;line-height:1.6;margin:0;">
      ${
        opts.valide
          ? "Vous retrouvez votre réponse et sa correction sous l'exercice, dans la leçon."
          : "Ouvrez la leçon : vous pouvez envoyer une nouvelle version sous l'exercice."
      }
    </p>`;

  const html = tpl(opts.valide ? "Exercice validé" : "Exercice à reprendre", body, {
    label: opts.valide ? "Voir la correction →" : "Reprendre l'exercice →",
    href: lienConnexion(`/student/player/${opts.courseId}`),
  });

  await send(opts.to, subject, html);
}

// ─── Invitation à une formation ───────────────────────────────────────────────

/**
 * Le lien court d'une formation, envoyé par le site à la place du formateur.
 *
 * Le bouton « Envoyer par courriel » ouvrait la messagerie du poste : sur un
 * ordinateur ou un téléphone qui n'en a aucune de réglée — le cas de qui lit
 * ses courriels dans son navigateur —, il ne se passait rien. Le site envoie
 * donc lui-même, et la réponse de l'apprenant revient au formateur (Reply-To).
 *
 * Chaque adresse a son message, comme partout ici, et l'on rend ce qu'il est
 * advenu de CHACUNE : « envoyé » ne se dit pas d'une liste dont la moitié a
 * été refusée. Par petits paquets — trente connexions ouvertes d'un coup, et
 * le serveur de messagerie ferme la porte.
 */
export async function emailInvitationFormation(opts: {
  to: string[];
  courseTitle: string;
  organisme: string | null;
  formateur: string;
  /** Adresse du formateur : c'est à lui que l'apprenant répond. */
  repondreA: string | null;
  formation: Formation;
  code: string;
  /** Le mot du formateur, facultatif. */
  message: string;
  /** Lien avec suivi : l'apprenant va créer son accès. */
  suivi: boolean;
}): Promise<{ envoyes: string[]; echecs: string[] }> {
  const lien = adresseApprenant(EMAIL_BASE_URL, opts.formation, opts.code);
  const titre = opts.courseTitle.replace(/\s+/g, " ").trim();
  const formateur = opts.formateur.replace(/\s+/g, " ").trim();
  const subject = `${formateur} vous invite à suivre « ${titre} »`.slice(0, 200);

  const body = `
    <p style="color:#374151;font-size:15px;line-height:1.7;margin:0 0 20px;">
      Bonjour,
    </p>
    <p style="color:#374151;font-size:15px;line-height:1.7;margin:0 0 20px;">
      <strong>${esc(formateur)}</strong>${opts.organisme ? ` (${esc(opts.organisme)})` : ""} vous invite
      à suivre la formation <strong>${esc(titre)}</strong>.
    </p>
    ${
      opts.message.trim()
        ? `<div style="background:#f8fafc;border-left:4px solid #1466cc;border-radius:0 8px 8px 0;padding:16px 20px;margin:0 0 20px;">
      <p style="margin:0 0 6px;color:#64748b;font-size:12px;font-weight:700;">Son message</p>
      <p style="margin:0;color:#0f1f3d;font-size:14px;line-height:1.6;">${paragraphe(extrait(opts.message, 600))}</p>
    </div>`
        : ""
    }
    <p style="color:#374151;font-size:15px;line-height:1.7;margin:0 0 8px;">
      ${
        opts.suivi
          ? "Vous y créez votre accès en une minute — votre nom, votre adresse, un mot de passe. Vos réponses aux exercices et aux QCM sont enregistrées, vous reprenez où vous vous étiez arrêté, et votre certificat vous attend à la fin."
          : "Elle se suit dans votre navigateur, sur ordinateur comme sur téléphone, sans rien installer."
      }
    </p>`;

  const apres = `
    <p style="color:#6b7280;font-size:13px;line-height:1.6;margin:0;">
      Si le bouton ne s'ouvre pas, recopiez cette adresse dans votre navigateur :<br>
      <a href="${lien}" style="color:#1466cc;word-break:break-all;">${lien}</a>
    </p>`;

  const html = tpl("Vous êtes invité à une formation", body, {
    label: "Commencer la formation →",
    href: lien,
  }, apres);

  const envoyes: string[] = [];
  const echecs: string[] = [];
  const PAQUET = 5;
  for (let i = 0; i < opts.to.length; i += PAQUET) {
    const paquet = opts.to.slice(i, i + PAQUET);
    const resultats = await Promise.allSettled(
      paquet.map((adresse) => sendOne(adresse, subject, html, opts.repondreA ?? undefined))
    );
    resultats.forEach((r, n) => (r.status === "fulfilled" ? envoyes : echecs).push(paquet[n]));
  }
  return { envoyes, echecs };
}
