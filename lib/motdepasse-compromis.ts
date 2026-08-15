import "server-only";
import { createHash } from "crypto";

// ============================================================
// Mots de passe présents dans des fuites connues (Have I Been Pwned).
//
// Un mot de passe peut respecter toutes les règles de complexité et figurer
// pourtant dans des milliards de comptes compromis — « Password123! » en est
// l'exemple canonique. Les attaques par dictionnaire partent justement de ces
// listes : la complexité seule ne protège pas de la réutilisation.
//
// LE MOT DE PASSE N'EST JAMAIS TRANSMIS. Le protocole est celui du
// k-anonymat : on calcule son empreinte SHA-1 localement, on envoie les
// CINQ PREMIERS caractères de cette empreinte, et le service renvoie tous
// les suffixes qu'il connaît pour ce préfixe — plusieurs centaines. La
// comparaison finale se fait ici. Le service ne peut donc pas savoir quel
// mot de passe a été testé, ni même pour quel compte.
//
// SHA-1 est imposé par l'API et ne sert qu'à cette recherche ; le stockage
// reste en bcrypt.
// ============================================================

const DELAI_MS = 3_000;

/**
 * Le mot de passe figure-t-il dans une fuite connue ?
 *
 * En cas d'indisponibilité du service, retourne `false` — on laisse passer.
 * C'est un choix délibéré : refuser une inscription parce qu'un service tiers
 * ne répond pas transformerait une vérification de confort en panne
 * bloquante. Les règles de longueur et de complexité, elles, s'appliquent
 * toujours et ne dépendent de personne.
 */
export async function motDePasseCompromis(motDePasse: string): Promise<boolean> {
  try {
    const empreinte = createHash("sha1").update(motDePasse, "utf8").digest("hex").toUpperCase();
    const prefixe = empreinte.slice(0, 5);
    const suffixe = empreinte.slice(5);

    const reponse = await fetch(`https://api.pwnedpasswords.com/range/${prefixe}`, {
      // « Padding » : le service ajoute de faux suffixes pour que la TAILLE
      // de la réponse ne trahisse pas le préfixe demandé à un observateur.
      headers: { "Add-Padding": "true", "User-Agent": "AI-Darasa-Security-Check" },
      signal: AbortSignal.timeout(DELAI_MS),
      cache: "no-store",
    });
    if (!reponse.ok) return false;

    const corps = await reponse.text();
    for (const ligne of corps.split("\n")) {
      const [suffixeConnu, occurrences] = ligne.trim().split(":");
      if (suffixeConnu !== suffixe) continue;
      // Les faux suffixes du padding sont annoncés avec un compte de 0.
      return Number(occurrences) > 0;
    }
    return false;
  } catch {
    return false;
  }
}
