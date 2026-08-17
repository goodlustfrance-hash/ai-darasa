"use client";

import * as React from "react";
import { useLang } from "@/lib/i18n";

// ============================================================
// Traduction automatique de l'interface.
//
// Le site compte des milliers de phrases réparties sur une centaine
// d'écrans. Les envelopper une à une dans un dictionnaire aurait pris des
// jours et se serait périmé à chaque modification.
//
// Ce composant procède autrement : une fois la page affichée, il parcourt
// les textes visibles, remplace ceux qu'il connaît, et note les autres. Le
// Super Admin les fait traduire d'un clic — par l'IA déjà configurée — et le
// résultat est enregistré pour tous les visiteurs. Aucun appel réseau à
// l'affichage : les phrases déjà connues sont servies depuis le cache.
//
// Ce qui n'est JAMAIS traduit : le code, les zones de saisie, le contenu
// pédagogique, et tout élément marqué `data-no-translate`.
// ============================================================

// La version est dans le nom : les caches constitués avant la correction du
// mélange de langues contiennent des traductions espagnoles enregistrées sous
// la clé de l'anglais. Ils sont inutilisables et doivent être abandonnés, pas
// réparés — on ne peut pas savoir après coup quelle entrée vient d'où.
const CACHE_PREFIX = "ai-darasa-i18n-v2-";
/** Ancien nommage, purgé au premier passage. */
const CACHE_OBSOLETE = /^ai-darasa-i18n-[a-z]{2}$/;

function purgerAncienCache() {
  try {
    const aJeter: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const cle = localStorage.key(i);
      if (cle && CACHE_OBSOLETE.test(cle)) aJeter.push(cle);
    }
    for (const cle of aJeter) localStorage.removeItem(cle);
  } catch {}
}

/** Balises dont le contenu ne doit pas être touché. */
const BALISES_EXCLUES = new Set([
  "SCRIPT", "STYLE", "NOSCRIPT", "CODE", "PRE", "TEXTAREA", "INPUT", "SELECT", "OPTION",
]);

/** Une chaîne mérite-t-elle une traduction ? */
function traduisible(texte: string): boolean {
  const t = texte.trim();
  if (t.length < 2 || t.length > 400) return false;
  // Purement numérique, symbole, date, prix, identifiant technique
  if (!/[a-zà-ÿ]{2}/i.test(t)) return false;
  if (/^[\d\s.,:%€$/-]+$/.test(t)) return false;
  if (/^https?:\/\//i.test(t)) return false;
  // Adresse email et nom de domaine : rien à traduire, et ils encombraient la
  // file d'attente — « novatech.io » y figurait, renvoyé identique à chaque
  // fois par le modèle.
  if (/^[\w.+-]+@[\w-]+\.[\w.-]+$/.test(t)) return false;
  if (/^[\w-]+(\.[\w-]+)+$/.test(t)) return false;
  // Code court en capitales — FR, EN, PDF, TVA. Ce sont des sigles, pas des
  // phrases, et un modèle sollicité pour « FR » ne renvoie rien de bon : il a
  // rendu « ES ». Deux lettres ne portent pas assez de contexte pour être
  // traduites, jamais.
  if (/^[A-Z]{2,3}$/.test(t)) return false;
  return true;
}

function estExclu(noeud: Node): boolean {
  let el = noeud.parentElement;
  while (el) {
    if (BALISES_EXCLUES.has(el.tagName)) return true;
    if (el.hasAttribute("data-no-translate")) return true;
    if (el.isContentEditable) return true;
    el = el.parentElement;
  }
  return false;
}

/**
 * Textes visibles de la page.
 *
 * `connu` désigne les nœuds que nous avons DÉJÀ traduits, et il est
 * indispensable : `traduisible()` juge le texte affiché à l'instant, or ce
 * texte est parfois notre propre traduction. En arabe, elle ne contient
 * aucune lettre latine — le test la rejetait, le nœud sortait du champ de
 * vision, et plus rien ne pouvait le ramener. La page restait donc en arabe
 * quelle que soit la langue choisie ensuite, jusqu'au rechargement.
 */
function collecter(
  racine: Node,
  connu?: (n: Text) => boolean
): { noeud: Text; texte: string }[] {
  const sortie: { noeud: Text; texte: string }[] = [];
  const marcheur = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT);
  let n = marcheur.nextNode();
  while (n) {
    const noeud = n as Text;
    const texte = noeud.nodeValue ?? "";
    if ((traduisible(texte) || connu?.(noeud)) && !estExclu(n)) {
      sortie.push({ noeud, texte: texte.trim() });
    }
    n = marcheur.nextNode();
  }
  return sortie;
}

