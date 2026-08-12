// ============================================================
// Le règlement d'une formation payante.
//
// Une seule règle, écrite une seule fois : une formation dont le prix est
// supérieur à zéro ne s'ouvre que si un administrateur a constaté le
// paiement. Le prix est relu sur la formation, jamais sur l'inscription —
// une ligne créée avant cette règle, ou par une validation de compte, n'a
// pas de montant enregistré et passerait sinon au travers.
//
// La plateforme n'encaisse rien : l'argent va directement à l'organisme,
// qui est donc le seul à pouvoir dire qu'il l'a reçu.
// ============================================================

/** Prix affiché d'une formation, tel qu'enregistré par son organisme. */
export function prixFormation(content: Record<string, unknown> | null | undefined): {
  montant: number;
  devise: string;
} {
  const brut = Number((content?.price as number | undefined) ?? 0);
  return {
    montant: Number.isFinite(brut) && brut > 0 ? Math.round(brut) : 0,
    devise: String((content?.currency as string | undefined) ?? "EUR").slice(0, 8),
  };
}

/** La formation est-elle payante ? */
export function estPayante(content: Record<string, unknown> | null | undefined): boolean {
  return prixFormation(content).montant > 0;
}

/**
 * L'étudiant peut-il suivre cette formation ?
 *
 * Gratuite : oui. Payante : seulement si le règlement a été constaté.
 */
export function reglementEnRegle(
  content: Record<string, unknown> | null | undefined,
  paiementConstateLe: Date | null | undefined
): boolean {
  if (!estPayante(content)) return true;
  return Boolean(paiementConstateLe);
}
