import { NextResponse } from "next/server";
import { AuthError, requireProAdmin } from "@/lib/auth";
import { clesPour } from "@/lib/ai/router";
import { MODALITE_LABELS, type Modalite } from "@/lib/ai/catalogue";
import { SAIT_MODIFIER } from "@/lib/ai/image";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// GET /api/ai/fournisseurs
//
// « Quelles IA puis-je choisir ? » — pour que l'éditeur propose une liste
// au lieu d'imposer un classement invisible.
//
// La clé elle-même ne sort JAMAIS d'ici : seuls le fournisseur, son libellé
// et le modèle retenu sont renvoyés. Le navigateur nomme une IA, il n'en
// détient aucune. C'est la même règle que pour la génération : l'appelant
// choisit PARMI les clés de son organisation, il n'en fournit pas.
// ============================================================

const MODALITES: Modalite[] = ["texte", "image"];

export async function GET() {
  try {
    const me = await requireProAdmin();
    // Le Super Admin puise dans les clés de la plateforme, un Admin PRO dans
    // celles de son organisation.
    const orgId = me.role === "SUPER_ADMIN" ? null : me.orgId;

    const resultat: Record<string, unknown> = {};
    for (const modalite of MODALITES) {
      const cles = await clesPour(modalite, orgId);
      resultat[modalite] = cles.map((c, rang) => ({
        provider: c.provider,
        label: c.label,
        model: c.model,
        source: c.source,
        // Celle que le routeur prendrait sans consigne : l'écran la marque
        // « par défaut » pour que ne rien choisir reste un choix éclairé.
        defaut: rang === 0,
        principale: c.estPrincipale,
        // Retoucher une image existante n'est pas produire une image :
        // l'écran doit pouvoir griser ce que le service ne sait pas faire.
        saitModifier: modalite === "image" ? SAIT_MODIFIER.has(c.provider) : undefined,
      }));
    }

    return NextResponse.json({ ...resultat, libelles: MODALITE_LABELS });
  } catch (e) {
    if (e instanceof AuthError) {
      return NextResponse.json({ error: e.message }, { status: 401 });
    }
    console.error("ai/fournisseurs error:", e);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}