// ------------------------------------------------------------
// Dictionnaire partagé
// ------------------------------------------------------------
//
// Le dictionnaire vivait dans un `ref` du composant, donc hors d'atteinte du
// reste de l'application. Or certains composants ne PEUVENT pas être traduits
// depuis le DOM.
//
// `TitreRevele` découpe son titre en un nœud de texte par mot, pour les faire
// apparaître l'un après l'autre. Le traducteur y voyait donc cinq phrases d'un
// mot au lieu d'une phrase de cinq mots, les traduisait séparément, et le
// titre se remontait dans le désordre : « Transformez n'importe quel document
// en formation complète. » devenait « Transform any single document into a
// training complete course. » L'ordre des mots n'est pas transposable d'une
// langue à l'autre — le remettre après coup est impossible.
//
// Ces composants ont besoin de la traduction AVANT de découper. Le
// dictionnaire est donc partagé, et prévient ses lecteurs quand il change.

let dicoPartage: Record<string, string> = {};
/**
 * À quelle langue appartient le dictionnaire actuellement chargé.
 *
 * Sans ce repère, un titre s'affichait un instant dans la LANGUE PRÉCÉDENTE.
 * L'ordre est immuable : React rend d'abord — le titre demande sa traduction —
 * et les effets ne s'exécutent qu'ensuite, quand le nouveau dictionnaire est
 * enfin chargé. Entre les deux, la demande était servie par l'ancien.
 */
let langDuDico: string | null = null;
const manquantesPartagees = new Set<string>();
const abonnes = new Set<() => void>();

function publier() {
  // Une copie, et non le Set lui-même : un abonné qui se démonte pendant la
  // diffusion modifierait la collection en cours de parcours.
  for (const prevenir of Array.from(abonnes)) prevenir();
}

/**
 * Traduit une phrase entière, hors du DOM.
 *
 * À employer dans tout composant qui transforme son texte avant de le rendre :
 * découpage en mots ou en lettres, mise en forme d'une partie seulement. On
 * traduit d'abord, on découpe ensuite — jamais l'inverse.
 *
 * Le conteneur doit porter `data-no-translate`, sans quoi le parcours du DOM
 * viendrait retraduire les morceaux par-dessus.
 */
export function useTraduction(): (texte: string) => string {
  const { lang } = useLang();
  const [, rafraichir] = React.useReducer((n: number) => n + 1, 0);

  // Le dictionnaire arrive après le premier rendu — cache local, puis réseau.
  // Sans cet abonnement, un titre rendu avant son arrivée resterait français
  // pour toute la visite.
  React.useEffect(() => {
    abonnes.add(rafraichir);
    return () => {
      abonnes.delete(rafraichir);
    };
  }, []);

  return React.useCallback(
    (texte: string) => {
      if (lang === "fr") return texte;
      // Le dictionnaire en mémoire est encore celui de la langue quittée :
      // mieux vaut le français que de l'espagnol annoncé comme de l'anglais.
      if (langDuDico !== lang) return texte;
      const cle = texte.trim();
      if (!cle) return texte;
      const trad = dicoPartage[cle];
      if (!trad) {
        // Signalée comme n'importe quelle autre phrase : sans cela, ces
        // titres — les plus visibles du site — n'apparaîtraient jamais dans
        // la liste que le Super Admin fait traduire.
        manquantesPartagees.add(cle);
        return texte;
      }
      // L'espacement d'origine est conservé.
      return texte.replace(cle, trad);
    },
    [lang]
  );
}

