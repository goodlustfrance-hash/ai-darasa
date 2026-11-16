"use client";

import * as React from "react";
import { LogoEnOrbite } from "@/components/landing/logo-anime";
import Link from "next/link";
import { motion, useReducedMotion, useScroll, useSpring } from "framer-motion";
import { ArrowDown, ArrowRight, ArrowUpRight, AudioLines, Award, BookOpen, Check, CheckCheck, FileText, Globe2, GraduationCap, Layers3, LayoutDashboard, Palette, Play, Plus, ShieldCheck, Sparkles, Users } from "lucide-react";
import { CATALOGUE_DEFAUT, DEVISES, fetchCatalogue, type Catalogue, type Devise } from "@/lib/plans";
import type { HomepageSettings } from "@/lib/homepage-settings";

export const PREMIUM_ACCENT = "#d5ee8d";

/** Content remains visible before hydration and when JavaScript is unavailable. */
function Reveal({ children, className = "", delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!ref.current || !('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) { ref.current?.classList.add('is-visible'); observer.disconnect(); }
    }, { threshold: 0.08 });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return <div ref={ref} className={`pd-reveal ${className}`} style={{ '--pd-delay': `${delay}s` } as React.CSSProperties}>{children}</div>;
}

function Action({ children, href = "/register", secondary = false }: { children: React.ReactNode; href?: string; secondary?: boolean }) {
  return <Link href={href} className={`pd-button ${secondary ? "pd-button-secondary" : "pd-button-primary"}`}>{children}<ArrowUpRight size={17} aria-hidden /></Link>;
}

export function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const smooth = useSpring(scrollYProgress, { stiffness: 130, damping: 30 });
  const reduced = useReducedMotion();
  return <motion.div aria-hidden className="pd-scroll-progress" style={{ scaleX: reduced ? scrollYProgress : smooth }} />;
}

export function PremiumHero() {
  return <section className="pd-hero pd-shell" aria-labelledby="pd-hero-title">
    <div className="pd-hero-copy">
      <Reveal><p className="pd-eyebrow"><span className="pd-live-dot" /> LA PLATEFORME DES FORMATEURS AMBITIEUX</p>
        <h1 id="pd-hero-title">Votre expertise.<br />Votre académie.<br /><em>Une autre dimension.</em></h1>
        <p className="pd-hero-description">Transformez votre savoir en formations que l’on a envie de suivre. L’IA vous aide à créer. Votre marque porte l’expérience. Vous gardez la main.</p>
        <div className="pd-actions"><Action>Créer mon académie</Action><Action secondary href="#experience">Explorer la plateforme</Action></div>
        <div className="pd-hero-assurances"><span><Check size={14} /> À votre marque</span><span><Check size={14} /> Sans commission AI Darasa</span></div>
      </Reveal>
    </div>
    <Reveal className="pd-hero-product" delay={0.15}><ProductPreview /></Reveal>
    <div className="pd-hero-bottom"><span>DE L’EXPERTISE À L’EXPÉRIENCE.</span><a href="#fonctions">DÉCOUVRIR <ArrowDown size={14} /></a><span>CONÇU POUR TRANSMETTRE.</span></div>
  </section>;
}

