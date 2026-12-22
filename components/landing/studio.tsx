"use client";

import * as React from "react";
import Link from "next/link";
import { Academie } from "./academie";
import { Mic, Mail, ChevronDown, ArrowDownRight, ArrowUpRight, ArrowRight, Play, X } from "lucide-react";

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
      {atelier && <img className="studio-livre" src={chemin+".webp"} alt="" loading="lazy" />}
      <span className="studio-disque"><Play size={17} fill="currentColor" aria-hidden /></span>
      <span>{titre}<small>Voir la démonstration</small></span>
      {!atelier && <span className="studio-ondes" aria-hidden>{[7,14,24,12,28,36,19,10,24,17,10,6].map((h,i) =>
        <i key={i} style={{height:h,animationDelay: (-i*.13)+"s"}} />)}</span>}
    </button>
    <dialog ref={modal} className="studio-film" aria-label={titre}
      onClick={e => { if (e.target === modal.current) modal.current.close(); }}
      onClose={() => { if (video.current) { video.current.pause(); video.current.currentTime = 0; } }}>
      <div><button aria-label="Fermer la vidéo" onClick={() => modal.current?.close()}><X /></button>
        <video ref={video} controls playsInline preload="none" poster={chemin+".webp"} src={chemin+".mp4"} aria-label={titre}>
          <track kind="captions" srcLang="fr" label="Français" src={chemin+".vtt"} />
        </video>
        <details><summary>Lire la description de la vidéo</summary>
          <p>{atelier ? "Importez vos notes ou un PDF. Vérifiez le programme, les leçons et les exercices, puis envoyez le lien de la formation à vos apprenants."
            : "L’apprenant demande pourquoi le bleu ressort. Le formateur virtuel explique le contraste avec le fond orange. Pour poser une question à une personne, ouvrez Formateur puis Écrire à mon formateur."}</p>
        </details>
      </div>
    </dialog>
  </>;
}

export function Ouverture({ quiz = true }: { quiz?: boolean }) {
  return <>
    <section className="scene-ouverture">
      <img className="scene-photo" src="/images/premium/ecoute.webp" fetchPriority="high" alt="" />
      <div className="drs-shell scene-cadre">
        <div className="scene-texte">
          <p className="scene-legende">Plateforme de formation en ligne</p>
          <h1>Transmettez<br /><span>votre savoir.</span></h1>
          <p>Créez vos cours à partir de vos documents. Un formateur virtuel accompagne chaque apprenant à l’oral et à l’écrit. Vous restez joignable à tout moment.</p>
          <div className="studio-actions">
            <Link className="drs-btn" href="/register">Créer mon académie <ArrowUpRight size={19}/></Link>
            <Link href="/formations">Voir les formations <ArrowRight size={18}/></Link>
          </div>
        </div>
        <div className="scene-bas">
          <a className="scene-suite" href="#parcours"><ArrowDownRight size={22}/>Découvrir le parcours</a>
          <Film />
        </div>
      </div>
    </section>
    <Parcours quiz={quiz} />
  </>;
}

function Parcours({ quiz }: { quiz: boolean }) {
  const zone = React.useRef<HTMLElement>(null);
  React.useEffect(() => {
    const root = zone.current;
    if (!root) return;
    const chapters = root.querySelectorAll("article");
    let frame = 0;
    function draw() {
      frame = 0;
      if (!root) return;
      const rect = root.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > innerHeight) return;
      const start = chapters[0].getBoundingClientRect();
      const end = chapters[chapters.length-1].getBoundingClientRect();
      const middle = innerHeight * (innerWidth <= 800 ? .68 : .55);
      const p = Math.min(1,Math.max(0,(middle-start.top-start.height/2)/(end.top-start.top || 1)));
      root.style.setProperty("--avance", String(p));
      root.dataset.etape = String(Math.round(p*2));
      chapters.forEach((c,i) => c.toggleAttribute("data-actif",i===Math.round(p*2)));
    }
    function update() { if (!frame) frame = requestAnimationFrame(draw); }
    draw();
    window.addEventListener("scroll",update,{passive:true});
    window.addEventListener("resize",update);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll",update);
      window.removeEventListener("resize",update);
    };
  },[]);
  return <section ref={zone} id="parcours" className="scene-parcours">
    <div className="drs-shell scene-grille">
      <div className="scene-plateau">
        <Academie />
        <div className="scene-jauge" aria-hidden><span>01</span><i/><span>03</span></div>
      </div>
      <div className="scene-etapes">
        <article>
          <p className="scene-legende">01 / Création</p>
          <h2>De vos notes au premier cours.</h2>
          <p>Importez un PDF ou vos notes. L’IA propose un programme, des leçons et des exercices. Vous relisez et ajustez chaque détail.</p>
          {quiz && <a href="#quiz">Essayer le quiz <ArrowDownRight/></a>}
        </article>
        <article>
          <p className="scene-legende">02 / Accompagnement</p>
          <h2>Une voix pour chaque leçon.</h2>
          <p>Un passage difficile ? L’apprenant peut demander une autre explication au formateur virtuel, puis vous écrire directement.</p>
          <a href="#formateur">Le formateur virtuel <ArrowDownRight/></a>
        </article>
        <article>
          <p className="scene-legende">03 / Réussite</p>
          <h2>Jusqu’au certificat.</h2>
          <p>Suivez les progrès de vos apprenants. Une fois la formation terminée, ils retrouvent leur certificat dans leur espace personnel.</p>
          <Link href="/formations">Voir les formations <ArrowUpRight/></Link>
        </article>
      </div>
    </div>
  </section>;
}

export function Accompagnement() {
  const [direct, choisir] = React.useState(false);
  return <section id="formateur" className="campus-suivi drs-section">
    <div className="drs-shell campus-duo">
      <div className="campus-portraits">
        <img width="1536" height="1024" src="/images/premium/mentor.webp" alt="Un formateur échange avec son élève." loading="lazy" />
        <img width="1000" height="1000" src="/images/premium/casque.webp" alt="" loading="lazy" />
      </div>
      <div>
        <p className="studio-index">Côté apprenant</p>
        <h2 className="drs-h2">Une question en pleine leçon ?</h2>
        <h3><button type="button" onClick={()=>choisir(false)} aria-expanded={!direct} aria-controls="aide-ia"><Mic/>Parlez au formateur virtuel<ChevronDown/></button></h3>
        <div id="aide-ia" hidden={direct}>
          <p>Demandez à l’IA de reprendre un passage, de donner un exemple ou de vous poser une question. Vous pouvez utiliser le micro et écouter sa réponse, comme dans un échange en classe.</p>
          <Film />
        </div>
        <h3><button type="button" onClick={()=>choisir(true)} aria-expanded={direct} aria-controls="aide-direct"><Mail/>Écrivez à votre formateur<ChevronDown/></button></h3>
        <div id="aide-direct" hidden={!direct}>
          <p>Besoin d’un avis sur votre travail ? Dans la leçon, ouvrez « Formateur » puis « Écrire à mon formateur ». Votre formateur ou son équipe pourra vous répondre par e-mail.</p>
        </div>
        <Link href="/formations">Choisir une formation <ArrowRight size={17}/></Link>
      </div>
    </div>
  </section>;
}
