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

const CACHE_PREFIX = "ai-darasa-i18n-";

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

/** Textes visibles de la page, dédoublonnés. */
function collecter(racine: Node): { noeud: Text; texte: string }[] {
  const sortie: { noeud: Text; texte: string }[] = [];
  const marcheur = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT);
  let n = marcheur.nextNode();
  while (n) {
    const texte = n.nodeValue ?? "";
    if (traduisible(texte) && !estExclu(n)) {
      sortie.push({ noeud: n as Text, texte: texte.trim() });
    }
    n = marcheur.nextNode();
  }
  return sortie;
}

export function AutoTranslate() {
  const { lang } = useLang();
  const dico = React.useRef<Record<string, string>>({});
  // Les originaux, pour pouvoir revenir au français sans recharger la page
  const originaux = React.useRef(new WeakMap<Text, string>());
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
      const aEnvoyer = Array.from(manquantes.current).filter(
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
      for (const { noeud } of collecter(document.body)) {
        // La clé est TOUJOURS le texte français d'origine. Relire le nœud
        // après traduction donnerait la traduction elle-même comme clé :
        // elle ne serait jamais trouvée, et viendrait grossir la liste des
        // phrases manquantes à chaque passage.
        if (!originaux.current.has(noeud)) originaux.current.set(noeud, noeud.nodeValue ?? "");
        const brut = originaux.current.get(noeud)!;
        const cle = brut.trim();
        const trad = dico.current[cle];
        if (!trad) {
          manquantes.current.add(cle);
          continue;
        }
        // L'espacement d'origine est conservé : le retirer collerait les
        // mots à la ponctuation voisine.
        const attendu = brut.replace(cle, trad);
        if (noeud.nodeValue !== attendu) noeud.nodeValue = attendu;
      }
      // Les phrases inconnues sont mises à disposition du panneau
      // d'administration, qui les fera traduire en une fois.
      (window as unknown as { __i18nManquantes?: string[] }).__i18nManquantes =
        Array.from(manquantes.current);
      planifierSignal();
    }

    function restaurer() {
      for (const { noeud } of collecter(document.body)) {
        const brut = originaux.current.get(noeud);
        if (brut != null) noeud.nodeValue = brut;
      }
    }

    if (lang === "fr") {
      restaurer();
      return;
    }

    manquantes.current = new Set();
    // Le déjà-signalé vaut pour UNE langue : le conserver en changeant de
    // langue ferait taire des phrases jamais déposées pour la nouvelle.
    signalees.current = new Set();

    (async () => {
      // Cache local d'abord : la traduction doit être instantanée à la
      // deuxième visite, sans attendre le réseau.
      try {
        const brut = localStorage.getItem(CACHE_PREFIX + lang);
        if (brut) dico.current = JSON.parse(brut);
      } catch {}
      if (Object.keys(dico.current).length) appliquer();

      try {
        const res = await fetch(`/api/public/ui-translations?lang=${lang}`, { cache: "no-store" });
        const data = await res.json();
        if (annule) return;
        // Fusion et non remplacement : une réponse vide — dictionnaire pas
        // encore constitué, base momentanément injoignable — effacerait
        // sinon le cache et remettrait toute la page en français.
        const distant = (data?.dictionary ?? {}) as Record<string, string>;
        if (Object.keys(distant).length) {
          dico.current = { ...dico.current, ...distant };
          try {
            localStorage.setItem(CACHE_PREFIX + lang, JSON.stringify(dico.current));
          } catch {}
        }
      } catch {}

      if (annule) return;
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