function ProductPreview() {
  const [tab, setTab] = React.useState<"courses" | "students" | "brand">("courses");
  const tabs = [{ id: "courses" as const, label: "Formations", icon: BookOpen }, { id: "students" as const, label: "Apprenants", icon: Users }, { id: "brand" as const, label: "Ma marque", icon: Palette }];
  return <div className="pd-preview-scene">
    <div className="pd-preview-orbit" aria-hidden />
    <div className="pd-product-window">
      <div className="pd-window-bar"><span className="pd-window-dots" aria-hidden><i /><i /><i /></span><span><ShieldCheck size={11} /> votre-académie · AI Darasa</span><span className="pd-window-initial">AD</span></div>
      <div className="pd-product-layout">
        <aside className="pd-product-sidebar"><div className="pd-academy-symbol"><GraduationCap size={22} /></div><strong>Studio<br />Académie</strong><span className="pd-sidebar-caption">ESPACE FORMATEUR</span><div role="tablist" aria-label="Aperçu de la plateforme" className="pd-preview-tabs">{tabs.map((t,index)=><button id={`pd-tab-${t.id}`} key={t.id} type="button" role="tab" tabIndex={tab===t.id?0:-1} onKeyDown={e=>{let next=index;if(e.key==='ArrowRight')next=(index+1)%tabs.length;else if(e.key==='ArrowLeft')next=(index-1+tabs.length)%tabs.length;else if(e.key==='Home')next=0;else if(e.key==='End')next=tabs.length-1;else return;e.preventDefault();setTab(tabs[next].id);document.getElementById('pd-tab-'+tabs[next].id)?.focus();}} aria-selected={tab===t.id} aria-controls="pd-preview-panel" onClick={()=>setTab(t.id)} className={tab===t.id ? "is-active" : ""}><t.icon size={15} /><span>{t.label}</span></button>)}</div><div className="pd-sidebar-bottom"><span className="pd-avatar">S</span><span>Sofia Martin<small>Formatrice</small></span></div></aside>
        <div className="pd-product-content" role="tabpanel" id="pd-preview-panel" aria-labelledby={`pd-tab-${tab}`}>
          {tab==="courses" ? <>
            <div className="pd-product-heading"><div><small>VOTRE SAVOIR PREND FORME</small><h3>Mes formations<span>03</span></h3></div><span className="pd-mini-add"><Plus size={15} /></span></div>
            <div className="pd-course-preview"><div className="pd-course-art"><span>STUDIO ACADÉMIE</span><div className="pd-art-rings" aria-hidden /><BookOpen size={44} strokeWidth={1} /><strong>L’art de<br />transmettre.</strong><small>PARCOURS DE FORMATION</small></div><div className="pd-course-preview-body"><span className="pd-status"><span /> Publiée</span><h4>Construire une formation<br />qui fait la différence</h4><p>4 modules <span>·</span> Quiz & certificat</p><div className="pd-course-preview-footer"><span className="pd-mini-avatars"><i>S</i><i>M</i><i>A</i></span><span>Votre communauté apprend</span><ArrowUpRight size={16} /></div></div></div>
            <div className="pd-draft-row"><span><FileText size={17} /></span><div><strong>Votre prochain programme</strong><small>Structure, leçons et objectifs pédagogiques</small></div><span className="pd-draft-label">Brouillon</span></div>
          </> : tab==="students" ? <>
            <div className="pd-product-heading"><div><small>UNE VUE SUR CHAQUE PARCOURS</small><h3>Mes apprenants</h3></div><Users size={20} /></div><div className="pd-student-highlight"><GraduationCap size={31} /><h4>Accompagnez chaque progrès.</h4><p>Les inscriptions, les règlements et l’avancement de vos étudiants réunis au même endroit.</p></div>{[{name:"Sarah M.",progress:75},{name:"Amine B.",progress:40},{name:"Léa D.",progress:100}].map(s=><div className="pd-student-row" key={s.name}><span className="pd-avatar">{s.name[0]}</span><div><strong>{s.name}</strong><div className="pd-mini-progress"><i style={{width:`${s.progress}%`}} /></div></div><small>{s.progress}%</small></div>)}
          </> : <>
            <div className="pd-product-heading"><div><small>UNE EXPÉRIENCE QUI VOUS RESSEMBLE</small><h3>Votre identité</h3></div><Palette size={20} /></div><div className="pd-brand-preview"><GraduationCap size={37} /><span>STUDIO ACADÉMIE</span><h4>Votre savoir.<br />Votre signature.</h4><p>Votre logo, vos couleurs et votre catalogue.</p></div><div className="pd-brand-colors"><span>Palette de votre académie</span><i /><i /><i /></div>
          </>}
        </div>
      </div>
      <div className="pd-preview-caption">Aperçu illustratif · cliquez sur les onglets pour explorer</div>
    </div>
    <div className="pd-floating-card pd-floating-ai"><span className="pd-floating-icon"><Sparkles size={17} /></span><div><strong>Votre expertise, amplifiée.</strong><small>Leçons, voix off et quiz avec l’IA</small></div><CheckCheck size={17} /></div>
    <div className="pd-floating-card pd-floating-certificate"><span className="pd-floating-icon"><Award size={22} /></span><div><small>L’APPRENTISSAGE PREND TOUT SON SENS</small><strong>Un certificat à votre marque.</strong></div></div>
  </div>;
}

