import { NextRequest, NextResponse } from "next/server";
import { AuthError, requireProAdmin } from "@/lib/auth";
import { AucuneCleError, clesPour, executerAvecReplis } from "@/lib/ai/router";
import { genererImage } from "@/lib/ai/image";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// ============================================================
// POST /api/ai/image — { prompt, format? }
//
// Illustre une leçon. Le fournisseur n'est PAS choisi par le navigateur :
// le routeur retient le meilleur générateur d'images parmi les clés que
// l'administrateur a réellement enregistrées, et bascule sur le suivant si
// celui-là refuse. Laisser le client désigner le fournisseur reviendrait à
// lui laisser choisir quelle clé consommer.
// ============================================================

const FORMATS = ["carre", "paysage", "portrait"] as const;

export async function POST(req: NextRequest) {
  try {
    const me = await requireProAdmin();

    const body = await req.json();
    const prompt = String(body.prompt ?? "").trim();
    const formatDemande = String(body.format ?? "paysage");
    const format = (FORMATS as readonly string[]).includes(formatDemande)
      ? (formatDemande as (typeof FORMATS)[number])
      : "paysage";

    if (prompt.length < 3) {
      return NextResponse.json({ error: "Décrivez l'image à produire." }, { status: 400 });
    }
    if (prompt.length > 2000) {
      return NextResponse.json({ error: "Description trop longue." }, { status: 400 });
    }

    // Le Super Admin puise dans les clés de la plateforme, un Admin PRO dans
    // celles de son organisation : c'est `orgId` qui fait le cloisonnement.
    const cles = await clesPour("image", me.role === "SUPER_ADMIN" ? null : me.orgId);

    const { resultat, cle, tentatives } = await executerAvecReplis("image", cles, (c) =>
      genererImage(c, { prompt, format })
    );

    return NextResponse.json({
      ok: true,
      image: resultat.dataUrl,
      fournisseur: resultat.fournisseur,
      modele: resultat.modele,
      // Les replis effectués sont dits : une image produite par le troisième
      // service alors que le premier est en panne mérite d'être signalée.
      replis: tentatives,
      via: cle.provider,
    });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    if (e instanceof AucuneCleError) {
      return NextResponse.json({ error: e.message }, { status: 424 });
    }
    console.error("ai/image error:", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Génération impossible." },
      { status: 502 }
    );
  }
}
