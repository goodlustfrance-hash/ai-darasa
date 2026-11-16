import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDbConfigured, schema } from "@/lib/db";
import { connueNativement } from "@/lib/i18n-natif/serveur";
import { getIp, rateLimit } from "@/lib/rate-limit";
import {
  CLE_MANQUANTES,
  CLE_TRADUCTION,
  LANGUES_TRADUISIBLES,
  PLAFOND_MANQUANTES,
} from "@/lib/ui-translations-key";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// POST /api/public/ui-translations/manquantes
//
// Le navigateur dépose ici les phrases qu'il vient d'afficher sans savoir les
// traduire. Elles s'accumulent côté serveur, langue par langue, en attendant
// que le Super Admin lance la traduction.
//
// Route publique, et elle doit l'être : c'est la navigation ordinaire — celle
// des visiteurs comme celle de l'administrateur — qui fait apparaître les
// phrases. La réserver aux comptes connectés reviendrait à ne jamais relever
// les écrans publics, qui sont justement les plus vus.
//
// Rien de ce qui arrive ici n'est affiché à un visiteur : ces chaînes ne
// servent qu'à alimenter le panneau d'administration, et la traduction elle-
// même reste une opération authentifiée.
// ============================================================

/** Par requête. Une page bien remplie dépasse rarement la centaine de phrases. */
const MAX_PAR_ENVOI = 300;

export async function POST(req: NextRequest) {
  // Silencieux en cas de refus : ce relevé est un service rendu en arrière-plan,
  // il ne doit jamais perturber l'affichage de la page.
  if (!rateLimit(`i18n-manquantes:${getIp(req)}`, 30, 5 * 60_000)) {
    return NextResponse.json({ ok: false }, { status: 429 });
  }
  if (!isDbConfigured()) return NextResponse.json({ ok: false });

  try {
    const body = await req.json();
    const lang = String(body.lang ?? "");
    if (!LANGUES_TRADUISIBLES[lang]) {
      return NextResponse.json({ error: "Langue non prise en charge." }, { status: 400 });
    }

    const proposees: string[] = Array.isArray(body.phrases)
      ? body.phrases
          .filter((s: unknown) => typeof s === "string")
          .map((s: string) => s.trim())
          .filter((s: string) => s.length > 1 && s.length <= 400)
          .slice(0, MAX_PAR_ENVOI)
          // Le dictionnaire livré avec le site couvre déjà cette phrase : un
          // navigateur resté sur une ancienne version peut encore la signaler.
          .filter((s: string) => !connueNativement(lang, s))
      : [];
    if (!proposees.length) return NextResponse.json({ ok: true, ajoutees: 0 });

    const db = getDb()!;

    const [[ligneDico], [ligneListe]] = await Promise.all([
      db
        .select()
        .from(schema.platformSettings)
        .where(eq(schema.platformSettings.key, CLE_TRADUCTION(lang)))
        .limit(1),
      db
        .select()
        .from(schema.platformSettings)
        .where(eq(schema.platformSettings.key, CLE_MANQUANTES(lang)))
        .limit(1),
    ]);

    const lire = (v: unknown) => (typeof v === "string" ? JSON.parse(v) : v);
    const dico: Record<string, string> = lire(ligneDico?.value) ?? {};
    const dejaEnAttente: string[] = Array.isArray(lire(ligneListe?.value))
      ? lire(ligneListe?.value)
      : [];

    // Une phrase déjà traduite n'a rien à faire dans la file d'attente : le
    // navigateur peut la signaler parce que son cache local est en retard.
    const connues = new Set(dejaEnAttente);
    const nouvelles = proposees.filter((s) => !dico[s] && !connues.has(s));
    if (!nouvelles.length) return NextResponse.json({ ok: true, ajoutees: 0 });

    const suite = dejaEnAttente.concat(nouvelles).slice(0, PLAFOND_MANQUANTES);

    // Lecture puis écriture : deux visiteurs simultanés peuvent se marcher
    // dessus et l'un des deux ajouts être perdu. Sans conséquence — la phrase
    // sera resignalée au prochain affichage, et rien n'est effacé.
    if (ligneListe) {
      await db
        .update(schema.platformSettings)
        .set({ value: suite, updatedAt: new Date() })
        .where(eq(schema.platformSettings.key, CLE_MANQUANTES(lang)));
    } else {
      await db
        .insert(schema.platformSettings)
        .values({ key: CLE_MANQUANTES(lang), value: suite });
    }

    return NextResponse.json({ ok: true, ajoutees: nouvelles.length, enAttente: suite.length });
  } catch (e) {
    console.error("ui-translations/manquantes POST error:", e);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
