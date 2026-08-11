// ============================================================
// Offres d'abonnement des organisations.
//
// Les montants sont écrits en clair, une valeur par devise, plutôt que
// convertis depuis l'euro : un taux de change figé dans le code vieillit
// mal, et un prix public doit être un nombre rond décidé, pas le résultat
// d'une division.
//
// Trois formules mensuelles ou annuelles, plus une licence à vie.
// ============================================================

export type PlanId = "essentiel" | "pro" | "illimite";
export type Periode = "monthly" | "yearly" | "lifetime";
export type Devise = "EUR" | "USD" | "XOF";

export const DEVISES: Record<Devise, { symbole: string; label: string }> = {
  EUR: { symbole: "€", label: "Euro" },
  USD: { symbole: "$", label: "Dollar US" },
  XOF: { symbole: "FCFA", label: "Franc CFA" },
};

/** Montants par devise. `lifetime` n'existe que sur l'offre la plus haute. */
type Grille = Record<Devise, number>;

export interface Plan {
  id: PlanId;
  nom: string;
  accroche: string;
  mensuel: Grille;
  annuel: Grille;
  /** Nombre maximal de formations publiées, null = sans limite */
  formations: number | null;
  /** Nombre maximal d'étudiants inscrits, null = sans limite */
  etudiants: number | null;
  /** Comptes administrateurs de l'organisation */
  admins: number;
  avantages: string[];
  /** Mis en avant sur la page de tarifs */
  vedette?: boolean;
}

export const PLANS: Plan[] = [
  {
    id: "essentiel",
    nom: "Essentiel",
    accroche: "Pour lancer votre premier catalogue",
    mensuel: { EUR: 29, USD: 32, XOF: 19000 },
    annuel: { EUR: 290, USD: 320, XOF: 190000 },
    formations: 5,
    etudiants: 100,
    admins: 1,
    avantages: [
      "5 formations publiées",
      "Jusqu'à 100 étudiants",
      "Génération IA avec vos propres clés",
      "Voix off neurale et quiz",
      "Certificats PDF",
      "Votre logo et vos couleurs",
    ],
  },
  {
    id: "pro",
    nom: "Pro",
    accroche: "Pour un organisme qui forme au quotidien",
    mensuel: { EUR: 79, USD: 89, XOF: 52000 },
    annuel: { EUR: 790, USD: 890, XOF: 520000 },
    formations: 30,
    etudiants: 1000,
    admins: 5,
    avantages: [
      "30 formations publiées",
      "Jusqu'à 1 000 étudiants",
      "5 comptes administrateurs",
      "Exports PDF, HTML et SCORM",
      "Fiches de formation partageables",
      "Statistiques de progression détaillées",
      "Support par email sous 48 h",
    ],
    vedette: true,
  },
  {
    id: "illimite",
    nom: "Illimité",
    accroche: "Pour les réseaux et les grands centres",
    mensuel: { EUR: 199, USD: 219, XOF: 130000 },
    annuel: { EUR: 1990, USD: 2190, XOF: 1300000 },
    formations: null,
    etudiants: null,
    admins: 20,
    avantages: [
      "Formations et étudiants sans limite",
      "20 comptes administrateurs",
      "Sous-domaine personnalisé",
      "Accès anticipé aux nouveautés",
      "Support prioritaire",
    ],
  },
];

/** Licence à vie : un paiement unique, aucune échéance. */
export const LIFETIME = {
  id: "illimite" as PlanId,
  nom: "À vie",
  accroche: "Un paiement unique, la plateforme pour toujours",
  prix: { EUR: 2490, USD: 2790, XOF: 1630000 } as Grille,
  avantages: [
    "Tout le contenu de l'offre Illimité",
    "Aucun renouvellement, aucune échéance",
    "Toutes les évolutions futures incluses",
    "Transférable en cas de changement de structure",
  ],
};

export function planParId(id: string): Plan | undefined {
  return PLANS.find((p) => p.id === id);
}

/** Montant à payer pour une formule et une période données. */
export function montant(plan: Plan, periode: Periode, devise: Devise): number {
  if (periode === "lifetime") return LIFETIME.prix[devise];
  return periode === "yearly" ? plan.annuel[devise] : plan.mensuel[devise];
}

/** « 79 € » ou « 52 000 FCFA » — le franc CFA n'a pas de décimales. */
export function formaterMontant(valeur: number, devise: Devise): string {
  const nombre = new Intl.NumberFormat(devise === "USD" ? "en-US" : "fr-FR", {
    maximumFractionDigits: 0,
  }).format(valeur);
  return devise === "USD" ? `$${nombre}` : `${nombre} ${DEVISES[devise].symbole}`;
}

/** Économie réalisée en payant à l'année plutôt qu'au mois. */
export function moisOfferts(plan: Plan, devise: Devise): number {
  const douzeMois = plan.mensuel[devise] * 12;
  const annee = plan.annuel[devise];
  if (douzeMois <= 0) return 0;
  return Math.round(((douzeMois - annee) / douzeMois) * 12);
}

export const PERIODE_LABELS: Record<Periode, string> = {
  monthly: "par mois",
  yearly: "par an",
  lifetime: "paiement unique",
};
