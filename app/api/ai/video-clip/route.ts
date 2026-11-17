import { NextRequest, NextResponse } from "next/server";
import { AuthError, audit, requireProAdmin } from "@/lib/auth";
import { choisirVideo } from "@/lib/ai/openrouter-aiguillage";
import { catalogueVideo } from "@/lib/ai/openrouter-catalogue";
import { alerteAvantDepense, compteDeLaCle } from "@/lib/ai/openrouter-compte";
import { clesPour } from "@/lib/ai/router";
import { etatVideo, idValide, soumettreVideo, telechargerVideo } from "@/lib/ai/video-openrouter";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { MAX_UPLOAD_BYTES, enMo } from "@/lib/limites-upload";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

// ============================================================
// POST /api/ai/video-clip
//
//   { action: "devis" }                      → les modèles possibles et leur prix
//   { action: "lancer", prompt, modele }     → dépose la demande, rend son identifiant
//   { action: "suivre", id }                 → état ; à la fin, range le clip et rend son adresse
//
// Trois temps parce que la production prend une à plusieurs minutes : aucune
// requête ne reste ouverte à attendre. Le navigateur revient demander.
//
// C'EST PAYANT, et facturé sur le compte OpenRouter du formateur — de
// l'ordre de 0,50 à 3 $ le clip. D'où le devis obligatoire avant tout
// lancement, un plafond de lancements par heure, et une trace au journal.
// ============================================================

/** Lancements par compte et par heure : de quoi travailler, pas de quoi vider un compte par accident. */
const LANCEMENTS_PAR_HEURE = 10;

async function cleOpenRouter(me: { role: string; orgId: string | null }) {
  const cles = await clesPour("video", me.role === "SUPER_ADMIN" ? null : me.orgId);
  return cles.find((c) => c.provider === "openrouter") ?? null;
}

export async function POST(req: NextRequest) {
  try {
    const me = await requireProAdmin();
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = String(body.action ?? "");

    const cle = await cleOpenRouter(me);
    if (!cle) {
      return NextResponse.json(
        {
          sans_cle: true,
          error:
            "La production de clips passe par OpenRouter : enregistrez une clé OpenRouter dans Clés API, sur un compte crédité.",
        },
        { status: 424 }
      );
    }

    // ── Devis : ce qui est possible, et à quel prix ──────────────────────
    if (action === "devis") {
      // En même temps que les tarifs, on demande à OpenRouter à quel compte
      // appartient la clé : un compte qui n'a jamais acheté de crédits
      // refusera le clip, autant le dire avant le bouton « Lancer ».
      const [catalogue, compte] = await Promise.all([catalogueVideo(), compteDeLaCle(cle.apiKey)]);
      const choix = choisirVideo(catalogue);
      if (!choix.length) {
        return NextResponse.json(
          { error: "Le catalogue vidéo d'OpenRouter n'a pas pu être lu. Réessayez dans un instant." },
          { status: 503 }
        );
      }
      return NextResponse.json({ choix, alerte: alerteAvantDepense(compte, cle.source) });
    }

    // ── Lancer ───────────────────────────────────────────────────────────
    if (action === "lancer") {
      const prompt = String(body.prompt ?? "").trim();
      if (prompt.length < 8) {
        return NextResponse.json({ error: "Décrivez ce que le clip doit montrer." }, { status: 400 });
      }
      if (prompt.length > 1500) {
        return NextResponse.json({ error: "Description trop longue." }, { status: 400 });
      }

      // Le modèle doit être l'un de ceux du devis : le navigateur ne choisit
      // pas librement ce que la clé du formateur va payer.
      const catalogue = await catalogueVideo();
      const choix = choisirVideo(catalogue);
      const retenu = choix.find((c) => c.id === String(body.modele ?? "")) ?? choix[0];
      if (!retenu) {
        return NextResponse.json({ error: "Aucun modèle vidéo disponible." }, { status: 503 });
      }

      if (!rateLimit(`video-clip:${me.id}`, LANCEMENTS_PAR_HEURE, 60 * 60_000)) {
        return NextResponse.json(
          { error: "Trop de clips lancés cette heure-ci. Réessayez plus tard." },
          { status: 429 }
        );
      }

      const { id } = await soumettreVideo(
        cle.apiKey,
        {
          modele: retenu.id,
          prompt,
          duree: retenu.duree,
          resolution: retenu.resolution,
          couperLeSon: retenu.son,
        },
        undefined,
        cle.source
      );
      await audit(me.id, "ia.clip_lance", "media", undefined, {
        modele: retenu.id,
        duree: retenu.duree,
        cout_estime_usd: retenu.coutEstime,
      });
      return NextResponse.json({ id, modele: retenu.id, duree: retenu.duree, coutEstime: retenu.coutEstime });
    }

    // ── Suivre ───────────────────────────────────────────────────────────
    if (action === "suivre") {
      const id = String(body.id ?? "");
      if (!idValide(id)) {
        return NextResponse.json({ error: "Identifiant de demande invalide." }, { status: 400 });
      }

      const etat = await etatVideo(cle.apiKey, id);
      if (etat.statut === "encours") return NextResponse.json({ statut: "encours" });
      if (etat.statut === "echec") return NextResponse.json({ statut: "echec", error: etat.erreur });

      const { donnees, mime } = await telechargerVideo(cle.apiKey, etat.adresse);
      if (donnees.length > MAX_UPLOAD_BYTES) {
        return NextResponse.json({
          statut: "echec",
          error: `Le clip produit pèse ${enMo(donnees.length)}, au-delà des ${enMo(MAX_UPLOAD_BYTES)} acceptés. Choisissez un modèle ou une durée plus modestes.`,
        });
      }
      if (!isDbConfigured()) {
        return NextResponse.json({ statut: "echec", error: "Base de données non configurée : le clip ne peut pas être rangé." });
      }

      const mediaId = crypto.randomUUID();
      const titre = String(body.titre ?? "").trim().slice(0, 80) || "Clip";
      await getDb()!.insert(schema.media).values({
        id: mediaId,
        orgId: me.orgId ?? null,
        name: `Clip IA — ${titre}.mp4`,
        mime,
        size: donnees.length,
        data: donnees,
        createdBy: me.id,
      });
      await audit(me.id, "ia.clip_produit", "media", mediaId, {
        octets: donnees.length,
        cout_usd: etat.cout,
      });
      return NextResponse.json({ statut: "termine", url: `/api/media/${mediaId}.mp4`, cout: etat.cout });
    }

    return NextResponse.json({ error: "Action inconnue." }, { status: 400 });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("ai/video-clip error:", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Production du clip impossible." },
      { status: 502 }
    );
  }
}
