"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { GraduationCap, Mic, Send, Square, Volume2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { extraits, type ContactCours, type Echange } from "@/lib/formateur";
import type { Course, Lesson } from "@/lib/types";
import { langueDuCours } from "@/lib/langue-formation";
import { preparerDictee } from "@/lib/lexique-dictee";
import { creerVoixFormateur, moteurDictee, type EtatVoix, type ErreurVoix } from "@/lib/formateur-voix";

const pistes = [
  "Explique-moi cette leçon simplement.",
  "Donne-moi un exemple concret.",
  "Pose-moi une question pour vérifier ma compréhension.",
];

export function Formateur({ course, lesson, contact }: { course: Course; lesson: Lesson; contact?: boolean }) {
  const [humain, setHumain] = useState(false);
  const langue = langueDuCours(course);
  const courseId = course.id;
  const corriger = useRef((texte: string) => texte);
  const dialogue = useRef<HTMLDialogElement>(null);
  const derniereReponse = useRef<HTMLParagraphElement>(null);
  const requete = useRef<AbortController | null>(null);
  const [historique, setHistorique] = useState<(Echange & { contact?: ContactCours })[]>([]);
  const [texte, setTexte] = useState("");
  const [attente, setAttente] = useState("");
  const [erreur, setErreur] = useState("");
  const [passages, setPassages] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [microDisponible, setMicroDisponible] = useState(false);
  const [etat, setEtat] = useState<EtatVoix>("repos");
  const [incident, setIncident] = useState<ErreurVoix | null>(null);
  const [oral, setOral] = useState(false);
  const [transcription, setTranscription] = useState("");
  const voix = useMemo(() => creerVoixFormateur(langue, setEtat, setIncident), [langue]);
  const peutEcrire = contact || historique.some(t => t.contact?.ecrire);
  const ecoute = etat === "micro";
  const lecture = etat === "lecture" || etat === "chargement";

  useEffect(() => {
    setMicroDisponible(!!moteurDictee());
    const masquer = () => { if (document.hidden) voix.stop(); };
    document.addEventListener("visibilitychange", masquer);
    return () => {
      document.removeEventListener("visibilitychange", masquer);
      voix.stop();
    };
  }, [voix]);

  useEffect(() => () => requete.current?.abort(), []);
  useEffect(() => {
    if (!dialogue.current?.open) return;
    derniereReponse.current?.scrollIntoView({ block: "start" });
  }, [attente, historique, erreur]);

  async function demander(message: string, parler = oral) {
    const question = message.trim();
    if (!question || requete.current) return;
    if (question.length > 800) { setIncident("longueur"); return; }
    voix.stop();
    setIncident(null);
    const controller = new AbortController();
    requete.current = controller;
    setAttente(question);
    setErreur("");
    setTexte("");
    try {
      const res = await fetch("/api/ai/formateur", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId, lessonId: lesson.id, question, oral: parler, historique: historique.filter(t => !t.contact).slice(-4) }),
        signal: controller.signal,
      });
      if (!res.ok) {
        setErreur(res.status === 401 || res.status === 404
          ? "Pour discuter avec le formateur, connectez-vous avec un compte ayant accès à cette formation."
          : res.status === 429
            ? "Limite de questions atteinte. Réessayez plus tard."
            : "Le formateur est indisponible. Réessayez dans un instant.");
        setTexte(question);
        return;
      }
      const { reponse, contact: fiche } = await res.json();
      if (!reponse) throw new Error();
      setHistorique(avant => [...avant, { question, reponse, contact: fiche }]);
      if (parler && dialogue.current?.open && !document.hidden && !controller.signal.aborted) {
        void voix.lire(reponse);
      }
    } catch {
      if (!controller.signal.aborted) {
        setErreur("La connexion a été interrompue. Vous pouvez renvoyer votre question.");
        setTexte(question);
      }
    } finally {
      requete.current = null;
      setAttente("");
    }
  }

  return <>
    <Button size="sm" aria-haspopup="dialog" aria-label="Formateur virtuel"
      onClick={() => {
        const contenu = extraits(lesson);
        setPassages(contenu);
        corriger.current = preparerDictee(course, contenu);
        dialogue.current?.showModal();
      }}>
      <GraduationCap /> Formateur
    </Button>
    <dialog ref={dialogue} aria-labelledby="titre-formateur" onClose={() => {
      voix.stop();
      setIncident(null);
      requete.current?.abort();
      if (attente) setTexte(attente);
    }}
      className="fixed inset-0 m-auto max-h-[96dvh] overscroll-contain h-[min(42rem,96dvh)] w-[min(27rem,96vw)] max-w-none rounded-2xl border bg-background p-0 text-foreground shadow-2xl backdrop:bg-black/40 sm:mr-5">
      <div className="flex h-full flex-col text-sm">
        <div className="campus-conseil flex items-center gap-3 border-b p-4">
          <img alt="" className="size-12 shrink-0" src={humain ? "/images/premium/toque.webp" : "/images/premium/casque.webp"} />
          <div className="min-w-0 flex-1">
            <h2 id="titre-formateur" className="font-semibold">{humain ? "Votre formateur" : "Formateur virtuel · IA"}</h2>
            <p className="truncate text-xs text-muted-foreground">{lesson.title}</p>
          </div>
          <Button variant="ghost" size="icon" aria-label="Fermer" onClick={() => dialogue.current?.close()}><X /></Button>
        </div>
        {peutEcrire && <button type="button" className="border-b bg-muted px-4 py-3 text-left font-semibold text-primary hover:underline disabled:opacity-50"
          disabled={!!attente || ecoute} onClick={() => { voix.stop(); setHumain(!humain); }}>
          {humain ? "← Revenir au formateur virtuel" : "Écrire à mon formateur →"}
        </button>}
        {peutEcrire && <MessageFormateur visible={humain} courseId={courseId} lessonId={lesson.id} />}
        <div hidden={humain} className="flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 [@media(max-height:480px)]:flex-none [@media(max-height:480px)]:overflow-visible [overflow-wrap:anywhere]">
          <p>Bonjour ! Travaillons ensemble sur « {lesson.title} ». Quelle partie souhaitez-vous approfondir ?</p>
          <div className="flex flex-col items-start gap-2">
            {pistes.map(p => <Button key={p} variant="outline" disabled={ecoute || !!attente || !!texte.trim()}
              className="h-auto max-w-full whitespace-normal rounded-xl py-2 text-left text-primary"
              onClick={() => demander(p)}>{p}</Button>)}
          </div>
          <div role="log" aria-label="Conversation" className="space-y-4 whitespace-pre-wrap">
            {historique.map((tour, i) => <div key={i} className="space-y-3">
              <p className="ml-auto w-fit max-w-[90%] rounded-2xl rounded-br-sm bg-primary px-4 py-3 text-primary-foreground">{tour.question}</p>
              <p ref={!attente && !erreur && i === historique.length - 1 ? derniereReponse : undefined} className="scroll-mt-2 rounded-2xl rounded-bl-sm bg-muted px-4 py-3 leading-relaxed">{tour.reponse}</p>
              {tour.contact && <div className="grid gap-2 rounded-xl border p-3">
                <strong>{tour.contact.nom}</strong>
                {tour.contact.email && <a className="py-1 underline" href={"mailto:" + tour.contact.email}>{tour.contact.email}</a>}
                {tour.contact.telephone && <a className="py-1 underline" href={"tel:" + tour.contact.telephone.replace(/[^+\d]/g, "")}>{tour.contact.telephone}</a>}
                {tour.contact.ecrire && <Button disabled={ecoute || !!attente} className="h-auto whitespace-normal"
                  onClick={() => { voix.stop(); setHumain(true); }}>Écrire à mon formateur →</Button>}
              </div>}
              <Button size="sm" variant="ghost" disabled={ecoute || !!attente}
                onClick={() => voix.lire(tour.reponse)}><Volume2 /> Écouter la réponse</Button>
            </div>)}
            {attente && <div><p className="text-right">{attente}</p><p ref={derniereReponse} className="mt-3 text-muted-foreground">Je prépare ma réponse…</p></div>}
          </div>
          {erreur && <p ref={derniereReponse} role="alert" className="text-destructive">{erreur}</p>}
          {passages.length > 0 && <details key={erreur} open={!!erreur} className="rounded-xl border p-3">
            <summary className="cursor-pointer font-medium">Réviser sans IA</summary>
            <p className="my-3 text-muted-foreground">Lisez cet extrait, puis reformulez-le de mémoire et trouvez un exemple.</p>
            <blockquote className="border-l-2 border-primary pl-3">{passages[index]}</blockquote>
            {passages.length > 1 && <Button className="mt-2" size="sm" variant="secondary"
              onClick={() => setIndex((index + 1) % passages.length)}><span>Extrait suivant</span> · {index + 1}/{passages.length}</Button>}
          </details>}
        </div>
        <form hidden={humain} className="space-y-2 border-t p-3" onSubmit={e => { e.preventDefault(); if (!ecoute) demander(texte); }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs font-medium">
              <input type="checkbox" checked={oral} disabled={ecoute || !!attente}
                onChange={e => { setOral(e.target.checked); if (!e.target.checked) voix.stop(); }} />
              Réponses vocales
            </label>
            {(ecoute || lecture) && <Button type="button" size="sm" variant="secondary" onClick={voix.stop}>
              <Square /> {ecoute ? "Annuler" : "Arrêter"}
            </Button>}
          </div>
          <div role="status" className={incident ? "text-sm font-semibold text-destructive" : "text-xs text-muted-foreground"}>
            {incident === "permission" ? "Micro bloqué. Autorisez le micro dans les réglages de ce site, puis réessayez."
              : incident === "reseau" ? "Dictée hors ligne. Vérifiez votre connexion ou utilisez le micro du clavier."
              : incident === "silence" ? "Aucune voix détectée. Appuyez sur le micro et parlez."
              : incident === "appareil" ? "Micro indisponible. Fermez les autres applications qui utilisent le micro."
              : incident === "micro" ? "Je n’ai pas pu vous entendre. Réessayez ou écrivez votre question."
              : incident === "longueur" ? "Question trop longue. Reformulez en moins de 800 caractères."
              : incident === "lecture" ? "Lecture impossible. Utilisez le bouton Écouter la réponse."
              : ecoute ? "Je vous écoute… Envoi automatique à la fin de votre phrase."
              : etat === "chargement" ? "Préparation de la voix…"
              : etat === "lecture" ? "Le formateur parle…"
              : microDisponible ? "Le micro envoie votre question après une pause et active la voix."
              : "Pour dicter, touchez la zone de texte puis le micro de votre clavier."}
          </div>
          <div className="flex items-center gap-2">
            {microDisponible && <Button type="button" size="icon" className="h-11 w-11 shrink-0" variant={ecoute ? "destructive" : "default"}
              aria-label={ecoute ? "Annuler la dictée" : "Parler au formateur"} aria-pressed={ecoute}
              disabled={!!attente} onClick={() => {
                if (ecoute) return voix.stop();
                setTranscription("");
                voix.dicter(setTranscription, question => {
                  setOral(true);
                  void demander([texte.trim(), question].filter(Boolean).join(" "), true);
                }, corriger.current);
              }}><Mic /></Button>}
            <input className="h-11 min-w-0 flex-1 rounded-lg border bg-background px-3 text-base"
              aria-label="Votre question ou réponse" placeholder="Votre question ou réponse…"
              maxLength={800} value={ecoute ? [texte.trim(), transcription].filter(Boolean).join(" ") : texte} readOnly={ecoute || !!attente} onChange={e => setTexte(e.target.value)} />
            <Button size="icon" aria-label="Envoyer" disabled={ecoute || !!attente || !texte.trim()}><Send /></Button>
          </div>
          <p className="text-xs text-muted-foreground">L’IA peut se tromper. Évitez les données personnelles. La discussion s’efface au changement de leçon.</p>
        </form>
      </div>
    </dialog>
  </>;
}

