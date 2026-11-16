import ar from "./ar.json";
import en from "./en.json";
import es from "./es.json";
import pt from "./pt.json";
import { compiler, traduire, type Dictionnaire } from "./moteur";

// ============================================================
// Le dictionnaire intégré, vu du serveur.
//
// Le serveur ne traduit rien : il a seulement besoin de savoir si une phrase
// est DÉJÀ couverte, pour ne pas la mettre dans la file d'attente du Super
// Admin — ni la faire traduire une seconde fois par l'IA, moins bien.
// ============================================================

const INTEGRES: Record<string, Record<string, string>> = {
  en: en as Record<string, string>,
  es: es as Record<string, string>,
  pt: pt as Record<string, string>,
  ar: ar as Record<string, string>,
};

const prets = new Map<string, Dictionnaire>();

function dictionnaire(lang: string): Dictionnaire | null {
  const brut = INTEGRES[lang];
  if (!brut) return null;
  let pret = prets.get(lang);
  if (!pret) {
    pret = compiler(brut);
    prets.set(lang, pret);
  }
  return pret;
}

/** La phrase est-elle traduite par le dictionnaire livré avec le site ? */
export function connueNativement(lang: string, phrase: string): boolean {
  const d = dictionnaire(lang);
  return !!d && traduire(d, phrase) != null;
}

/** Nombre de phrases et de modèles livrés pour cette langue. */
export function tailleIntegree(lang: string): number {
  return dictionnaire(lang)?.taille ?? 0;
}
