"use client";

import { DEFAULT_VOICE_SETTINGS } from "./speech";
import { cleAudio, texteVoix } from "./export-voix";
import type { Course } from "./types";

// ============================================================
// Pré-génération de la voix off pour les exports.
//
// POURQUOI. Le lecteur exporté appelait l'API de synthèse AU MOMENT DE LA
// LECTURE. Cela marche tant que le fichier est ouvert depuis le site
// lui-même ; cela échoue dès qu'on le télécharge — ouvert depuis le disque,
// posé dans un LMS coupé d'Internet, ou simplement consulté hors ligne.
// L'appel échouait alors en silence et le lecteur retombait sur la voix
// générique du navigateur : ni la voix choisie, ni le bon accent.
//
// La seule façon d'être certain d'entendre la voix configurée est de
// l'EMBARQUER. L'audio est donc fabriqué ici, une fois, pendant que
// l'utilisateur est encore sur le site et authentifié, puis glissé dans le
// fichier exporté. Le résultat ne dépend plus d'aucun réseau.
// ============================================================

export interface PisteAudio {
  cle: string;
  texte: string;
  /** Audio MP3 encodé en base64, sans le préfixe `data:`. */
  base64: string;
}

export interface AvancementAudio {
  faites: number;
  total: number;
  /** Renseigné dès qu'au moins une piste a échoué. */
  echecs: number;
  /**
   * Poids cumulé de l'audio, en octets.
   *
   * Affiché pendant la fabrication : une minute de parole pèse environ
   * 350 ko, et un cours dense produit vite un fichier de plusieurs dizaines
   * de mégaoctets. Mieux vaut le voir monter que le découvrir au moment de
   * l'envoyer par email.
   */
  octets: number;
}

/** Blocs qui parlent, dans l'ordre exact où le lecteur les enchaîne. */
export function blocsParlants(course: Course): { cle: string; texte: string }[] {
  const sortie: { cle: string; texte: string }[] = [];
  course.modules.forEach((mod, mi) => {
    mod.lessons.forEach((les, li) => {
      les.blocks.forEach((bloc, bi) => {
        // Un diaporama parle toujours : son commentaire est sa raison
        // d'être, il n'attend pas qu'on coche la voix sur le bloc.
        if (!bloc.voice && bloc.type !== "diaporama") return;
        const texte = texteVoix(bloc).trim();
        if (!texte) return;
        sortie.push({ cle: cleAudio(mi, li, bi), texte });
      });
    });
  });
  return sortie;
}

function versBase64(buffer: ArrayBuffer): string {
  const octets = new Uint8Array(buffer);
  let binaire = "";
  // Par tranches : `String.fromCharCode(...tableau)` sur plusieurs centaines
  // de milliers d'octets dépasse la taille maximale de la pile d'appels et
  // fait échouer l'export entier sur les cours un peu longs.
  const TRANCHE = 8192;
  for (let i = 0; i < octets.length; i += TRANCHE) {
    const tranche = octets.subarray(i, i + TRANCHE);
    // `Array.from` plutôt que l'opérateur de décomposition : ce dernier
    // exige un niveau de compilation que le projet ne cible pas.
    binaire += String.fromCharCode.apply(null, Array.from(tranche));
  }
  return btoa(binaire);
}

/**
 * Fabrique une piste audio par bloc parlant.
 *
 * Les requêtes sont envoyées une par une, volontairement : la synthèse est
 * coûteuse côté serveur, et lancer trente appels de front sur un cours dense
 * revient à s'infliger soi-même une saturation.
 *
 * Un échec sur une piste n'interrompt rien : le bloc concerné retombera sur
 * le comportement d'avant — appel au serveur, puis voix du navigateur. Mieux
 * vaut un export dont une phrase sur vingt est lue par une autre voix qu'un
 * export qui ne se télécharge pas.
 */
export async function genererAudioExport(
  course: Course,
  onAvancement?: (a: AvancementAudio) => void
): Promise<Record<string, string>> {
  const voix = course.voice ?? DEFAULT_VOICE_SETTINGS;

  // La seule question est : y a-t-il des blocs qui parlent ?
  //
  // On regardait aussi l'interrupteur « Proposer la voix off » du cours, et
  // l'export sortait muet dès qu'il était éteint — alors que le lecteur du
  // site, lui, lit tout bloc dont la voix est activée sans consulter cet
  // interrupteur. Le formateur entendait sa formation en ligne, la
  // téléchargeait, et recevait un fichier sans bouton son ni audio. Ce que
  // l'on entend en ligne doit s'entendre dans le fichier.
  const blocs = blocsParlants(course);
  const total = blocs.length;
  if (total === 0) return {};

  const pistes: Record<string, string> = {};
  let faites = 0;
  let echecs = 0;
  let octets = 0;
  onAvancement?.({ faites, total, echecs, octets });

  for (const { cle, texte } of blocs) {
    try {
      const res = await fetch("/api/ai/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: texte,
          lang: voix.lang,
          voice_id: voix.voice_id,
          rate: voix.rate,
          pitch: voix.pitch,
        }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const buffer = await res.arrayBuffer();
      if (buffer.byteLength > 0) {
        pistes[cle] = versBase64(buffer);
        octets += buffer.byteLength;
      } else echecs++;
    } catch {
      echecs++;
    }
    faites++;
    onAvancement?.({ faites, total, echecs, octets });
  }

  return pistes;
}
