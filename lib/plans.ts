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

/** Libre : le Super Admin crée ses propres formules. */
export type PlanId = string;
export type Periode = "monthly" | "yearly" | "lifetime";
export type Devise = "EUR" | "USD" | "XOF";

export const DEVISES: Record<Devise, { symbole: string; label: string }> = {
  EUR: { symbole: "€", label: "Euro" },
  USD: { symbole: "$", label: "Dollar US" },
  XOF: { symbole: "FCFA", label: "Franc CFA" },
};

/** Montants par devise. `lifetime` n'existe que sur l'offre la plus haute. */
export type Grille = Record<Devise, number>;

export interface Plan {
  id: PlanId;
  nom: string;
  accroche: string;
  mensuel: Grille;
  annuel: Grille;
  /** Formations publiables PAR MOIS ; null = sans limite */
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
      "5 formations publiées par mois",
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
      "30 formations publiées par mois",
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
      "Formations sans limite, chaque mois",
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

// ============================================================
// Catalogue modifiable.
//
// Les valeurs ci-dessus ne sont que le point de départ : le Super Admin
// ajoute, retire et renomme les formules, change les prix et les libellés
// des boutons. Le catalogue publié vit dans `platform_settings`, comme
// l'habillage de la page d'accueil.
// ============================================================

export interface Catalogue {
  plans: Plan[];
  lifetime: {
    actif: boolean;
    nom: string;
    accroche: string;
    prix: Grille;
    avantages: string[];
    /**
     * Nombre total de licences à vie mises en vente.
     *
     * Laissé vide, aucun compteur ne s'affiche. Renseigné, la page publique
     * montre le nombre RÉELLEMENT restant, déduit des licences déjà
     * vendues — un décompte qui ne descend jamais serait un argument
     * commercial mensonger, et la loi française le voit ainsi.
     */
    places?: number | null;
  };
  textes: {
    titre: string;
    sousTitre: string;
    mensuel: string;
    annuel: string;
    economie: string;
    bouton: string;
    vedette: string;
    paiementUnique: string;
  };
  faq: { q: string; r: string }[];
}

export const CATALOGUE_DEFAUT: Catalogue = {
  plans: PLANS,
  lifetime: {
    actif: true,
    nom: LIFETIME.nom,
    accroche: LIFETIME.accroche,
    prix: LIFETIME.prix,
    avantages: [...LIFETIME.avantages],
  },
  textes: {
    titre: "Tarifs",
    sousTitre:
      "Une formule par taille d'organisme. Vos formations, votre marque, vos étudiants — et vos propres clés d'IA.",
    mensuel: "Mensuel",
    annuel: "Annuel",
    economie: "Deux mois offerts sur chaque formule payée à l'année.",
    bouton: "Choisir cette formule",
    vedette: "Le plus choisi",
    paiementUnique: "paiement unique",
  },
  faq: [
    {
      q: "Les frais d'IA sont-ils compris ?",
      r: "Non, et c'est volontaire : chaque organisation branche ses propres clés (Gemini, OpenAI, Mistral, OpenRouter…) et paie sa consommation directement au fournisseur, au prix coûtant. Vous ne payez ici que la plateforme.",
    },
    {
      q: "Puis-je faire payer mes formations à mes étudiants ?",
      r: "Oui. Chaque formation a son prix et sa devise, ou reste gratuite. L'argent va à votre organisation.",
    },
    {
      q: "Que se passe-t-il si je dépasse les limites de ma formule ?",
      r: "Rien ne s'efface. Vous êtes prévenu et vous pouvez passer à la formule supérieure ; le reliquat de la période en cours est déduit.",
    },
    {
      q: "La licence à vie est-elle vraiment sans échéance ?",
      r: "Oui. Un paiement unique, aucun renouvellement, et toutes les évolutions futures comprises.",
    },
  ],
};

/** Complète un catalogue partiel : une clé absente reprend le défaut. */
export function normaliserCatalogue(brut: unknown): Catalogue {
  const c = (brut ?? {}) as Partial<Catalogue>;
  const plans = Array.isArray(c.plans) && c.plans.length ? c.plans : CATALOGUE_DEFAUT.plans;
  return {
    plans,
    lifetime: { ...CATALOGUE_DEFAUT.lifetime, ...(c.lifetime ?? {}) },
    textes: { ...CATALOGUE_DEFAUT.textes, ...(c.textes ?? {}) },
    faq: Array.isArray(c.faq) ? c.faq : CATALOGUE_DEFAUT.faq,
  };
}

export async function fetchCatalogue(): Promise<Catalogue> {
  try {
    const res = await fetch("/api/public/plans", { cache: "no-store" });
    const data = await res.json();
    return normaliserCatalogue(data?.catalogue);
  } catch {
    return CATALOGUE_DEFAUT;
  }
}

export async function publishCatalogue(c: Catalogue): Promise<void> {
  const res = await fetch("/api/public/plans", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(c),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error ?? "Publication impossible.");
  }
}

export function planParId(id: string, plans: Plan[] = PLANS): Plan | undefined {
  return plans.find((p) => p.id === id);
}

/**
 * Montant à payer. Le prix de la licence à vie ne dépend pas de la formule :
 * il est passé à part, car il vient du catalogue publié.
 */
export function montant(
  plan: Plan,
  periode: Periode,
  devise: Devise,
  prixAVie?: Grille
): number {
  if (periode === "lifetime") return (prixAVie ?? LIFETIME.prix)[devise];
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
