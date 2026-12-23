import { prendreLaParole, rendreLaParole, speechSupported } from "./speech";
import { LOCALE_PAR_LANGUE, type VoiceLang } from "./voices";

// La dictée n'est pas exposée dans les types DOM de tous les navigateurs.
interface Dictee {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: (e: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void;
  onerror: (e: { error: string }) => void;
  onend: () => void;
  start(): void;
  abort(): void;
}

type Moteur = new () => Dictee;
export function moteurDictee() {
  const navigateur = window as Window & { SpeechRecognition?: Moteur; webkitSpeechRecognition?: Moteur };
  return navigateur.SpeechRecognition ?? navigateur.webkitSpeechRecognition;
}

export type EtatVoix = "repos" | "micro" | "chargement" | "lecture";
export type ErreurVoix = "permission" | "reseau" | "silence" | "appareil" | "micro" | "lecture" | "longueur";

export function creerVoixFormateur(
  langue: VoiceLang,
  etat: (e: EtatVoix) => void,
  erreur: (e: ErreurVoix | null) => void
) {
  let actif: AbortController | null = null;
  const locale = LOCALE_PAR_LANGUE[langue];
  const orateur = { stop };

  function stop() {
    const ancien = actif;
    actif = null;
    ancien?.abort();
    rendreLaParole(orateur);
    etat("repos");
  }

  function commencer(mode: EtatVoix) {
    stop();
    erreur(null);
    prendreLaParole(orateur);
    actif = new AbortController();
    etat(mode);
    return actif.signal;
  }

  function dicter(
    apercu: (t: string) => void,
    envoyer: (t: string) => void,
    corriger: (t: string) => string = t => t
  ) {
    const Moteur = moteurDictee();
    if (!Moteur) return erreur("micro");
    const signal = commencer("micro");
    const echec = (raison: ErreurVoix) => {
      if (signal.aborted) return;
      stop();
      erreur(raison);
    };
    try {
      const micro = new Moteur();
      micro.lang = locale;
      micro.continuous = false;
      micro.interimResults = true;
      const limite = setTimeout(() => echec("micro"), 60000);
      signal.addEventListener("abort", () => {
        clearTimeout(limite);
        micro.abort();
      });
      micro.onerror = ({ error }) => {
        switch (error) {
          case "not-allowed": case "service-not-allowed": return echec("permission");
          case "network": return echec("reseau");
          case "no-speech": return echec("silence");
          case "audio-capture": return echec("appareil");
          default: return echec("micro");
        }
      };
      micro.onend = () => echec("micro");
      micro.onresult = e => {
        if (signal.aborted) return;
        const resultats = Array.from(e.results);
        const brut = resultats.map(r => r[0].transcript).join(" ").trim();
        const texte = brut.length <= 800 ? corriger(brut) : brut;
        apercu(texte.slice(0, 800));
        if (!resultats.length || !resultats.every(r => r.isFinal)) return;
        if (!texte || texte.length > 800) return echec(texte ? "longueur" : "micro");
        stop();
        envoyer(texte);
      };
      micro.start();
    } catch (cause) {
      echec(cause instanceof DOMException && ["NotAllowedError", "SecurityError"].includes(cause.name) ? "permission" : "micro");
    }
  }

  async function lire(text: string) {
    const signal = commencer("chargement");
    const fin = () => { if (!signal.aborted) stop(); };
    const echec = () => {
      if (signal.aborted) return;
      stop();
      erreur("lecture");
    };
    // Les réponses privées ne sont pas placées dans le cache audio des leçons.
    const demande = new AbortController();
    signal.addEventListener("abort", () => demande.abort());
    const delai = setTimeout(() => demande.abort(), 15000);
    try {
      const res = await fetch("/api/ai/tts", {
        method: "POST", signal: demande.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, lang: langue }),
      });
      if (!res.ok) throw new Error();
      const mp3 = await res.blob();
      if (signal.aborted) return;
      if (!mp3.size) throw new Error();
      const url = URL.createObjectURL(mp3);
      const audio = new Audio(url);
      signal.addEventListener("abort", () => {
        audio.pause();
        URL.revokeObjectURL(url);
      });
      audio.onended = fin;
      await audio.play();
      if (!signal.aborted) {
        audio.onerror = echec;
        etat("lecture");
      }
    } catch {
      if (signal.aborted) return;
      if (!speechSupported()) return echec();
      const phrase = new SpeechSynthesisUtterance(text);
      phrase.lang = locale;
      phrase.onend = fin;
      phrase.onerror = echec;
      signal.addEventListener("abort", () => window.speechSynthesis.cancel());
      etat("lecture");
      window.speechSynthesis.speak(phrase);
    } finally {
      clearTimeout(delai);
    }
  }
  return { stop, dicter, lire };
}