export function PremiumValue() {
  const values = [{ icon: Sparkles, title: "Créez avec l’IA", detail: "De vos documents à un parcours structuré." }, { icon: Palette, title: "Affirmez votre marque", detail: "Une académie qui porte votre identité." }, { icon: Users, title: "Accompagnez vos étudiants", detail: "Des accès maîtrisés, des progrès visibles." }, { icon: ShieldCheck, title: "Gardez vos revenus", detail: "Aucune commission AI Darasa sur vos ventes." }];
  return <section id="fonctions" className="pd-value-band"><div className="pd-shell"><p className="pd-value-intro">Indépendants. Organismes de formation. Équipes pédagogiques.<br /><strong>Une plateforme, à la hauteur de votre savoir.</strong></p><div className="pd-value-grid">{values.map((v,i)=><Reveal key={v.title} delay={i*0.05}><v.icon size={24} strokeWidth={1.4} /><h3>{v.title}</h3><p>{v.detail}</p></Reveal>)}</div></div></section>;
}

const STEPS = [
  { title: "Vous avez déjà le savoir. Donnez-lui une structure.", text: "Importez vos supports PDF, Word ou texte. L’IA vous propose un programme, des modules et des leçons. Vous relisez, ajustez et apportez ce qui fait votre différence.", label: "LA CRÉATION", points: ["Vos documents comme point de départ", "Un programme que vous pouvez modifier", "Vos propres clés et fournisseurs d’IA"], icon: FileText },
  { title: "Faites de chaque leçon une expérience.", text: "Associez des contenus clairs, une voix off et des quiz à vos cours. Vos étudiants avancent à leur rythme dans un lecteur pensé pour apprendre, avec une progression visible.", label: "L’APPRENTISSAGE", points: ["Voix off et contenus multilingues", "Quiz construits depuis vos leçons", "Parcours accessible sur ordinateur et mobile"], icon: AudioLines },
  { title: "Votre marque, du premier cours au certificat.", text: "Personnalisez votre espace, fixez vos tarifs et suivez vos apprenants. À la fin du parcours, leur certificat porte votre identité. Votre expertise devient une offre de formation cohérente.", label: "VOTRE ACADÉMIE", points: ["Votre logo, vos couleurs, vos prix", "Accès aux formations payantes après règlement confirmé", "Certificats PDF et exports selon votre formule"], icon: Award },
];

export function PremiumExperience({ settings }: { settings: HomepageSettings }) {
  return <section id="experience" className="pd-experience pd-shell"><div className="pd-section-heading"><Reveal><p className="pd-eyebrow">UN SAVOIR. MILLE FAÇONS DE LE TRANSMETTRE.</p><h2>Moins de friction.<br /><em>Plus de transmission.</em></h2></Reveal><Reveal><p>De la première idée au parcours terminé, chaque étape trouve sa place. Et vous, vous retrouvez la vôtre : celle du formateur.</p></Reveal></div>
    <div id="vitrine" className="pd-story-steps">{STEPS.map((s,i)=><div className={`pd-story-step ${i===1 ? "pd-story-reverse" : ""}`} key={s.label}>
      <Reveal className="pd-story-copy"><p className="pd-step-label"><span>0{i+1}</span>{s.label}</p><h3>{s.title}</h3><p className="pd-story-text">{s.text}</p><ul>{s.points.map(p=><li key={p}><Check size={15} />{p}</li>)}</ul><Link href="/register" className="pd-text-link">Donner vie à mon projet <ArrowUpRight size={17} /></Link></Reveal>
      <Reveal className={`pd-story-visual pd-story-visual-${i}`} delay={0.08}>
        {settings.vitrineImages?.[i] ? <img src={settings.vitrineImages[i]} alt={`Illustration : ${s.label.toLowerCase()}`} loading="lazy" className={`pd-custom-visual ${settings.vitrineEntiere?.[i] ? "pd-image-contain" : ""}`} /> : i===0 ? <CreationVisual /> : i===1 ? <LearningVisual /> : <AcademyVisual />}
      </Reveal>
    </div>)}</div>
  </section>;
}