function MessageFormateur({ visible, courseId, lessonId }: { visible: boolean; courseId: string; lessonId: string }) {
  const [message, modifier] = useState("");
  const [etat, changer] = useState<"repos" | "envoi" | "envoye" | "limite" | "erreur">("repos");
  if (!visible) return null;
  return <form className="space-y-4 overflow-y-auto p-5 leading-relaxed" onSubmit={async e => {
    e.preventDefault();
    if (!message.trim() || etat === "envoi") return;
    changer("envoi");
    try {
      const res = await fetch("/api/enrollments/formateur", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId, lessonId, message }),
      });
      if (res.status === 204) { modifier(""); changer("envoye"); }
      else changer(res.status === 429 ? "limite" : "erreur");
    } catch { changer("erreur"); }
  }}>
    <a className="block rounded-xl bg-primary px-4 py-3 text-center font-semibold text-primary-foreground"
      href={`/student/messages?${new URLSearchParams({ courseId, lessonId })}`}>Ouvrir la messagerie du cours →</a>
    <p>Échangez ici avec l’équipe pédagogique sans e-mail. Vos échanges avec l’IA restent privés.</p>
    <p className="border-t pt-4">Vous préférez un e-mail ? Le formulaire ci-dessous transmet votre adresse, votre message et les titres du cours et de la leçon.</p>
    <label className="block font-semibold">Votre message
      <textarea required maxLength={2000} rows={6} className="mt-2 block w-full rounded-lg border bg-background p-3 text-base font-normal"
        disabled={etat === "envoi"} value={message} onChange={e => { modifier(e.target.value); changer("repos"); }} />
    </label>
    <Button disabled={!message.trim() || etat === "envoi"}><Send />{etat === "envoi" ? "Envoi…" : "Envoyer par e-mail"}</Button>
    <p role="status">
      {etat === "envoye" && "Message envoyé. Vous recevrez la réponse par e-mail."}
      {etat === "limite" && "Limite de messages atteinte. Réessayez dans une heure."}
      {etat === "erreur" && "Envoi impossible. Réessayez plus tard ou contactez votre organisme."}
    </p>
  </form>;
}
