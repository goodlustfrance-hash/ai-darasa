"use client";

import * as React from "react";
import { useLang } from "@/lib/i18n";
import { compiler, traduire, type Dictionnaire } from "@/lib/i18n-natif/moteur";

// ============================================================
// Traduction de l'interface, à l'affichage.
//
// Le site est écrit en français, directement dans les composants. Ce
// composant parcourt les textes affichés et remplace ceux qu'il connaît.
//
// D'OÙ VIENNENT LES TRADUCTIONS. De deux dictionnaires, par langue :
//
//   1. le dictionnaire INTÉGRÉ (lib/i18n-natif/<langue>.json), livré avec le
//      site. Il couvre toutes les phrases écrites dans le code — relevées par
//      scripts/i18n-extraire.cjs — et il est rédigé, pas généré à la volée.
//      C'est lui qui fait foi.
//   2. le dictionnaire DE LA BASE, que le Super Admin fait compléter par l'IA.
//      Il ne sert plus qu'à ce que le code ne peut pas connaître : les textes
//      saisis dans l'administration (accueil personnalisé, formules, pages).
//
// Auparavant, seul le second existait : une langue n'était traduite que si
// quelqu'un avait ouvert chaque écran dans cette langue puis cliqué, soixante
// phrases à la fois. Le portugais en comptait cent.
//
// Ce qui n'est JAMAIS traduit : le code, les zones de saisie, et tout élément
// marqué `data-no-translate` (le contenu rédigé par les formateurs).
// ============================================================

/** Un fichier par langue, chargé seulement quand elle est choisie. */
const DICTIONNAIRES: Record<string, () => Promise<Record<string, string>>> = {
  en: () => import("@/lib/i18n-natif/en.json").then((m) => m.default as Record<string, string>),
  es: () => import("@/lib/i18n-natif/es.json").then((m) => m.default as Record<string, string>),
  pt: () => import("@/lib/i18n-natif/pt.json").then((m) => m.default as Record<string, string>),
  ar: () => import("@/lib/i18n-natif/ar.json").then((m) => m.default as Record<string, string>),
};

// Le cache local ne garde que le dictionnaire de la base : l'intégré arrive
// avec le site. La version est dans le nom — les caches précédents mêlaient
// les deux, et le plus ancien mêlait même les langues entre elles.
const CACHE_PREFIX = "ai-darasa-i18n-v3-";
const CACHE_OBSOLETE = /^ai-darasa-i18n-(v2-)?[a-z]{2}$/;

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

/** Balises dont le texte ne doit pas être touché. */
const BALISES_EXCLUES = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "CODE", "PRE", "TEXTAREA", "INPUT"]);

/** Attributs lus par l'utilisateur : texte d'attente, infobulle, description. */
const ATTRIBUTS = ["placeholder", "title", "aria-label", "alt"];
const SELECTEUR_ATTRIBUTS = ATTRIBUTS.map((a) => `[${a}]`).join(",");

/** Au-delà, ce n'est plus une phrase d'interface mais un texte rédigé. */
const LONGUEUR_MAX = 900;
/** La file d'attente du Super Admin n'accepte pas plus long. */
const LONGUEUR_SIGNALEE = 400;