export function AutoTranslate() {
  const { lang } = useLang();
  // Les originaux, pour pouvoir revenir au français sans recharger la page
  const originaux = React.useRef(new WeakMap<Text, string>());
  // Ce que NOUS avons écrit dans chaque nœud, la dernière fois.
  //
  // Sans ce repère, impossible de distinguer un texte que React vient de
  // remplacer d'un texte que nous avons traduit nous-mêmes — et les deux
  // écrivent dans les MÊMES nœuds.
  //
  // C'est ce qui obligeait à recharger la page. Une partie de l'interface est
  // traduite par le dictionnaire intégré : au changement de langue, React
  // réécrit ces nœuds. Nous, nous avions retenu leur toute première valeur
  // comme « original français » définitif — et nous la remettions par-dessus.
  // Le sélecteur de langue en était l'exemple le plus net : le site repassait
  // en français, mais son bouton restait figé sur « EN ». Un rechargement
  // vidait cette mémoire, et tout redevenait cohérent.
  const ecrits = React.useRef(new WeakMap<Text, string>());
  const manquantes = React.useRef(new Set<string>());
  // Ce qui a déjà été déposé sur le serveur : on ne renvoie pas deux fois la
  // même phrase, la navigation en produirait un flot inutile.
  const signalees = React.useRef(new Set<string>());

  React.useEffect(() => {
    let annule = false;
    let minuteurSignal: ReturnType<typeof setTimeout> | null = null;

    /**
     * Dépose les phrases inconnues côté serveur.
     *
     * Sans cela, le relevé ne vivait que dans l'onglet ouvert : une page
     * jamais consultée dans la langue voulue ne livrait jamais ses phrases, et
     * le panneau d'administration en traduisait une part sans le dire. Ici,
     * chaque écran affiché par n'importe quel visiteur complète la liste.
     */
    function signaler() {
      const aEnvoyer = Array.from(manquantesPartagees).filter(
        (p) => !signalees.current.has(p)
      );
      if (!aEnvoyer.length) return;
      for (const p of aEnvoyer) signalees.current.add(p);
      // Un échec est sans conséquence : la phrase reviendra au prochain
      // affichage. Rien ne doit remonter jusqu'à l'utilisateur.
      fetch("/api/public/ui-translations/manquantes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lang, phrases: aEnvoyer.slice(0, 300) }),
        keepalive: true,
      }).catch(() => {});
    }

    function planifierSignal() {
      if (minuteurSignal) clearTimeout(minuteurSignal);
      // Bien plus lâche que l'application des traductions : on attend que la
      // page se soit stabilisée plutôt que d'écrire à chaque rendu.
      minuteurSignal = setTimeout(signaler, 3000);
    }

    function appliquer() {
      for (const { noeud } of collecter(document.body, (n) => originaux.current.has(n))) {
        const actuel = noeud.nodeValue ?? "";

        // La clé est TOUJOURS le texte français d'origine. Relire le nœud
        // après traduction donnerait la traduction elle-même comme clé :
        // elle ne serait jamais trouvée, et viendrait grossir la liste des
        // phrases manquantes à chaque passage.
        //
        // Sauf quand le nœud ne contient plus ce que nous y avons mis : c'est
        // alors React qui a repris la main, et sa valeur est plus récente que
        // notre souvenir. Elle devient le nouvel original.
        if (ecrits.current.get(noeud) !== actuel) originaux.current.set(noeud, actuel);

        const brut = originaux.current.get(noeud)!;
        const cle = brut.trim();
        const trad = dicoPartage[cle];
        if (!trad) {
          manquantesPartagees.add(cle);
          // Le nœud est remis en français. Sans cela il gardait ce qu'il
          // affichait — c'est-à-dire la traduction de la langue PRÉCÉDENTE :
          // en passant de l'espagnol à l'anglais, toute phrase absente du
          // dictionnaire anglais restait en espagnol, indéfiniment.
          if (noeud.nodeValue !== brut) noeud.nodeValue = brut;
          ecrits.current.set(noeud, brut);
          continue;
        }
        // L'espacement d'origine est conservé : le retirer collerait les
        // mots à la ponctuation voisine.
        const attendu = brut.replace(cle, trad);
        if (noeud.nodeValue !== attendu) noeud.nodeValue = attendu;
        ecrits.current.set(noeud, attendu);
      }
      // Les phrases inconnues sont mises à disposition du panneau
      // d'administration, qui les fera traduire en une fois.
      (window as unknown as { __i18nManquantes?: string[] }).__i18nManquantes =
        Array.from(manquantesPartagees);
      planifierSignal();
    }

    function restaurer() {
      for (const { noeud } of collecter(document.body, (n) => originaux.current.has(n))) {
        const brut = originaux.current.get(noeud);
        if (brut == null) continue;

        // Le nœud a-t-il bougé depuis notre dernière écriture ? Si oui, React
        // l'a repris — au retour au français, il vient précisément d'y écrire
        // le texte français. Le nôtre est périmé : on l'oublie au lieu de le
        // remettre par-dessus.
        if (ecrits.current.get(noeud) !== (noeud.nodeValue ?? "")) {
          originaux.current.delete(noeud);
          ecrits.current.delete(noeud);
          continue;
        }

        noeud.nodeValue = brut;
        ecrits.current.set(noeud, brut);
      }
    }

    if (lang === "fr") {
      restaurer();
      return;
    }

    manquantesPartagees.clear();
    // Le déjà-signalé vaut pour UNE langue : le conserver en changeant de
    // langue ferait taire des phrases jamais déposées pour la nouvelle.
    signalees.current = new Set();

    // ⚠️ Le dictionnaire aussi appartient à UNE langue.
    //
    // Il n'était pas vidé en changeant de langue. En passant de l'espagnol à
    // l'anglais, la page était donc d'abord repeinte en espagnol, puis le
    // dictionnaire anglais venait se FUSIONNER par-dessus : toute phrase
    // absente de l'anglais gardait sa traduction espagnole. Le mélange était
    // ensuite enregistré sous la clé de l'anglais — d'où des restes qui ne
    // partaient plus, même en rechargeant.
    dicoPartage = {};
    langDuDico = null;
    purgerAncienCache();

    (async () => {
      // Cache local d'abord : la traduction doit être instantanée à la
      // deuxième visite, sans attendre le réseau.
      try {
        const brut = localStorage.getItem(CACHE_PREFIX + lang);
        if (brut) {
          dicoPartage = JSON.parse(brut);
          langDuDico = lang;
        }
      } catch {}
      if (Object.keys(dicoPartage).length) {
        // Les composants qui traduisent hors du DOM sont prévenus les
        // premiers : ils doivent se rendre à nouveau, le parcours du DOM ne
        // les concerne pas.
        publier();
        appliquer();
      }

      try {
        const res = await fetch(`/api/public/ui-translations?lang=${lang}`, { cache: "no-store" });
        const data = await res.json();
        if (annule) return;
        // Fusion et non remplacement : une réponse vide — dictionnaire pas
        // encore constitué, base momentanément injoignable — effacerait
        // sinon le cache et remettrait toute la page en français.
        const distant = (data?.dictionary ?? {}) as Record<string, string>;
        if (Object.keys(distant).length) {
          dicoPartage = { ...dicoPartage, ...distant };
          langDuDico = lang;
          try {
            localStorage.setItem(CACHE_PREFIX + lang, JSON.stringify(dicoPartage));
          } catch {}
        }
      } catch {}

      if (annule) return;
      publier();
      appliquer();
    })();

    // La navigation ne recharge pas la page : sans observateur, seuls les
    // écrans déjà présents au montage seraient traduits.
    // Ici `lang` n'est jamais « fr » : le cas est traité plus haut par un
    // retour anticipé. Le passage est différé d'un souffle — écrire dans un
    // nœud déclenche l'observateur, et sans cette temporisation chaque
    // traduction en relancerait une autre.
    let minuteur: ReturnType<typeof setTimeout> | null = null;
    const obs = new MutationObserver(() => {
      if (minuteur) clearTimeout(minuteur);
      minuteur = setTimeout(appliquer, 120);
    });
    obs.observe(document.body, { childList: true, subtree: true, characterData: true });

    return () => {
      annule = true;
      if (minuteur) clearTimeout(minuteur);
      // Le relevé en attente part avant de quitter l'écran : sans cela, une
      // page traversée en moins de trois secondes n'aurait rien livré.
      if (minuteurSignal) {
        clearTimeout(minuteurSignal);
        signaler();
      }
      obs.disconnect();
    };
  }, [lang]);

  return null;
}
