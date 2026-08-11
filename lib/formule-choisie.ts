import type { Devise, Periode } from "./plans";

// ============================================================
// Formule retenue avant l'inscription.
//
// Une organisation qui choisit une formule sur la page des tarifs arrive sur
// le formulaire d'inscription : son compte doit d'abord être validé, et le
// choix se perdait entre les deux. Il est donc mis de côté ici, puis
// retrouvé — une seule fois — à l'ouverture de « Mon abonnement ».
//
// Rien n'est engagé : c'est une préférence d'affichage, pas une souscription.
// Le montant réel est toujours recalculé côté serveur au moment de souscrire.
// ============================================================

const CLE = "ai-darasa-formule-choisie";

export interface FormuleChoisie {
  plan: string;
  periode: Periode;
  devise: Devise;
}

export function memoriserFormule(f: FormuleChoisie) {
  try {
    localStorage.setItem(CLE, JSON.stringify(f));
  } catch {}
}

/** Lit le choix et l'efface : il ne doit resservir qu'une fois. */
export function reprendreFormule(): FormuleChoisie | null {
  try {
    const brut = localStorage.getItem(CLE);
    if (!brut) return null;
    localStorage.removeItem(CLE);
    const f = JSON.parse(brut) as Partial<FormuleChoisie>;
    if (!f.plan || !f.periode || !f.devise) return null;
    return { plan: f.plan, periode: f.periode, devise: f.devise };
  } catch {
    return null;
  }
}
