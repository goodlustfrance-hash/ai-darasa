import { NextRequest, NextResponse } from "next/server";
import { corpsDErreur, reponseLongue } from "@/lib/ai-parsers/reponse-longue";
import { AuthError, requireProAdmin } from "@/lib/auth";
import { AucuneCleError, clesPour, executerAvecReplis } from "@/lib/ai/router";
import { SAIT_MODIFIER, genererImage } from "@/lib/ai/image";
import { consigneImage, langueValide } from "@/lib/langue-formation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// ============================================================
// POST /api/ai/image — { prompt, format?, provider?, image_source?, langue? }
//
// Illustre une leçon, ou RETOUCHE une image existante.
//
// Le navigateur peut nommer un fournisseur : c'est son choix parmi les clés
// que SON organisation a enregistrées, et il ne transmet jamais de clé. Le
// nom demandé passe en tête ; les autres restent en secours, et la réponse
// dit lequel a réellement produit l'image. Un nom inconnu est ignoré plutôt
// que refusé — on retombe alors sur le classement du routeur.
//
// Avec `image_source`, la consigne décrit une TRANSFORMATION de l'image
// fournie. Seuls certains services savent le faire ; les autres sont écartés
// de la liste plutôt que de fabriquer une image neuve en silence, ce que le
// formateur prendrait pour une retouche.
//
// `langue` est celle de la formation : les mots que l'image affiche — titres,
// étiquettes, légendes d'une infographie — sont demandés dans cette langue.
// Sans elle, les générateurs écrivent dans la langue de la consigne, donc en
// anglais, au milieu d'une leçon française.
// ============================================================

const FORMATS = ["carre", "paysage", "portrait"] as const;

export async function POST(req: NextRequest) {
  try {
    const me = await requireProAdmin();

    const body = await req.json();
    const prompt = String(body.prompt ?? "").trim();
    const souhaite = String(body.provider ?? "").trim().toLowerCase();
    const langue = langueValide(body.langue);
    const source = String(body.image_source ?? "").trim();
    const retouche = source.startsWith("data:image/");

    if (source && !retouche) {
      return NextResponse.json(
        { error: "L'image à retoucher doit être fournie encodée, pas par une adresse." },
        { status: 400 }
      );
    }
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
    const toutes = await clesPour("image", me.role === "SUPER_ADMIN" ? null : me.orgId);

    // Retouche : on écarte les services qui ne savent que produire du neuf.
    const utilisables = retouche ? toutes.filter((c) => SAIT_MODIFIER.has(c.provider)) : toutes;
    if (retouche && utilisables.length === 0) {
      return NextResponse.json(
        {
          error:
            "Aucune de vos clés d'image ne sait retoucher une image existante. Ajoutez une clé Gemini (modèle « gemini-…-image ») ou OpenAI dans Clés API.",
        },
        { status: 424 }
      );
    }

    // Le fournisseur demandé passe devant ; les autres restent en secours.
    const cles = souhaite
      ? [
          ...utilisables.filter((c) => c.provider.toLowerCase() === souhaite),
          ...utilisables.filter((c) => c.provider.toLowerCase() !== souhaite),
        ]
      : utilisables;

    // Aucune clé d'images : dit AVANT d'ouvrir la réponse longue, avec son
    // vrai code — l'appelant s'en sert pour ne pas reposer la question à
    // chaque leçon.
    if (cles.length === 0) {
      return NextResponse.json(
        {
          error:
            "Aucune clé d'images enregistrée. Une clé Gemini, OpenRouter, OpenAI, Replicate ou Stability suffit — voir Clés API.",
        },
        { status: 424 }
      );
    }

    // Une image demande dix à quarante secondes, davantage quand un premier
    // service échoue et que le suivant prend le relais : la réponse reste
    // ouverte au lieu d'attendre en silence qu'un serveur la coupe.
    return reponseLongue(async () => {
    const { resultat, cle, tentatives } = await executerAvecReplis("image", cles, (c) =>
      genererImage(c, {
        // La règle de langue est ajoutée ICI, après le contrôle de longueur :
        // elle ne doit pas compter dans ce que le formateur a le droit d'écrire.
        prompt: consigneImage(prompt, langue),
        format,
        imageSource: retouche ? source : undefined,
      })
    );

    return {
      ok: true,
      image: resultat.dataUrl,
      fournisseur: resultat.fournisseur,
      modele: resultat.modele,
      // Les replis effectués sont dits : une image produite par le troisième
      // service alors que le premier est en panne mérite d'être signalée.
      replis: tentatives,
      via: cle.provider,
      // Le formateur a peut-être choisi une IA : il doit savoir si c'est
      // bien elle qui a répondu.
      choixRespecte: !souhaite || cle.provider.toLowerCase() === souhaite,
      retouche,
    };
    }, corpsDErreur);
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