/** Une chaîne mérite-t-elle une traduction ? */
function traduisible(texte: string): boolean {
  const t = texte.trim();
  if (t.length < 2 || t.length > LONGUEUR_MAX) return false;
  // Purement numérique, symbole, date, prix, identifiant technique
  if (!/[a-zà-ÿ]{2}/i.test(t)) return false;
  if (/^[\d\s.,:%€$/-]+$/.test(t)) return false;
  if (/^https?:\/\/\S*$/i.test(t)) return false;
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

/** L'élément, ou l'un de ses parents, interdit-il la traduction de son texte ? */
function texteExclu(depart: Element | null): boolean {
  for (let el = depart; el; el = el.parentElement) {
    if (BALISES_EXCLUES.has(el.tagName)) return true;
    // Sans attribut `value`, la valeur d'une option EST son texte : le
    // traduire changerait ce que le formulaire envoie.
    if (el.tagName === "OPTION" && !el.hasAttribute("value")) return true;
    if (el.hasAttribute("data-no-translate")) return true;
    if ((el as HTMLElement).isContentEditable) return true;
  }
  return false;
}

/** Même question pour un attribut : un champ de saisie garde son texte d'attente traduisible. */
function attributExclu(depart: Element): boolean {
  for (let el: Element | null = depart; el; el = el.parentElement) {
    if (el.hasAttribute("data-no-translate")) return true;
    if (el.tagName === "CODE" || el.tagName === "PRE") return true;
    if (el !== depart && (el as HTMLElement).isContentEditable) return true;
  }
  return false;
}

// ------------------------------------------------------------
// État partagé
// ------------------------------------------------------------
//
// Le dictionnaire vit hors du composant : certains composants ne PEUVENT pas
// être traduits depuis le DOM, et doivent le consulter eux-mêmes.
//
// `TitreRevele` découpe son titre en un nœud de texte par mot, pour les faire
// apparaître l'un après l'autre. L'ordre des mots n'est pas transposable d'une
// langue à l'autre : il lui faut la traduction AVANT de découper.

let dico: Dictionnaire | null = null;
/**
 * À quelle langue appartient le dictionnaire chargé.
 *
 * Sans ce repère, un titre s'affichait un instant dans la LANGUE PRÉCÉDENTE :
 * React rend d'abord — le titre demande sa traduction — et les effets, qui
 * chargent le nouveau dictionnaire, ne s'exécutent qu'ensuite.
 */
let langDuDico: string | null = null;
const manquantesPartagees = new Set<string>();
const abonnes = new Set<() => void>();

function publier() {
  // Une copie, et non le Set lui-même : un abonné qui se démonte pendant la
  // diffusion modifierait la collection en cours de parcours.
  for (const prevenir of Array.from(abonnes)) prevenir();
}

function noterManquante(texte: string) {
  const cle = texte.trim();
  if (cle.length <= LONGUEUR_SIGNALEE) manquantesPartagees.add(cle);
}

/** Retire le voile posé avant l'affichage par le script de app/layout.tsx. */
export function leverLeVoile() {
  try {
    document.documentElement.classList.remove("i18n-attente");
  } catch {}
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

  // Le dictionnaire arrive après le premier rendu. Sans cet abonnement, un
  // titre rendu avant son arrivée resterait français pour toute la visite.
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
      if (!dico || langDuDico !== lang) return texte;
      const cle = texte.trim();
      if (!cle) return texte;
      const trad = traduire(dico, cle);
      if (trad == null) {
        noterManquante(cle);
        return texte;
      }
      // L'espacement d'origine est conservé.
      const debut = texte.indexOf(cle);
      return texte.slice(0, debut) + trad + texte.slice(debut + cle.length);
    },
    [lang]
  );
}

interface FicheAttribut {
  brut: string;
  ecrit: string;
}

