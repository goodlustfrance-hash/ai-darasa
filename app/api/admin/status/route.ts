import { NextResponse } from "next/server";
import { isDbConfigured } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// GET /api/admin/status — état de la configuration serveur.
// N'expose jamais la valeur d'une clé, seulement sa présence.
// ============================================================

export async function GET() {
  const user = await getCurrentUser();

  const geminiKey = process.env.GEMINI_API_KEY ?? "";
  const anthropicKey = process.env.ANTHROPIC_API_KEY ?? "";
  const openaiKey = process.env.OPENAI_API_KEY ?? "";

  return NextResponse.json({
    database: {
      configured: isDbConfigured(),
      provider: "Neon PostgreSQL",
    },
    encryption: {
      configured: Boolean(process.env.ENCRYPTION_KEY),
    },
    providers: {
      anthropic: { configured: Boolean(anthropicKey), source: "environment" },
      openai: { configured: Boolean(openaiKey), source: "environment" },
      gemini: {
        configured: Boolean(geminiKey),
        source: "environment",
        model: process.env.GEMINI_MODEL ?? "gemini-flash-latest (défaut)",
      },
    },
    tts: { configured: true, engine: "Edge-TTS (14 voix neurales)" },
    // Sans ces trois variables, lib/email.ts se contente d'un avertissement
    // dans les journaux et n'envoie rien : les demandes de validation
    // restent alors invisibles, sans le moindre message d'erreur.
    email: {
      configured: Boolean(
        process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS
      ),
      host: process.env.SMTP_HOST ?? null,
      user: process.env.SMTP_USER ?? null,
      port: process.env.SMTP_PORT ?? "465 (défaut)",
    },
    session: user
      ? {
          authenticated: true,
          name: user.name,
          email: user.email,
          role: user.role,
          permissions: user.permissions,
          organization: user.organization?.name ?? null,
          organization_slug: user.organization?.slug ?? null,
        }
      : { authenticated: false },
  });
}
