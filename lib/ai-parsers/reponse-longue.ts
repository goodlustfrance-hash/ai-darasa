// ============================================================
// Une réponse JSON qui ne se fait pas couper en route.
//
// LE PROBLÈME. Un serveur intermédiaire — Nginx, par défaut — coupe une
// requête dont rien ne revient pendant soixante secondes, et rend à sa place
// une page d'erreur HTML. Le navigateur, qui attendait du JSON, ne pouvait
// alors afficher qu'un message générique : « le fournisseur a mis trop de
// temps à répondre ». Constaté le 16 novembre 2026 sur le plan d'un cours :
// le travail était peut-être sur le point d'aboutir, et le formateur n'en
// saura jamais rien.
//
// Relever le délai du serveur ne règle pas la question : il y aura toujours
// une limite quelque part, et un modèle un peu lent pour l'atteindre.
//
// LA SOLUTION. Ce qui déclenche la coupure, c'est le SILENCE, pas la durée.
// La réponse part donc tout de suite, et un espace est envoyé toutes les
// quelques secondes tant que le travail dure ; le JSON suit à la fin. Un
// analyseur JSON ignore les espaces en tête : pour le navigateur, c'est une
// réponse ordinaire, simplement arrivée lentement.
//
// Conséquence à connaître : le code HTTP est déjà parti quand le travail
// échoue. Une erreur survenue PENDANT le travail revient donc en 200, avec
// `{ "error": … }` dans le corps — ce que les appelants lisent déjà. Tout ce
// qui peut être refusé AVANT de commencer (session, débit, paramètres) doit
// l'être avant d'appeler cette fonction, avec son vrai code.
// ============================================================

/** Intervalle entre deux signes de vie. Très en dessous de toute limite courante. */
const BATTEMENT_MS = 8_000;

/**
 * Lance `travail` et rend aussitôt une réponse qui restera ouverte jusqu'à
 * son terme. `travail` rend l'objet à sérialiser ; s'il lève, `enErreur`
 * décide de ce qui est rendu à la place.
 */
export function reponseLongue(
  travail: () => Promise<unknown>,
  enErreur: (e: unknown) => unknown
): Response {
  const encodeur = new TextEncoder();
  let battement: ReturnType<typeof setInterval> | undefined;
  let ferme = false;

  const corps = new ReadableStream<Uint8Array>({
    start(controle) {
      const envoyer = (texte: string) => {
        if (!ferme) controle.enqueue(encodeur.encode(texte));
      };
      // Un premier octet tout de suite : certains serveurs n'ouvrent le
      // passage qu'une fois quelque chose reçu.
      envoyer(" ");
      battement = setInterval(() => envoyer(" "), BATTEMENT_MS);

      travail()
        .catch(enErreur)
        .then((resultat) => {
          clearInterval(battement);
          let texte: string;
          try {
            texte = JSON.stringify(resultat ?? { error: "Réponse vide." });
          } catch {
            texte = JSON.stringify({ error: "Réponse illisible." });
          }
          envoyer(texte);
          ferme = true;
          controle.close();
        });
    },
    cancel() {
      // Le navigateur est parti : inutile de continuer à émettre.
      ferme = true;
      clearInterval(battement);
    },
  });

  return new Response(corps, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      // Nginx : ne pas retenir la réponse en mémoire tampon.
      "X-Accel-Buffering": "no",
    },
  });
}

/**
 * Ce qu'une route de génération rend quand le travail a échoué.
 *
 * `lents` nomme les fournisseurs qui ont dépassé le délai : le navigateur
 * les renvoie dans `eviter` à l'essai suivant, pour ne pas repartir du même.
 */
export function corpsDErreur(e: unknown): { error: string; lents?: string[] } {
  const message = e instanceof Error ? e.message : "Erreur de génération";
  const lents = (e as { lents?: unknown })?.lents;
  return Array.isArray(lents) && lents.length
    ? { error: message, lents: lents.map(String) }
    : { error: message };
}

/** Lit `eviter` dans le corps d'une requête : des noms de fournisseurs, rien d'autre. */
export function lireEviter(valeur: unknown): string[] {
  return (Array.isArray(valeur) ? valeur : [])
    .filter((v): v is string => typeof v === "string" && /^[a-z0-9_-]{2,30}$/i.test(v))
    .slice(0, 8);
}