export function AutoTranslate() {
  const { lang } = useLang();
  // Les originaux, pour pouvoir revenir au français sans recharger la page.
  const originaux = React.useRef(new WeakMap<Text, string>());
  // Ce que NOUS avons écrit dans chaque nœud, la dernière fois.
  //
  // Sans ce repère, impossible de distinguer un texte que React vient de
  // remplacer d'un texte que nous avons traduit nous-mêmes — et les deux
  // écrivent dans les MÊMES nœuds. Quand le nœud ne contient plus ce que nous
  // y avons mis, c'est React qui a repris la main : sa valeur est plus récente
  // que notre souvenir, et devient le nouvel original.
  const ecrits = React.useRef(new WeakMap<Text, string>());
  const attributs = React.useRef(new WeakMap<Element, Record<string, FicheAttribut>>());
  // Le titre de l'onglet : même principe, pour une seule chaîne.
  const titre = React.useRef<FicheAttribut | null>(null);
  // Ce qui a déjà été déposé sur le serveur : on ne renvoie pas deux fois la
  // même phrase, la navigation en produirait un flot inutile.
  const signalees = React.useRef(new Set<string>());

  React.useEffect(() => {
    let annule = false;
    let minuteurSignal: ReturnType<typeof setTimeout> | null = null;

    /**
     * Dépose côté serveur les phrases restées sans traduction — celles que le
     * dictionnaire intégré ne peut pas connaître. Le Super Admin les fait
     * compléter depuis son panneau.
     */
    function signaler() {
      const aEnvoyer = Array.from(manquantesPartagees).filter((p) => !signalees.current.has(p));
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
      // On attend que la page se soit stabilisée plutôt que d'écrire à chaque rendu.
      minuteurSignal = setTimeout(signaler, 3000);
    }

    // ── Texte ──────────────────────────────────────────────────────────

    function ecrire(noeud: Text, brut: string, valeur: string) {
      originaux.current.set(noeud, brut);
      if (noeud.nodeValue !== valeur) noeud.nodeValue = valeur;
      ecrits.current.set(noeud, valeur);
    }

    /** Rend son texte français à un nœud que nous avions traduit. */
    function remettre(noeud: Text, brut: string) {
      if (!originaux.current.has(noeud)) return;
      if (noeud.nodeValue !== brut) noeud.nodeValue = brut;
      ecrits.current.set(noeud, brut);
    }

    /**
     * Traduit une SUITE de nœuds de texte voisins.
     *
     * React crée un nœud par morceau : « {n} leçon{s} sur {total} » en donne
     * cinq. Traduits un à un, ils donnaient des phrases dans l'ordre des mots
     * français, avec des accords français. On reconstitue donc la phrase, on
     * la traduit entière, et on l'écrit dans le premier nœud — les autres sont
     * vidés, pas retirés : ils appartiennent à React, qui continue d'y écrire.
     */
    function traiterSuite(d: Dictionnaire, noeuds: Text[]) {
      if (texteExclu(noeuds[0].parentElement)) return;

      let dejaVue = false;
      const bruts = noeuds.map((n) => {
        const actuel = n.nodeValue ?? "";
        if (originaux.current.has(n)) {
          dejaVue = true;
          if (ecrits.current.get(n) !== actuel) originaux.current.set(n, actuel);
          return originaux.current.get(n)!;
        }
        return actuel;
      });

      const entier = bruts.join("");
      if (!dejaVue && !traduisible(entier)) return;

      const trad = traduisible(entier) ? traduire(d, entier) : null;
      if (trad != null) {
        // L'espacement de bord est conservé : le retirer collerait les mots à
        // la ponctuation ou à la balise voisine.
        const tete = /^\s*/.exec(entier)![0];
        const queue = /\s*$/.exec(entier)![0];
        ecrire(noeuds[0], bruts[0], tete + trad + queue);
        for (let i = 1; i < noeuds.length; i += 1) ecrire(noeuds[i], bruts[i], "");
        return;
      }

      // Phrase inconnue. Chaque morceau est tenté pour lui-même : un libellé
      // connu collé à une valeur saisie (« Formateur : Awa ») reste traduisible.
      noeuds.forEach((n, i) => {
        const brut = bruts[i];
        if (!traduisible(brut)) {
          remettre(n, brut);
          return;
        }
        const morceau = noeuds.length > 1 ? traduire(d, brut) : null;
        if (morceau == null) {
          // Le nœud est remis en français. Sans cela il gardait la traduction
          // de la langue PRÉCÉDENTE, indéfiniment.
          remettre(n, brut);
          noterManquante(brut);
          return;
        }
        const net = brut.trim();
        const debut = brut.indexOf(net);
        ecrire(n, brut, brut.slice(0, debut) + morceau + brut.slice(debut + net.length));
      });
    }

    // ── Attributs ──────────────────────────────────────────────────────

    function traiterAttributs(d: Dictionnaire, el: Element) {
      let fiches = attributs.current.get(el);
      for (const nom of ATTRIBUTS) {
        const actuel = el.getAttribute(nom);
        if (actuel == null) continue;

        let fiche = fiches?.[nom];
        if (fiche && fiche.ecrit !== actuel) fiche = undefined; // React a réécrit l'attribut
        const brut = fiche ? fiche.brut : actuel;
        if (!traduisible(brut)) continue;
        if (!fiche && attributExclu(el)) return;

        const trad = traduire(d, brut);
        const valeur = trad ?? brut;
        if (valeur !== actuel) el.setAttribute(nom, valeur);
        if (trad != null || fiche) {
          if (!fiches) {
            fiches = {};
            attributs.current.set(el, fiches);
          }
          fiches[nom] = { brut, ecrit: valeur };
        }
        // Seuls les textes d'attente sont signalés : les `alt` et `title`
        // portent surtout des contenus saisis, qui n'ont rien à faire dans
        // la file du Super Admin.
        if (trad == null && nom === "placeholder") noterManquante(brut);
      }
    }

    // ── Titre de l'onglet ──────────────────────────────────────────────

    /** « Créer un compte | AI Darasa » : chaque partie est traduite pour elle-même. */
    function traiterTitre(d: Dictionnaire) {
      const actuel = document.title;
      // Une navigation vient de poser un nouveau titre : c'est le nouvel original.
      if (!titre.current || titre.current.ecrit !== actuel) titre.current = { brut: actuel, ecrit: actuel };
      const brut = titre.current.brut;
      const rendu =
        traduire(d, brut) ??
        brut
          .split(" | ")
          .map((partie) => traduire(d, partie) ?? partie)
          .join(" | ");
      if (rendu !== actuel) document.title = rendu;
      titre.current.ecrit = rendu;
    }

    // ── Parcours ───────────────────────────────────────────────────────

    function traiter(d: Dictionnaire, racine: Node) {
      const marcheur = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT);
      let suite: Text[] = [];
      for (let n = marcheur.nextNode() as Text | null; n; n = marcheur.nextNode() as Text | null) {
        if (suite.length) {
          // Voisins = frères que seuls des commentaires séparent (React en
          // glisse entre deux textes dans les pages rendues par le serveur).
          let avant: Node | null = n.previousSibling;
          while (avant && avant.nodeType === Node.COMMENT_NODE) avant = avant.previousSibling;
          if (avant !== suite[suite.length - 1]) {
            traiterSuite(d, suite);
            suite = [];
          }
        }
        suite.push(n);
      }
      if (suite.length) traiterSuite(d, suite);

      if (racine instanceof Element) {
        if (racine.matches(SELECTEUR_ATTRIBUTS)) traiterAttributs(d, racine);
        racine.querySelectorAll(SELECTEUR_ATTRIBUTS).forEach((el) => traiterAttributs(d, el));
      }
    }

    function restaurer() {
      const marcheur = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = marcheur.nextNode() as Text | null; n; n = marcheur.nextNode() as Text | null) {
        const brut = originaux.current.get(n);
        if (brut == null) continue;
        // Le nœud a-t-il bougé depuis notre dernière écriture ? Si oui, React
        // l'a repris : notre souvenir est périmé, on l'oublie.
        if (ecrits.current.get(n) === (n.nodeValue ?? "")) n.nodeValue = brut;
        originaux.current.delete(n);
        ecrits.current.delete(n);
      }
      document.body.querySelectorAll(SELECTEUR_ATTRIBUTS).forEach((el) => {
        const fiches = attributs.current.get(el);
        if (!fiches) return;
        for (const nom of Object.keys(fiches)) {
          if (el.getAttribute(nom) === fiches[nom].ecrit) el.setAttribute(nom, fiches[nom].brut);
        }
        attributs.current.delete(el);
      });
      if (titre.current && document.title === titre.current.ecrit) document.title = titre.current.brut;
      titre.current = null;
    }

    if (lang === "fr") {
      dico = null;
      langDuDico = null;
      restaurer();
      return;
    }

    manquantesPartagees.clear();
    // Le déjà-signalé vaut pour UNE langue.
    signalees.current = new Set();
    // Le dictionnaire aussi : celui de la langue quittée ne doit plus servir.
    dico = null;
    langDuDico = null;
    purgerAncienCache();

    function appliquerPartout() {
      if (annule || !dico) return;
      traiter(dico, document.body);
      traiterTitre(dico);
      observateur.takeRecords(); // nos propres écritures ne sont pas des nouvelles
      (window as unknown as { __i18nManquantes?: string[] }).__i18nManquantes =
        Array.from(manquantesPartagees);
      planifierSignal();
    }

    // Le traitement se fait DANS le rappel de l'observateur, donc avant que le
    // navigateur ne peigne : un écran qui arrive par navigation est traduit
    // sans avoir été vu en français. Il attendait auparavant 120 ms.
    const observateur = new MutationObserver((changements) => {
      const d = dico;
      if (!d) return;
      const racines = new Set<Node>();
      for (const c of changements) {
        if (c.type === "attributes") {
          if (c.target instanceof Element) traiterAttributs(d, c.target);
          continue;
        }
        const cible = c.type === "characterData" ? c.target.parentNode : c.target;
        if (cible && cible.isConnected) racines.add(cible);
      }
      for (const racine of Array.from(racines)) {
        // Inutile de traiter une branche dont un parent l'est déjà.
        let couverte = false;
        for (let p = racine.parentNode; p; p = p.parentNode) {
          if (racines.has(p)) {
            couverte = true;
            break;
          }
        }
        if (!couverte) traiter(d, racine);
      }
      observateur.takeRecords();
      if (racines.size) {
        (window as unknown as { __i18nManquantes?: string[] }).__i18nManquantes =
          Array.from(manquantesPartagees);
        planifierSignal();
      }
    });
    observateur.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ATTRIBUTS,
    });

    // Le titre vit dans <head>, hors du champ de l'observateur précédent.
    const veilleTitre = new MutationObserver(() => {
      if (dico) traiterTitre(dico);
    });
    veilleTitre.observe(document.head, { childList: true, subtree: true, characterData: true });

    // confirm() et alert() ne passent pas par le DOM : rien ne pouvait les
    // atteindre, et « Supprimer ce module ? » restait en français au milieu
    // d'un écran traduit. Leur message est traduit au passage, ligne par ligne.
    const fenetre = window as unknown as Record<string, (...a: unknown[]) => unknown>;
    const dOrigine = { alert: fenetre.alert, confirm: fenetre.confirm, prompt: fenetre.prompt };
    const enLangue = (message: unknown) => {
      const d = dico;
      if (!d || typeof message !== "string") return message;
      return message
        .split("\n")
        .map((ligne) => {
          const t = traduire(d, ligne);
          if (t == null) return ligne;
          const net = ligne.trim();
          const debut = ligne.indexOf(net);
          return ligne.slice(0, debut) + t + ligne.slice(debut + net.length);
        })
        .join("\n");
    };
    for (const nom of ["alert", "confirm", "prompt"] as const) {
      fenetre[nom] = (message?: unknown, ...reste: unknown[]) =>
        dOrigine[nom].call(window, enLangue(message), ...reste);
    }

    (async () => {
      let distant: Record<string, string> = {};
      try {
        const brut = localStorage.getItem(CACHE_PREFIX + lang);
        if (brut) distant = JSON.parse(brut);
      } catch {}

      // 1. Le dictionnaire intégré : tout le site, tout de suite.
      let natif: Record<string, string> = {};
      try {
        natif = (await DICTIONNAIRES[lang]?.()) ?? {};
      } catch {}
      if (annule) return;

      // La base d'abord, l'intégré ensuite : en cas de doublon, c'est le
      // texte rédigé qui l'emporte sur le texte généré.
      dico = compiler(distant, natif);
      dico.langue = lang;
      langDuDico = lang;
      // Les composants qui traduisent hors du DOM sont prévenus les premiers.
      publier();
      appliquerPartout();
      leverLeVoile();

      // 2. Le complément de la base, pour les textes saisis dans l'administration.
      try {
        const res = await fetch(`/api/public/ui-translations?lang=${lang}`, { cache: "no-store" });
        const data = await res.json();
        if (annule) return;
        const recu = (data?.dictionary ?? {}) as Record<string, string>;
        // Fusion et non remplacement : une réponse vide — base momentanément
        // injoignable — ne doit pas effacer ce que le cache savait.
        if (Object.keys(recu).length) {
          distant = { ...distant, ...recu };
          try {
            localStorage.setItem(CACHE_PREFIX + lang, JSON.stringify(distant));
          } catch {}
          dico = compiler(distant, natif);
          dico.langue = lang;
          manquantesPartagees.clear();
          publier();
          appliquerPartout();
        }
      } catch {}
    })();

    return () => {
      annule = true;
      // Le relevé en attente part avant de quitter l'écran : sans cela, une
      // page traversée en moins de trois secondes n'aurait rien livré.
      if (minuteurSignal) {
        clearTimeout(minuteurSignal);
        signaler();
      }
      observateur.disconnect();
      veilleTitre.disconnect();
      Object.assign(fenetre, dOrigine);
    };
  }, [lang]);

  return null;
}