function CreationVisual() {
  return <div className="pd-creation-visual"><div className="pd-upload-document"><FileText size={27} strokeWidth={1.5} /><div><strong>Votre expertise.pdf</strong><small>Votre support, votre point de départ.</small></div><Check size={17} /></div><div className="pd-creation-connector" aria-hidden><i /><Sparkles size={20} /><i /></div><div className="pd-program-card"><div className="pd-program-title"><Layers3 size={19} /><span>Votre programme prend forme</span></div>{["Poser les fondamentaux", "Passer à la pratique", "Valider les acquis"].map((p,i)=><div className="pd-module-row" key={p}><span>0{i+1}</span><div><strong>{p}</strong><small>Objectifs · leçons · activités</small></div><Check size={15} /></div>)}<div className="pd-program-note"><ShieldCheck size={14} /> Vous relisez et validez avant publication.</div></div></div>;
}

function LearningVisual() {
  const [playing, setPlaying] = React.useState(false);
  return <div className="pd-learning-visual"><div className="pd-player-top"><span><GraduationCap size={16} /> VOTRE ACADÉMIE</span><span>Module 01 / 03</span></div><div className="pd-learning-photo"><img src="/vitrine/voix.jpg" alt="Un apprenant travaille sur sa formation depuis son ordinateur" loading="lazy" /><span className="pd-photo-pill">APPRENDRE, À SON RYTHME.</span></div><div className="pd-player-body"><small>LEÇON 01 · POSER LES FONDAMENTAUX</small><h4>La curiosité est un point de départ.</h4><div className="pd-waveform"><button type="button" aria-label={playing ? "Arrêter l’aperçu visuel de la voix off" : "Animer l’aperçu visuel de la voix off"} aria-pressed={playing} onClick={()=>setPlaying(!playing)}><Play size={17} fill="currentColor" /></button><div className={playing ? "pd-wave-bars is-playing" : "pd-wave-bars"} aria-hidden>{Array.from({length:36},(_,i)=><i key={i} style={{height:`${12+((i*17)%29)}px`,animationDelay:`${i*0.04}s`}} />)}</div><span>Voix off</span></div><p className="pd-player-demo-note">Illustration du lecteur · aperçu visuel sans audio</p><div className="pd-player-end"><span><Check size={14} /> Contenu, voix & quiz</span><span>À votre rythme <ArrowRight size={13} /></span></div></div></div>;
}

function AcademyVisual() {
  return <div className="pd-academy-visual"><div className="pd-certificate"><div className="pd-certificate-border"><GraduationCap size={26} strokeWidth={1.3} /><span>VOTRE ACADÉMIE</span><p>CERTIFICAT DE FORMATION</p><h4>Le savoir fait<br /><em>son chemin.</em></h4><div className="pd-cert-line" /><small>Un parcours accompli.<br />Une réussite qui porte votre signature.</small><Award size={42} strokeWidth={1.2} /></div></div><div className="pd-academy-float"><span><Palette size={17} /></span><div><strong>100 % votre identité</strong><small>Du catalogue au certificat.</small></div></div></div>;
}

export function PremiumEditorial({ heroImage }: { heroImage?: string }) {
  return <section className="pd-editorial"><div className="pd-shell"><Reveal className="pd-editorial-frame"><img src={heroImage || "/images/premium/formateur-editorial.webp"} alt="Une formatrice prépare son programme dans un espace de travail lumineux" loading="lazy" /><div className="pd-editorial-shade" /><div className="pd-editorial-copy"><p className="pd-eyebrow">VOTRE PLUS GRANDE VALEUR, C’EST VOUS.</p><h2>L’IA prépare.<br /><em>Vous inspirez.</em></h2><p>Votre regard, vos exemples, votre expérience : voilà ce que vos étudiants viennent chercher. AI Darasa vous aide à mettre ce savoir en forme, pour vous laisser plus de place pour le transmettre.</p><Action href="/contact" secondary>Parlons de votre académie</Action></div><span className="pd-editorial-tag">PENSÉ POUR LES FORMATEURS.<br />CONÇU POUR LEURS AMBITIONS.</span></Reveal></div></section>;
}

