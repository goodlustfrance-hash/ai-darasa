// ============================================================
// Un appel de génération, avec ses reprises.
//
// Chaque étape de la génération — plan, leçon, diaporama, relevé de QCM —
// appelle le serveur de la même façon et rencontre les mêmes accidents :
// un quota à la minute, un fournisseur lent, une réponse qui n'est pas du
// JSON. La page les traitait à trois endroits, de trois façons ; le plan,
// lui, n'était JAMAIS réessayé, si bien qu'un seul accident à la première
// étape faisait tomber toute la génération.
//
// Tout passe maintenant par ici. Ce module tourne dans le navigateur, mais
// ne touche ni à l'interface ni à l'horloge directement : l'attente et
// l'appel réseau sont remplaçables, ce qui permet de l'éprouver sans rien
// attendre.
// ============================================================

export interface OptionsAppel {
  /** Nombre d'essais au total. */
  essais?: number;
  /** Appelé avant chaque attente, pour que l'écran dise pourquoi rien ne bouge. */
  surAttente?: (motif: string, secondes: number) => void;
  /** Le formateur a-t-il demandé l'arrêt ? */
  arret?: () => boolean;
  attendre?: (ms: number) => Promise<void>;
  appel?: typeof fetch;
}

/** L'arrêt demandé par le formateur — distinct d'une panne. */
export class GenerationArretee extends Error {
  constructor() {
    super("Génération arrêtée.");
    this.name = "GenerationArretee";
  }
}

const EST_UN_QUOTA = /quota|429|patientez|rate.?limit|trop de générations/i;
const EST_UN_DELAI = /n'a pas répondu|trop de temps|timeout|504|502|aucun fournisseur n'a répondu/i;

/**
 * Lit une réponse sans supposer qu'elle est du JSON.
 *
 * Les routes longues envoient des espaces avant leur JSON pour garder la
 * connexion ouverte : `JSON.parse` les ignore. Ce qui n'est pas du JSON du
 * tout vient d'un serveur intermédiaire — sa page d'erreur — et on en tire
 * au moins le code.
 */
export function lireCorps<T>(brut: string, status: number): T & { error?: string; lents?: string[] } {
  try {
    return JSON.parse(brut) as T & { error?: string; lents?: string[] };
  } catch {
    const coupe = status === 504 || status === 502 || /timeout|gateway/i.test(brut);
    return {
      error: coupe
        ? `Le serveur a coupé la requête avant la réponse (HTTP ${status}).`
        : `Réponse inattendue du serveur (HTTP ${status}). ${brut.trim().slice(0, 120)}`,
    } as T & { error?: string; lents?: string[] };
  }
}

/**
 * Appelle une route de génération et rend son résultat.
 *
 * Lève une `Error` dont le message est lisible par le formateur quand tous
 * les essais ont échoué.
 *
 *   · quota à la minute  → on attend (20 s, puis 40 s…) et on recommence ;
 *   · fournisseur lent   → on recommence aussitôt en demandant au serveur de
 *     commencer par un AUTRE fournisseur (`eviter`) ;
 *   · session, paramètres, clé absente → inutile d'insister, on remonte.
 */
export async function appelerGeneration<T>(
  url: string,
  corps: Record<string, unknown>,
  options: OptionsAppel = {}
): Promise<T> {
  const essais = options.essais ?? 3;
  const appel = options.appel ?? fetch;
  const attendre = options.attendre ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const eviter = new Set<string>();
  let dernier = "";

  for (let essai = 0; essai < essais; essai++) {
    if (options.arret?.()) throw new GenerationArretee();

    let status = 0;
    let data: T & { error?: string; lents?: string[] };
    try {
      const res = await appel(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(eviter.size ? { ...corps, eviter: Array.from(eviter) } : corps),
      });
      status = res.status;
      data = lireCorps<T>(await res.text(), status);
      if (res.ok && !data.error) return data;
    } catch (e) {
      // Réseau coupé, serveur injoignable : même traitement qu'un délai.
      data = { error: `Le serveur n'a pas répondu (${e instanceof Error ? e.message : "réseau"}).` } as T & {
        error?: string;
      };
    }

    dernier = data.error ?? `Erreur ${status}`;

    // Rien de ce qui suit ne se répare en recommençant.
    if (status === 401 || status === 403) throw new Error(dernier);
    if (status === 400 || status === 424) throw new Error(dernier);

    const dernierEssai = essai === essais - 1;
    if (dernierEssai) break;

    if (data.lents?.length || EST_UN_DELAI.test(dernier)) {
      for (const f of data.lents ?? []) eviter.add(f);
      options.surAttente?.("Le fournisseur a été trop lent — nouvel essai avec un autre", 3);
      await attendre(3_000);
      continue;
    }
    if (EST_UN_QUOTA.test(dernier)) {
      const secondes = 20 * (essai + 1);
      options.surAttente?.("Quota du fournisseur atteint — reprise automatique", secondes);
      await attendre(secondes * 1000);
      continue;
    }
    // Erreur d'une autre nature : la rejouer donnerait la même.
    break;
  }

  throw new Error(dernier || "Erreur de génération");
}
