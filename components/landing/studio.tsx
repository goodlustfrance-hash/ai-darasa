"use client";

import * as React from "react";
import Link from "next/link";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { ArrowUpRight, ArrowRight, Play, X } from "lucide-react";

// La caméra avance avec la lecture des chapitres. Les commandes du film
// complet restent indépendantes du défilement et accessibles au clavier.
export function LivreAnime() {
  const ref = React.useRef<HTMLVideoElement>(null);
  React.useEffect(() => {
    const film = ref.current;
    const cadre = film?.closest(".studio-atelier");
    if (!film || !cadre) return;
    const mouvement = window.matchMedia("(prefers-reduced-motion: reduce)");
    const connexion = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (connexion?.saveData || !window.IntersectionObserver) return;
    let frame = 0;
    const placer = () => {
      frame = 0;
      if (!film.duration || film.seeking || mouvement.matches) return;
      const rect = cadre.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, (innerHeight * .8 - rect.top) / Math.max(1, rect.height + innerHeight * .25)));
      const temps = .5 + (film.duration - 1) * p;
      if (Math.abs(film.currentTime - temps) > .05) film.currentTime = temps;
    };
    const actualiser = () => { if (!frame) frame = requestAnimationFrame(placer); };
    const observer = new IntersectionObserver(([entree]) => {
      if (entree.isIntersecting && !mouvement.matches) {
        if (!film.src) film.src = "/images/premium/atelier.mp4";
        window.addEventListener("scroll", actualiser, { passive:true });
        actualiser();
      } else window.removeEventListener("scroll", actualiser);
    }, { rootMargin: "150px" });
    const suivre = () => { observer.disconnect(); observer.observe(cadre); };
    suivre();
    mouvement.addEventListener("change", suivre);
    film.addEventListener("loadedmetadata", actualiser);
    film.addEventListener("seeked", actualiser);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      mouvement.removeEventListener("change", suivre);
      window.removeEventListener("scroll", actualiser);
      film.removeEventListener("loadedmetadata", actualiser);
      film.removeEventListener("seeked", actualiser);
    };
  }, []);
  return <video className="studio-livre" ref={ref} muted playsInline aria-hidden="true" poster="/images/premium/atelier.webp" />;
}

export function Film({ atelier = false }: { atelier?: boolean }) {
  const modal = React.useRef<HTMLDialogElement>(null);
  const video = React.useRef<HTMLVideoElement>(null);
  const chemin = "/images/premium/" + (atelier ? "atelier" : "conversation");
  const titre = atelier ? "Créer une formation" : "Le formateur virtuel";
  return <>
    <button type="button" aria-haspopup="dialog" className="studio-play" onClick={() => {
      modal.current?.showModal();
      video.current?.play().catch(() => {});
    }}>
      <span className="studio-disque"><Play size={17} fill="currentColor" aria-hidden /></span>
      <span>{titre}<small>Voir la vidéo · 12 s</small></span>
      {!atelier && <span className="studio-ondes" aria-hidden>{[7,14,24,12,28,36,19,10,24,17,10,6].map((h,i) =>
        <i key={i} style={{height:h,animationDelay: (-i*.13)+"s"}} />)}</span>}
    </button>
    <dialog ref={modal} className="studio-film" aria-label={titre}
      onClick={e => { if (e.target === modal.current) modal.current.close(); }}
      onClose={() => { if (video.current) { video.current.pause(); video.current.currentTime = 0; } }}>
      <div><button aria-label="Fermer la vidéo" onClick={() => modal.current?.close()}><X /></button>
        <video ref={video} controls playsInline preload="none" poster={chemin+".webp"} src={chemin+".mp4"} aria-label={titre} />
        <details><summary>Lire la description de la vidéo</summary>
          <p>{atelier ? "Importez vos notes ou un PDF. Vérifiez le programme, les leçons et les exercices, puis envoyez le lien de la formation à vos apprenants."
            : "L’apprenant demande pourquoi le bleu ressort. Le formateur virtuel explique le contraste avec le fond orange. Pour poser une question à une personne, ouvrez Formateur puis Écrire à mon formateur."}</p>
        </details>
      </div>
    </dialog>
  </>;
}

export function Ouverture() {
  const ref = React.useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start","end start"] });
  const y = useTransform(scrollYProgress,[0,1],["0%","9%"]);
  const reduit = useReducedMotion();
  return <section ref={ref} className="studio-ouverture drs-shell">
    <div className="studio-intro">
      <p className="studio-index">Plateforme de formation en ligne</p>
      <h1>Vos formations<br /> prennent <br /><em>la parole.</em></h1>
      <p className="studio-texte">Créez vos cours à partir de vos documents. Dans chaque leçon, un formateur virtuel répond à vos apprenants à l’oral ou par écrit. Ils peuvent aussi vous écrire directement.</p>
      <div className="studio-actions">
        <Link className="drs-btn" href="/register">Créer mon académie <ArrowUpRight size={18}/></Link>
        <Link href="/formations">Voir les formations <ArrowRight size={16}/></Link>
      </div>
    </div>
    <div className="studio-photo">
      <div className="studio-cadre">
        <motion.img src="/images/premium/formateur-editorial.webp" alt="Une formatrice prépare son cours sur son ordinateur, son casque à portée de main."
          width={1536} height={1024} fetchPriority="high" style={reduit ? {} : { y }} />
      </div>
      <Film />
    </div>
  </section>;
}

export function Accompagnement() {
  const ref = React.useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end","end start"] });
  const angle = useTransform(scrollYProgress,[0,.45,1],[16,0,-10]);
  const elevation = useTransform(scrollYProgress,[0,.45,1],[68,0,-44]);
  const reduit = useReducedMotion();
  return <section id="formateur" ref={ref} className="studio-suivi">
    <div className="drs-shell studio-duo">
      <div className="studio-volume">
        <motion.div className="studio-pages" style={reduit ? {} : {rotateY:angle,y:elevation}}>
          <span aria-hidden/><span aria-hidden/>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img loading="lazy" width={1800} height={1201} src="/vitrine/voix.jpg" alt="Un apprenant travaille sur une leçon dans un atelier." />
        </motion.div>
      </div>
      <div>
        <p className="studio-index">Côté apprenant</p>
        <h2 className="drs-h2">Une question en pleine leçon ?</h2>
        <h3>Parlez au formateur virtuel</h3>
        <p>Demandez à l’IA de reprendre un passage, de donner un exemple ou de vous poser une question. Vous pouvez utiliser le micro et écouter sa réponse, comme dans un échange en classe.</p>
        <h3>Écrivez à votre formateur</h3>
        <p>Besoin d’un avis sur votre travail ? Dans la leçon, ouvrez « Formateur » puis « Écrire à mon formateur ». Votre formateur ou son équipe pourra vous répondre par e-mail.</p>
        <Link href="/formations">Choisir une formation <ArrowRight size={17}/></Link>
      </div>
    </div>
  </section>;
}