export function PremiumBusiness() {
  return <section className="pd-business pd-shell"><Reveal><p className="pd-eyebrow">VOTRE ACTIVITÉ. VOS RÈGLES.</p><h2>Votre savoir crée de la valeur.<br /><em>Gardez-la.</em></h2><p className="pd-business-intro">Vous payez la plateforme pour la capacité dont vous avez besoin. AI Darasa ne prélève aucune commission sur les nouvelles ventes de vos formations.</p></Reveal><div className="pd-business-grid"><Reveal className="pd-revenue-card"><div><span className="pd-revenue-number">0<span>%</span></span><span className="pd-revenue-label">DE COMMISSION<br />AI DARASA</span></div><p>Vos formations.<br />Vos prix. Vos revenus.</p><span className="pd-fineprint">Les frais de traitement Stripe restent applicables.<br />L’utilisation de vos fournisseurs d’IA est facturée séparément par ceux-ci.</span></Reveal><div className="pd-business-points">{[{icon:Users,title:"Un abonnement adapté à votre audience",text:"Choisissez votre formule selon le nombre d’étudiants et les besoins de votre organisme."},{icon:ShieldCheck,title:"Vous maîtrisez les accès",text:"Les étudiants suivent les formations auxquelles ils sont inscrits. Pour une formation payante, le règlement doit être confirmé."},{icon:LayoutDashboard,title:"Un espace pour piloter votre activité",text:"Cours, inscriptions, suivi pédagogique et identité de marque : retrouvez les outils essentiels dans votre espace formateur."}].map((b,i)=><Reveal key={b.title} delay={i*0.05}><span className="pd-business-icon"><b.icon size={22} strokeWidth={1.4} /></span><div><h3>{b.title}</h3><p>{b.text}</p></div></Reveal>)}</div></div></section>;
}

function price(amount: number, currency: Devise) {
  return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: currency==="XOF" ? 0 : 2 }).format(amount);
}

export function PremiumPricing() {
  const [catalogue,setCatalogue] = React.useState<Catalogue>(CATALOGUE_DEFAUT);
  const [annual,setAnnual] = React.useState(false);
  const [currency,setCurrency] = React.useState<Devise>("EUR");
  React.useEffect(()=>{let alive=true;fetchCatalogue().then(c=>{if(alive)setCatalogue(c);}).catch(()=>{});return()=>{alive=false;};},[]);
  return <section id="tarifs" className="pd-pricing"><div className="pd-shell"><div className="pd-pricing-heading"><Reveal><p className="pd-eyebrow">INVESTISSEZ DANS VOTRE PROCHAINE ÉTAPE.</p><h2>Votre ambition.<br /><em>La bonne formule.</em></h2><p>Un abonnement pour votre académie. Aucune commission AI Darasa sur vos nouvelles ventes de formations.</p></Reveal><div className="pd-pricing-controls"><div className="pd-period-toggle" role="group" aria-label="Période de facturation"><button type="button" aria-pressed={!annual} onClick={()=>setAnnual(false)}>{catalogue.textes.mensuel}</button><button type="button" aria-pressed={annual} onClick={()=>setAnnual(true)}>{catalogue.textes.annuel}</button></div><label className="pd-currency-label"><Globe2 size={14} /><span className="sr-only">Devise des tarifs</span><select aria-label="Devise des tarifs" value={currency} onChange={e=>setCurrency(e.target.value as Devise)}>{(Object.keys(DEVISES) as Devise[]).map(d=><option key={d} value={d}>{d} · {DEVISES[d].symbole}</option>)}</select></label></div></div>
    <div className="pd-plan-grid">{catalogue.plans.map((p,i)=>{const total=annual?p.annuel[currency]:p.mensuel[currency];return <Reveal className={`pd-plan ${p.vedette?"pd-plan-featured":""}`} key={p.id} delay={i*0.06}>
      {p.vedette && <span className="pd-plan-badge"><Sparkles size={12} />{catalogue.textes.vedette}</span>}<span className="pd-plan-index">0{i+1}</span><h3>{p.nom}</h3><p className="pd-plan-tagline">{p.accroche}</p><div className="pd-plan-price"><strong>{price(total,currency)}</strong><span>{DEVISES[currency].symbole}<small>/{annual?"an":"mois"}</small></span></div><p className="pd-plan-billing">{annual?"Facturé une fois par an":"Facturation mensuelle"}</p><Action href={`/register?plan=${encodeURIComponent(p.id)}&period=${annual?"yearly":"monthly"}&currency=${currency}`}>Choisir {p.nom}</Action><ul>{p.avantages.map((a,j)=><li key={`${a}-${j}`}><Check size={15} />{a}</li>)}</ul>
    </Reveal>;})}</div>
    <p className="pd-pricing-note">La consommation de vos fournisseurs d’IA et les frais Stripe restent distincts de l’abonnement. <Link href="/tarifs">Comparer les offres <ArrowUpRight size={13} /></Link></p>
    {catalogue.lifetime.actif && <Reveal className="pd-lifetime"><span className="pd-lifetime-icon"><Award size={27} strokeWidth={1.3} /></span><div><p className="pd-eyebrow">UNE AUTRE FAÇON DE VOIR L’AVENIR.</p><h3>{catalogue.lifetime.nom} <span>· {price(catalogue.lifetime.prix[currency],currency)} {DEVISES[currency].symbole}</span></h3><p>{catalogue.lifetime.accroche}</p></div><Action secondary href={`/register?plan=illimite&period=lifetime&currency=${currency}`}>Découvrir la licence</Action></Reveal>}
  </div></section>;
}

