import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

// ============================================================
// POST /api/admin/test-key — vérifie qu'une clé fournie par le
// client est valide, sans jamais la stocker côté serveur.
// ============================================================

export async function POST(req: NextRequest) {
  try {
    const { provider, api_key } = await req.json();
    if (!api_key) {
      return NextResponse.json({ ok: false, error: "Clé manquante" }, { status: 400 });
    }

    if (provider === "gemini") {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(api_key)}&pageSize=50`
      );
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        return NextResponse.json({
          ok: false,
          error: body?.error?.message?.slice(0, 160) ?? `Erreur ${res.status}`,
        });
      }
      const data = await res.json();
      const models = (data.models ?? []).filter((m: { supportedGenerationMethods?: string[] }) =>
        m.supportedGenerationMethods?.includes("generateContent")
      );
      return NextResponse.json({ ok: true, models: models.length });
    }

    return NextResponse.json({ ok: false, error: "Fournisseur non pris en charge" });
  } catch (e) {
    return NextResponse.json({
      ok: false,
      error: e instanceof Error ? e.message.slice(0, 160) : "Erreur inconnue",
    });
  }
}
