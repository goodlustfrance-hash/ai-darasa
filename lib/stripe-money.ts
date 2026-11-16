/** Les prix métier sont en unités majeures ; Stripe attend des unités mineures. */
export function stripeAmount(amount: number, currency: string): number {
  const factor = { EUR: 100, USD: 100, XOF: 1, XAF: 1, MAD: 100, GBP: 100, CAD: 100, CHF: 100 }[currency.toUpperCase()];
  if (!factor || !Number.isFinite(amount) || amount <= 0) throw new Error("Montant ou devise non pris en charge par le paiement en ligne.");
  const result = Math.round(amount * factor);
  if (!Number.isSafeInteger(result) || result <= 0 || result > 99_999_999) throw new Error("Montant hors limites.");
  return result;
}

/** L'abonnement finance la plateforme : aucune commission sur les formations. */
export function courseSettlement(amount: number, currency: string) {
  const total = stripeAmount(amount, currency);
  const commission = 0;
  return { total, commission, organization: total - commission };
}