const FAQ = [
  {q:"À qui s’adresse AI Darasa ?",a:"Aux formateurs indépendants, organismes de formation et équipes pédagogiques qui souhaitent créer, publier et gérer leurs formations en ligne dans un espace à leur marque."},
  {q:"Dois-je savoir coder pour créer mon académie ?",a:"Non. Vous préparez vos cours, personnalisez votre identité et gérez vos étudiants depuis l’interface. L’IA peut vous aider à structurer vos supports, mais vous gardez le contrôle sur le contenu publié."},
  {q:"Que comprend mon abonnement ?",a:"Votre formule donne accès à la plateforme avec une capacité d’étudiants, de formations et de comptes administrateurs définie. Consultez les avantages de chaque offre. La consommation de vos fournisseurs d’IA, avec vos propres clés, est facturée séparément par ces fournisseurs."},
  {q:"AI Darasa prend-elle une commission sur mes formations ?",a:"Non, aucune commission AI Darasa n’est prélevée sur les nouvelles commandes de formations. Vous définissez vos prix. Les frais de traitement Stripe restent applicables lorsque vous utilisez le paiement en ligne."},
  {q:"Mes étudiants peuvent-ils créer des formations ?",a:"Non. Les étudiants disposent d’un espace d’apprentissage : ils suivent leurs cours, répondent aux quiz et consultent leur progression. Pour accéder à une formation payante, leur règlement doit être confirmé."},
  {q:"Puis-je utiliser mes documents et ma propre marque ?",a:"Oui. Vous pouvez partir de supports PDF, Word ou texte et personnaliser votre espace avec votre logo et vos couleurs. Les exports et les autres fonctionnalités disponibles dépendent de votre formule."},
];

export function PremiumFaq() {
  return <section className="pd-faq pd-shell"><Reveal><p className="pd-eyebrow">AVANÇONS AVEC CLARTÉ.</p><h2>Les bonnes questions.<br /><em>Des réponses simples.</em></h2><Link href="/contact" className="pd-text-link">Une question sur votre projet ? <ArrowUpRight size={16} /></Link></Reveal><div>{FAQ.map(f=><details key={f.q}><summary>{f.q}<Plus size={18} aria-hidden /></summary><p>{f.a}</p></details>)}</div></section>;
}

export function PremiumTestimonials({ avis }: { avis: NonNullable<HomepageSettings["avis"]> }) {
  if(!avis.length)return null;
  return <section className="pd-testimonials pd-shell"><Reveal><p className="pd-eyebrow">LEUR EXPÉRIENCE, LEURS MOTS.</p><h2>Le savoir se partage.<br /><em>Les expériences aussi.</em></h2></Reveal><div>{avis.map((a,i)=><Reveal key={`${a.nom}-${i}`}><blockquote>« {a.texte} »</blockquote><p><strong>{a.nom}</strong><span>{a.role}</span></p></Reveal>)}</div></section>;
}

export function PremiumFinalCta() {
  return <section className="pd-final-cta"><div className="pd-final-orbit" aria-hidden /><Reveal className="pd-shell"><LogoEnOrbite /><p className="pd-eyebrow">LE PROCHAIN CHAPITRE COMMENCE ICI.</p><h2>Vous avez tant<br /><em>à transmettre.</em></h2><p>Donnez à votre expertise l’espace qu’elle mérite.<br />Construisez votre académie avec AI Darasa.</p><div className="pd-actions"><Action>Créer mon académie</Action><Action href="/contact" secondary>Parlons de mon projet</Action></div><span className="pd-final-note">Votre marque. Vos formations. Votre avenir.</span></Reveal></section>;
}
