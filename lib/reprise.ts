export type Reprise = { lecon: string; bloc?: string; fraction?: number };

export function lireReprise(valeur: unknown): Reprise | null {
  if (!valeur || typeof valeur !== "object") return null;
  const { lecon, bloc, fraction } = valeur as Partial<Reprise>;
  if (typeof lecon !== "string" || !lecon || lecon.length > 191) return null;
  if (typeof bloc !== "string" || !bloc || bloc.length > 191) return { lecon };
  return { lecon, bloc, fraction: typeof fraction === "number" && Number.isFinite(fraction)
    ? Math.max(0, Math.min(1, fraction)) : 0 };
}

export function choisirReprise(lecons: string[], faites: string[], position: unknown): Reprise | null {
  const repere = lireReprise(position);
  if (repere && lecons.includes(repere.lecon)) return repere;
  const finies = new Set(faites);
  const lecon = lecons.find(id => !finies.has(id)) ?? lecons[lecons.length - 1];
  return lecon ? { lecon } : null;
}
