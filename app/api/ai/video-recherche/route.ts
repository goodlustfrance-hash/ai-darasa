import { NextRequest, NextResponse } from "next/server";
import { AuthError, requireProAdmin } from "@/lib/auth";
import { clesPour } from "@/lib/ai/router";
import { chercherVideo } from "@/lib/ai/youtube-recherche";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

// ============================================================
// POST /api/ai/video-recherche   { requete, langue? }
//
// Résout une requête de recherche en UNE vidéo YouTube précise, publique et
// intégrable. Voir lib/ai/youtube-recherche.ts pour le pourquoi.
//
// 424 quand aucune clé YouTube n'est enregistrée : ce n'est pas une panne,
// c'est un réglage manquant. L'appelant s'arrête alors pour tout le cours
// plutôt que de reposer la question à chaque leçon.
// ============================================================

/** Une recherche coûte 100 unités sur 10 000 par jour : on borne large. */
const RECHERCHES_PAR_HEURE = 60;

export async function POST(req: NextRequest) {
  try {
    const me = await requireProAdmin();

    if (!rateLimit(`video-recherche:${me.id}`, RECHERCHES_PAR_HEURE, 60 * 60_000)) {
      return NextResponse.json(
        { error: "Trop de recherches de vidéos. Réessayez dans quelques minutes." },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const requete = String(body.requete ?? "").trim();
    const langue = /^[a-z]{2}$/.test(String(body.langue ?? "")) ? String(body.langue) : "fr";
    if (requete.length < 3) {
      return NextResponse.json({ error: "Requête de recherche manquante." }, { status: 400 });
    }

    // Même cloisonnement que le reste : le Super Admin puise dans les clés de
    // la plateforme, un Admin PRO dans celles de son organisation.
    const cles = (await clesPour("video", me.role === "SUPER_ADMIN" ? null : me.orgId)).filter(
      (c) => c.provider === "youtube"
    );
    if (cles.length === 0) {
      return NextResponse.json(
        {
          sans_cle: true,
          error:
            "Aucune clé YouTube enregistrée. Ajoutez-la dans Clés API pour que les démonstrations vidéo soient retrouvées automatiquement.",
        },
        { status: 424 }
      );
    }

    const controle = new AbortController();
    const minuteur = setTimeout(() => controle.abort(), 20_000);
    try {
      let derniere = "";
      for (const cle of cles) {
        try {
          const video = await chercherVideo(requete, cle.apiKey, { langue, signal: controle.signal });
          return NextResponse.json({ ok: true, video });
        } catch (e) {
          // Quota épuisé ou clé refusée : la clé suivante (celle de la
          // plateforme, par exemple) peut encore répondre.
          derniere = e instanceof Error ? e.message : "Recherche impossible.";
        }
      }
      return NextResponse.json({ error: derniere }, { status: 502 });
    } finally {
      clearTimeout(minuteur);
    }
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("ai/video-recherche error:", e);
    return NextResponse.json({ error: "Recherche impossible." }, { status: 500 });
  }
}
