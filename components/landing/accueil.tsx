"use client";

import * as React from "react";
import Link from "next/link";
import { motion, useReducedMotion, useScroll, useSpring } from "framer-motion";
import {
  AudioLines,
  Award,
  BookOpen,
  Check,
  FileText,
  Globe2,
  Layers,
  LayoutDashboard,
  ListChecks,
  PenLine,
  Plus,
  Presentation,
  ShieldCheck,
  Star,
  Users,
  Wallet,
} from "lucide-react";
import { cheminFormation } from "@/lib/slug";
import { Embleme } from "@/components/landing/logo-anime";
import { CATALOGUE_DEFAUT, DEVISES, fetchCatalogue, type Catalogue, type Devise } from "@/lib/plans";
import type { HomepageSettings } from "@/lib/homepage-settings";

// ============================================================
// La page d'accueil.
//
// Elle se lit comme une leçon, parce que c'est ce que vend la plateforme :
// une barre de progression, une démonstration à laquelle on répond, un
// programme qu'on déplie, et un certificat au bout. Le visiteur fait ce que
// feront ses apprenants — c'est la meilleure description du produit.
//
// Le mouvement accompagne la lecture : chaque section arrive quand on y
// parvient, la démonstration se penche sous le curseur, le bandeau défile,
// le « 0 % » se décompte. Tout cela se tait pour qui a demandé moins de
// mouvement, et rien n'est masqué tant que la page n'est pas vivante.
// ============================================================

// ── Mouvement ────────────────────────────────────────────────────────────

/**
 * Appelle `rappel` une fois, dès que l'élément entre dans la fenêtre.
 *
 * Trois guetteurs pour un seul signal, et ce n'est pas de trop. L'observateur
 * d'intersection est le plus économe, mais il se tait dans une page que le
 * navigateur ne dessine pas (onglet en arrière-plan, aperçu) : une section
 * masquée en attendant son signal resterait alors masquée pour toujours. Le
 * défilement et un contrôle différé rattrapent ce cas. Un contenu qui tarde à
 * s'animer est sans importance ; un contenu qui n'apparaît jamais ne l'est pas.
 */
function quandVisible(el: Element, rappel: () => void, part = 0.92): () => void {
  let fait = false;
  let obs: IntersectionObserver | null = null;
  let horloge = 0;

  const arreter = () => {
    obs?.disconnect();
    window.removeEventListener("scroll", verifier);
    window.removeEventListener("resize", verifier);
    window.clearInterval(horloge);
  };
  const declencher = () => {
    if (fait) return;
    fait = true;
    arreter();
    rappel();
  };
  function verifier() {
    const r = el.getBoundingClientRect();
    if (r.top < window.innerHeight * part && r.bottom > 0) declencher();
  }

  if (typeof IntersectionObserver !== "undefined") {
    obs = new IntersectionObserver((entrees) => {
      if (entrees.some((e) => e.isIntersecting)) declencher();
    }, { threshold: 0.1 });
    obs.observe(el);
  }
  window.addEventListener("scroll", verifier, { passive: true });
  window.addEventListener("resize", verifier, { passive: true });
  // Le troisième guetteur : une horloge lente. Elle seule tourne encore quand
  // le navigateur ne dessine plus la page, et elle rattrape aussi une mise en
  // page qui bouge après le chargement (polices, images).
  horloge = window.setInterval(verifier, 700);
  return arreter;
}

/** Vrai dès que l'élément est entré dans la fenêtre, et pour de bon. */
function useVu<T extends Element>(part = 0.8) {
  const ref = React.useRef<T>(null);
  const [vu, setVu] = React.useState(false);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) {
      setVu(true);
      return;
    }
    return quandVisible(el, () => setVu(true), part);
  }, [part]);
  return [ref, vu] as const;
}

/**
 * Fait apparaître son contenu quand on arrive dessus.
 *
 * Le contenu est VISIBLE par défaut : sans JavaScript, avant son chargement,
 * ou pour qui a demandé moins de mouvement, rien ne manque. Il n'est masqué
 * qu'une fois la page vivante, et seulement s'il se trouve plus bas que
 * l'écran — jamais sous les yeux du visiteur.
 */
export function Revele({
  children,
  delai = 0,
  effet = "monte",
  className = "",
}: {
  children: React.ReactNode;
  /** Retard en millisecondes : pour faire arriver des voisins l'un après l'autre. */
  delai?: number;
  effet?: "monte" | "gauche" | "droite" | "grandit";
  className?: string;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [etat, setEtat] = React.useState<"repos" | "cache" | "vu">("repos");

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (el.getBoundingClientRect().top < window.innerHeight * 0.92) return;
    setEtat("cache");
    return quandVisible(el, () => setEtat("vu"));
  }, []);

  return (
    <div
      ref={ref}
      className={`drs-revele ${className}`}
      data-etat={etat}
      data-effet={effet}
      style={{ "--drs-delai": `${delai}ms` } as React.CSSProperties}
    >
      {children}
    </div>
  );
}

/** Les étincelles du logo, autour de la démonstration. Décor pur. */
const ETINCELLES = [
  { x: "-7%", y: "6%", t: 26, c: "var(--drs-accent)", d: 0 },
  { x: "96%", y: "-6%", t: 34, c: "var(--drs-azur-vif)", d: 0.8 },
  { x: "104%", y: "58%", t: 20, c: "var(--drs-accent)", d: 1.6 },
  { x: "-10%", y: "70%", t: 18, c: "var(--drs-azur-vif)", d: 2.2 },
  { x: "42%", y: "-11%", t: 16, c: "var(--drs-accent)", d: 1.1 },
  { x: "78%", y: "104%", t: 24, c: "var(--drs-azur-vif)", d: 0.4 },
];

function Etincelles() {
  return (
    <div className="drs-etincelles" aria-hidden>
      {ETINCELLES.map((e, i) => (
        <svg
          key={i}
          viewBox="0 0 24 24"
          width={e.t}
          height={e.t}
          style={{ left: e.x, top: e.y, color: e.c, "--drs-delai": `${e.d}s` } as React.CSSProperties}
        >
          <path fill="currentColor" d="M12 0c1 8 4 11 12 12-8 1-11 4-12 12-1-8-4-11-12-12 8-1 11-4 12-12Z" />
        </svg>
      ))}
    </div>
  );
}

// ── Le bandeau : ce qu'on dépose, ce qu'on obtient ───────────────────────

const DEPOSES = ["PDF", "Word", "Page web", "Vidéo YouTube", "Notes libres", "Vos images"];
const OBTENUS = ["Plan du cours", "Leçons rédigées", "Quiz corrigés", "Voix off", "Diaporama commenté", "Certificat PDF", "Export SCORM"];

function Rang({ titre, elements, sens }: { titre: string; elements: string[]; sens: "aller" | "retour" }) {
  // La suite est écrite deux fois, bout à bout : quand la première a défilé
  // en entier, la seconde est exactement à sa place — la boucle ne se voit pas.
  const suite = (copie: number) => (
    <div className="drs-defilant-suite" aria-hidden={copie > 0}>
      {[0, 1].map((tour) => (
        <React.Fragment key={tour}>
          <span className="drs-defilant-titre">{titre}</span>
          {elements.map((e) => (
            <span key={`${tour}-${e}`} className="drs-defilant-mot">
              {sens === "aller" ? <FileText size={15} aria-hidden /> : <Check size={15} strokeWidth={3} aria-hidden />}
              {e}
            </span>
          ))}
        </React.Fragment>
      ))}
    </div>
  );
  return (
    <div className="drs-defilant-rang" data-sens={sens}>
      {suite(0)}
      {suite(1)}
    </div>
  );
}

export function Bandeau() {
  return (
    <section className="drs-defilant" aria-label="Ce que vous déposez et ce que vous obtenez">
      <Rang titre="Vous déposez" elements={DEPOSES} sens="aller" />
      <Rang titre="Vous obtenez" elements={OBTENUS} sens="retour" />
    </section>
  );
}

// ── Les formations déjà publiées ─────────────────────────────────────────

interface FormationPubliee {
  id: string;
  title: string;
  slug?: string | null;
  cover_image: string | null;
  cover_gradient: string | null;
  category?: string;
  price?: number;
  currency?: string;
  modules: number;
  lessons: number;
  organisme: string;
  organismeSlug: string | null;
}

/**
 * Trois vraies formations du catalogue public.
 *
 * Rien n'est inventé : si aucune formation n'est publiée, la section ne
 * s'affiche pas — une vitrine de faux cours se remarque, et se paie.
 */
export function FormationsALaUne() {
  const [formations, setFormations] = React.useState<FormationPubliee[]>([]);

  React.useEffect(() => {
    let vivant = true;
    fetch("/api/public/courses", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!vivant || !Array.isArray(d?.orgs)) return;
        const toutes: FormationPubliee[] = [];
        for (const o of d.orgs) {
          for (const c of o.courses ?? []) toutes.push({ ...c, organisme: o.name, organismeSlug: o.slug ?? null });
        }
        // Celles qui ont une image d'abord : ce sont elles qui donnent envie.
        toutes.sort((a, b) => Number(Boolean(b.cover_image)) - Number(Boolean(a.cover_image)));
        setFormations(toutes.slice(0, 3));
      })
      .catch(() => {});
    return () => {
      vivant = false;
    };
  }, []);

  if (!formations.length) return null;

  return (
    <section className="drs-section">
      <div className="drs-shell">
        <Revele>
          <div className="drs-section-tete drs-section-tete--deux">
            <h2 className="drs-h2">Elles sont déjà en ligne.</h2>
            <div>
              <p className="drs-chapeau">
                Des formations publiées sur AI Darasa par leurs organismes. Ouvrez-en une : c&apos;est ce
                que verront vos apprenants.
              </p>
              <p style={{ margin: "0.9rem 0 0" }}>
                <Link href="/formations" className="drs-lien">
                  Voir tout le catalogue
                </Link>
              </p>
            </div>
          </div>
        </Revele>

        <div className="drs-grille-fiches">
          {formations.map((f, i) => {
            const gratuit = !f.price || f.price <= 0;
            return (
              <Revele key={f.id} delai={i * 110} effet="grandit">
                <Link href={cheminFormation(f)} className="drs-fiche">
                  <div className="drs-fiche-image">
                    {f.cover_image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={f.cover_image} alt="" loading="lazy" />
                    ) : (
                      <div className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${f.cover_gradient || "from-blue-600 to-cyan-500"}`}>
                        <BookOpen className="h-9 w-9 text-white/80" aria-hidden />
                      </div>
                    )}
                    {f.category && (
                      <span className="drs-pastille drs-pastille--blanc drs-fiche-categorie" data-no-translate>
                        {f.category}
                      </span>
                    )}
                  </div>
                  <div className="drs-fiche-corps">
                    <span className="drs-note" data-no-translate>
                      {f.organisme}
                    </span>
                    <h3 className="drs-h3" data-no-translate>
                      {f.title}
                    </h3>
                    <div className="drs-fiche-meta">
                      <span>
                        <Layers size={15} aria-hidden />
                        {f.modules} module{f.modules > 1 ? "s" : ""}
                      </span>
                      <span>
                        <BookOpen size={15} aria-hidden />
                        {f.lessons} leçon{f.lessons > 1 ? "s" : ""}
                      </span>
                    </div>
                    <div className="drs-fiche-pied">
                      <span className={`drs-pastille ${gratuit ? "" : "drs-pastille--peche"}`}>
                        {gratuit ? "Gratuit" : `${f.price} ${f.currency ?? "€"}`}
                      </span>
                      <span className="drs-fiche-suite">Voir la fiche</span>
                    </div>
                  </div>
                </Link>
              </Revele>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/** La visite avance : la barre du haut le dit, comme dans un cours. */
export function ProgressionVisite() {
  const { scrollYProgress } = useScroll();
  const echelle = useSpring(scrollYProgress, { stiffness: 140, damping: 28, mass: 0.3 });
  return <motion.div className="drs-progression" style={{ scaleX: echelle }} aria-hidden />;
}

// ── Héros ────────────────────────────────────────────────────────────────

export function Heros() {
  return (
    <section className="drs-heros">
      <div className="drs-shell drs-heros-grille">
        <div className="drs-heros-texte drs-entree">
          <h1 className="drs-h1">Vos documents deviennent des formations que l&apos;on termine.</h1>
          <p className="drs-chapeau">
            Déposez un PDF, un support de cours ou quelques notes. AI Darasa en tire le plan, rédige
            les leçons, prépare les quiz et la voix off. Vous relisez, vous corrigez, vous publiez
            sous votre marque.
          </p>
          <div className="drs-actions">
            <Link href="/register" className="drs-btn">
              Créer mon académie
            </Link>
            <Link href="/formations" className="drs-btn drs-btn--clair">
              Voir les formations
            </Link>
          </div>
          <ul className="drs-heros-preuves">
            <li>
              <Check size={17} strokeWidth={3} aria-hidden />
              Sans carte bancaire
            </li>
            <li>
              <Check size={17} strokeWidth={3} aria-hidden />
              Aucune commission sur vos ventes
            </li>
          </ul>
        </div>

        <div className="drs-entree-demo">
          <Inclinable>
            <Etincelles />
            <Demonstration />
          </Inclinable>
        </div>
      </div>
    </section>
  );
}

/**
 * Penche légèrement son contenu vers le curseur.
 *
 * Les valeurs sont écrites dans des variables CSS, sans passer par l'état :
 * un rendu React par mouvement de souris ferait saccader la démonstration.
 */
function Inclinable({ children }: { children: React.ReactNode }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const bouger = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || e.pointerType !== "mouse") return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty("--drs-rx", `${(-y * 5).toFixed(2)}deg`);
    el.style.setProperty("--drs-ry", `${(x * 6).toFixed(2)}deg`);
  };
  const lacher = () => {
    ref.current?.style.setProperty("--drs-rx", "0deg");
    ref.current?.style.setProperty("--drs-ry", "0deg");
  };
  return (
    <div ref={ref} className="drs-inclinable" onPointerMove={bouger} onPointerLeave={lacher}>
      {children}
    </div>
  );
}

// ── La démonstration ─────────────────────────────────────────────────────

const ETAPES = ["Votre document", "Le cours", "Le quiz"];
/** Temps laissé à chaque scène avant de passer à la suivante, en millisecondes. */
const DUREES = [4200, 4600];

const MODULES = [
  { titre: "Les règles d'approche d'un avion", detail: "3 leçons, 1 quiz" },
  { titre: "Zones de danger et moteurs", detail: "3 leçons, 1 quiz" },
  { titre: "Circuler côté piste", detail: "3 leçons, 1 quiz" },
];

const CHOIX = [
  "Que les feux anticollision sont éteints",
  "Que la passerelle est en place",
  "Que le plein de carburant est terminé",
];
const BONNE_REPONSE = 0;

const CONFETTIS = Array.from({ length: 14 }, (_, i) => {
  const angle = (i / 14) * Math.PI * 2;
  const portee = 54 + (i % 4) * 16;
  return {
    x: `${Math.round(Math.cos(angle) * portee)}px`,
    y: `${Math.round(Math.sin(angle) * portee - 18)}px`,
    r: `${(i % 2 ? 1 : -1) * (120 + i * 22)}deg`,
    c: ["#f47b20", "#1466cc", "#12925e", "#0b1f4b"][i % 4],
  };
});

function Demonstration() {
  const sansMouvement = useReducedMotion();
  const [etape, setEtape] = React.useState(0);
  // Tant que le visiteur n'a touché à rien, les scènes s'enchaînent seules
  // jusqu'au quiz — où l'on s'arrête pour l'attendre.
  const [auto, setAuto] = React.useState(true);
  const [reponse, setReponse] = React.useState<number | null>(null);
  const reussi = reponse === BONNE_REPONSE;

  React.useEffect(() => {
    if (!auto || sansMouvement || etape >= DUREES.length) return;
    const minuteur = window.setTimeout(() => setEtape((e) => e + 1), DUREES[etape]);
    return () => window.clearTimeout(minuteur);
  }, [auto, etape, sansMouvement]);

  const choisir = (rang: number) => {
    setAuto(false);
    setEtape(rang);
  };

  return (
    <div className="drs-demo">
      <div className="drs-demo-cadre">
        <div className="drs-demo-onglets" role="tablist" aria-label="Démonstration en trois temps">
          {ETAPES.map((nom, i) => (
            <button
              key={nom}
              type="button"
              role="tab"
              id={`drs-onglet-${i}`}
              aria-selected={etape === i}
              aria-controls="drs-scene"
              className="drs-demo-onglet"
              data-fait={i < etape || (i === 2 && reussi)}
              data-minuteur={auto && !sansMouvement && etape === i && i < DUREES.length}
              style={{ "--drs-duree": `${DUREES[i] ?? 0}ms` } as React.CSSProperties}
              onClick={() => choisir(i)}
            >
              <i aria-hidden>{i < etape || (i === 2 && reussi) ? <Check size={14} strokeWidth={3} /> : i + 1}</i>
              {nom}
              <span className="drs-demo-jauge" aria-hidden />
            </button>
          ))}
        </div>

        {/* `key` : changer de scène relance ses animations d'entrée. */}
        <div className="drs-demo-scene" id="drs-scene" role="tabpanel" aria-labelledby={`drs-onglet-${etape}`} key={etape}>
          {etape === 0 && (
            <>
              <div className="drs-feuille">
                <div className="drs-feuille-nom">
                  <FileText size={16} aria-hidden />
                  <span data-no-translate>Securite-piste.pdf</span>
                </div>
                {[92, 100, 78, 96, 64, 100, 88, 54].map((largeur, i) => (
                  <div
                    key={i}
                    className="drs-ligne"
                    data-cle={i === 1 || i === 4 || i === 6}
                    style={{ width: `${largeur}%`, "--i": i === 1 ? 0 : i === 4 ? 1 : 2 } as React.CSSProperties}
                  />
                ))}
              </div>
              <div className="drs-releve">
                {["12 pages lues", "4 notions clés repérées", "2 QCM retrouvés"].map((t, i) => (
                  <span key={t} className="drs-pastille" style={{ "--i": i } as React.CSSProperties}>
                    {t}
                  </span>
                ))}
              </div>
            </>
          )}

          {etape === 1 && (
            <>
              <div className="drs-plan-titre">
                <strong>Sécurité sur piste</strong>
                <span className="drs-note">3 modules, 9 leçons</span>
              </div>
              {MODULES.map((m, i) => (
                <div key={m.titre} className="drs-module" style={{ "--i": i } as React.CSSProperties}>
                  <span className="drs-module-rang">{i + 1}</span>
                  <span>
                    <b>{m.titre}</b>
                    <small>{m.detail}</small>
                  </span>
                  <span className="drs-module-outils" aria-hidden>
                    <AudioLines size={17} />
                    <Presentation size={17} />
                    <ListChecks size={17} />
                  </span>
                </div>
              ))}
              <div className="drs-voix">
                <AudioLines size={18} aria-hidden />
                <span>Voix off prête</span>
                <span className="drs-onde" aria-hidden>
                  {Array.from({ length: 22 }, (_, i) => (
                    <i key={i} style={{ "--i": (i * 7) % 11 } as React.CSSProperties} />
                  ))}
                </span>
              </div>
            </>
          )}

          {etape === 2 && (
            <>
              <p className="drs-quiz-question" style={{ maxWidth: reussi ? "calc(100% - 104px)" : undefined }}>
                Avant d&apos;approcher un avion à l&apos;arrêt, que vérifiez-vous en premier ?
              </p>
              <div className="drs-quiz-choix">
                {CHOIX.map((choix, i) => (
                  <button
                    key={choix}
                    type="button"
                    className="drs-choix"
                    disabled={reussi}
                    data-etat={reponse === i ? (i === BONNE_REPONSE ? "juste" : "faux") : undefined}
                    onClick={() => {
                      setAuto(false);
                      setReponse(i);
                    }}
                  >
                    <i aria-hidden>{String.fromCharCode(65 + i)}</i>
                    {choix}
                  </button>
                ))}
              </div>
              {/* Le retour est annoncé aux lecteurs d'écran : c'est lui, la réponse. */}
              <div aria-live="polite">
                {reponse !== null && (
                  <p className="drs-quiz-retour" key={reponse}>
                    {reussi
                      ? "Exact. Tant que ces feux clignotent, les moteurs peuvent tourner : on n'approche pas. C'est ce que vivront vos apprenants."
                      : "Pas tout à fait. Regardez d'abord les feux anticollision : allumés, ils signalent des moteurs en marche. Essayez encore."}
                  </p>
                )}
              </div>
              {reussi && (
                <>
                  <div className="drs-tampon" aria-hidden>
                    <span>
                      <Check size={22} strokeWidth={3} />
                      Leçon validée
                    </span>
                  </div>
                  <div className="drs-confettis" aria-hidden>
                    {CONFETTIS.map((c, i) => (
                      <i key={i} style={{ "--x": c.x, "--y": c.y, "--r": c.r, "--c": c.c } as React.CSSProperties} />
                    ))}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>

      {etape === 2 && reponse === null && (
        <div className="drs-demo-invite" aria-hidden>
          <svg viewBox="0 0 44 40" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 36C8 22 18 12 36 8" />
            <path d="M27 4l10 4-5 9" />
          </svg>
          <span className="drs-stylo">à vous de répondre</span>
        </div>
      )}
    </div>
  );
}

// ── Le programme ─────────────────────────────────────────────────────────

const PROGRAMME = [
  {
    icone: FileText,
    titre: "Le plan sort de vos documents",
    texte:
      "PDF, Word, page web, vidéo ou simples notes : vous combinez vos sources, l'IA en tire modules et leçons. Vos consignes passent avant tout, du nombre de modules au ton employé.",
    points: ["PDF, Word, adresse web, vidéo, texte libre", "Vos instructions priment sur l'IA", "Un plan que vous réordonnez à la main"],
  },
  {
    icone: PenLine,
    titre: "Chaque leçon arrive rédigée",
    texte:
      "Texte, exemples, exercice pratique et illustration. Tout se corrige dans un éditeur par blocs : vous réécrivez une phrase, ou vous faites refaire un passage par l'IA sans toucher au reste.",
    points: ["Éditeur par blocs", "Un seul bloc refait à la demande", "Images et vidéos placées au bon endroit"],
  },
  {
    icone: AudioLines,
    titre: "La voix off et le diaporama suivent",
    texte:
      "Chaque leçon peut être lue à voix haute et résumée en diaporama commenté, dans la langue de vos apprenants.",
    points: ["Voix naturelles incluses", "Sous-titres synchronisés", "Diaporama commenté en un clic"],
  },
  {
    icone: ListChecks,
    titre: "Les quiz vérifient ce qui a été compris",
    texte:
      "Des questions à choix multiples closent chaque leçon. Si vos supports contiennent déjà des QCM, ils sont repris tels quels, à leur place dans le cours.",
    points: ["Correction et explication immédiates", "QCM de vos supports repris", "Réponses à vérifier signalées"],
  },
  {
    icone: Award,
    titre: "Vos apprenants repartent avec un certificat",
    texte:
      "À la fin du parcours, le certificat PDF est délivré à votre nom et à vos couleurs. Vous suivez la progression de chacun, leçon par leçon.",
    points: ["Certificat PDF à votre logo", "Suivi de chaque apprenant", "Exports SCORM et HTML"],
  },
  {
    icone: Wallet,
    titre: "Vous encaissez, sans commission",
    texte:
      "Formations gratuites ou payantes, règlement en ligne ou déclaré par l'apprenant : vous validez les inscriptions, et vos ventes vous reviennent en entier.",
    points: ["Paiement en ligne par Stripe", "Inscriptions validées par vous", "Aucune commission AI Darasa"],
  },
];

export function Programme() {
  return (
    <section id="fonctions" className="drs-section drs-section--blanche">
      <div className="drs-shell">
        <Revele>
          <div className="drs-section-tete drs-section-tete--deux">
            <h2 className="drs-h2">Le programme, de votre document au certificat.</h2>
            <p className="drs-chapeau">
              Six étapes, dans l&apos;ordre où vous les vivrez. Ouvrez celles qui vous intéressent.
            </p>
          </div>
        </Revele>

        <div className="drs-programme">
          {PROGRAMME.map((chapitre, i) => (
            <Revele key={chapitre.titre} delai={i * 70} effet="gauche">
            <details className="drs-chapitre" name="drs-programme" open={i === 0}>
              <summary>
                <span className="drs-chapitre-rang" aria-hidden>
                  <chapitre.icone size={20} strokeWidth={2} />
                </span>
                <span className="drs-chapitre-titre">{chapitre.titre}</span>
                <span className="drs-chapitre-signe" aria-hidden>
                  <Plus size={20} />
                </span>
              </summary>
              <div className="drs-chapitre-corps">
                <p>{chapitre.texte}</p>
                <ul className="drs-chapitre-points">
                  {chapitre.points.map((point) => (
                    <li key={point}>
                      <Check size={16} strokeWidth={3} aria-hidden />
                      {point}
                    </li>
                  ))}
                </ul>
              </div>
            </details>
            </Revele>
          ))}
        </div>
      </div>
    </section>
  );
}

// ── À vos couleurs ───────────────────────────────────────────────────────

const NUANCES = [
  { nom: "Bleu azur", valeur: "#1466cc" },
  { nom: "Orange", valeur: "#d95f0e" },
  { nom: "Vert émeraude", valeur: "#0e8a5f" },
  { nom: "Framboise", valeur: "#c2255c" },
  { nom: "Violet", valeur: "#6741d9" },
  { nom: "Bleu nuit", valeur: "#0b1f4b" },
];

export function AVosCouleurs() {
  const [nom, setNom] = React.useState("Académie Horizon");
  const [couleur, setCouleur] = React.useState(NUANCES[0].valeur);
  const affiche = nom.trim() || "Votre académie";
  // Tant que le visiteur n'a rien touché, les couleurs passent seules : on
  // comprend d'un regard que l'aperçu se règle. Au premier geste, on lui rend
  // la main.
  const [touche, setTouche] = React.useState(false);
  const [ref, vu] = useVu<HTMLDivElement>(0.85);
  const sansMouvement = useReducedMotion();

  React.useEffect(() => {
    if (touche || !vu || sansMouvement) return;
    const minuteur = window.setInterval(() => {
      setCouleur((c) => NUANCES[(NUANCES.findIndex((n) => n.valeur === c) + 1) % NUANCES.length].valeur);
    }, 2400);
    return () => window.clearInterval(minuteur);
  }, [touche, vu, sansMouvement]);

  return (
    <section id="experience" className="drs-section">
      <div className="drs-shell drs-marque-jeu">
        <div>
          <h2 className="drs-h2">Votre académie porte votre nom, pas le nôtre.</h2>
          <p className="drs-chapeau" style={{ marginTop: "1rem" }}>
            Logo, couleurs, certificat : vos apprenants ne voient que votre marque. Essayez avec la
            vôtre.
          </p>

          <div style={{ marginTop: "1.8rem", maxWidth: "24rem" }}>
            <label className="drs-libelle" htmlFor="drs-nom-academie">
              Le nom de votre académie
            </label>
            <input
              id="drs-nom-academie"
              className="drs-champ"
              value={nom}
              maxLength={40}
              autoComplete="off"
              onChange={(e) => {
                setTouche(true);
                setNom(e.target.value);
              }}
            />
          </div>

          <div style={{ marginTop: "1.4rem" }}>
            <span className="drs-libelle" id="drs-nuancier">
              Sa couleur
            </span>
            <div className="drs-nuancier" role="group" aria-labelledby="drs-nuancier">
              {NUANCES.map((n) => (
                <button
                  key={n.valeur}
                  type="button"
                  className="drs-nuance"
                  aria-label={n.nom}
                  title={n.nom}
                  aria-pressed={couleur === n.valeur}
                  style={{ "--c": n.valeur } as React.CSSProperties}
                  onClick={() => {
                    setTouche(true);
                    setCouleur(n.valeur);
                  }}
                />
              ))}
            </div>
          </div>
        </div>

        {/* L'aperçu reprend ce que l'apprenant verra : la barre du lecteur, une
            leçon en cours, le certificat. Il suit les deux réglages. */}
        <div
          ref={ref}
          className="drs-apercu"
          style={{ "--marque": couleur } as React.CSSProperties}
          aria-live={touche ? "polite" : "off"}
        >
          <div className="drs-apercu-barre">
            <span className="drs-apercu-logo" aria-hidden data-no-translate>
              {affiche.charAt(0).toUpperCase()}
            </span>
            <b data-no-translate>{affiche}</b>
          </div>
          <div className="drs-apercu-corps">
            <div className="drs-apercu-lecon">
              <span className="drs-note">Leçon 3 sur 5</span>
              <div className="drs-h3" style={{ marginTop: "0.2rem" }}>
                Zones de danger et moteurs
              </div>
              <div className="drs-apercu-jauge" aria-hidden>
                <i />
              </div>
            </div>
            <div className="drs-apercu-diplome">
              <small>Certificat délivré par</small>
              <b data-no-translate>{affiche}</b>
              <small>à l&apos;issue de la formation</small>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ── Zéro commission ──────────────────────────────────────────────────────

const POINTS_ACTIVITE = [
  {
    icone: Users,
    titre: "Un abonnement adapté à votre audience",
    texte: "Choisissez votre formule selon le nombre d’étudiants et les besoins de votre organisme.",
  },
  {
    icone: ShieldCheck,
    titre: "Vous maîtrisez les accès",
    texte:
      "Les étudiants suivent les formations auxquelles ils sont inscrits. Pour une formation payante, le règlement doit être confirmé.",
  },
  {
    icone: LayoutDashboard,
    titre: "Un espace pour piloter votre activité",
    texte:
      "Cours, inscriptions, suivi pédagogique et identité de marque : retrouvez les outils essentiels dans votre espace formateur.",
  },
];

export function ZeroCommission() {
  const [ref, vu] = useVu<HTMLSpanElement>(0.75);
  const sansMouvement = useReducedMotion();
  // Le chiffre part de ce que prennent d'ordinaire les places de marché, et
  // tombe à zéro sous les yeux du visiteur.
  const DEPART = 30;
  const [taux, setTaux] = React.useState(0);

  React.useEffect(() => {
    if (sansMouvement) return;
    if (!vu) {
      setTaux(DEPART);
      return;
    }
    const debut = performance.now();
    const duree = 1500;
    let image = 0;
    const pas = (t: number) => {
      const p = Math.min(1, (t - debut) / duree);
      // Ralentit en arrivant : les derniers points se comptent un à un.
      setTaux(Math.round(DEPART * Math.pow(1 - p, 3)));
      if (p < 1) image = requestAnimationFrame(pas);
    };
    image = requestAnimationFrame(pas);
    // Filet : si le navigateur ne dessine pas la page (onglet en arrière-plan),
    // le décompte ne tourne pas — et « 30 % » ne doit JAMAIS rester affiché à
    // la place de zéro.
    const filet = window.setTimeout(() => setTaux(0), duree + 600);
    return () => {
      cancelAnimationFrame(image);
      window.clearTimeout(filet);
    };
  }, [vu, sansMouvement]);

  return (
    <section className="drs-section drs-tableau">
      <div className="drs-shell drs-tableau-grille">
        <div>
          <span className="drs-zero" ref={ref} data-vu={vu && taux === 0} data-no-translate aria-hidden>
            {taux}
            <small>%</small>
            <svg viewBox="0 0 300 30" fill="none" preserveAspectRatio="none">
              <path d="M4 20C60 6 120 26 178 12s86 2 118 6" stroke="currentColor" strokeWidth="7" strokeLinecap="round" />
            </svg>
          </span>
          <h2 className="drs-h2" style={{ marginTop: "2.2rem" }}>
            Ce que vous vendez vous revient.
          </h2>
          <p className="drs-chapeau" style={{ marginTop: "1rem" }}>
            Vous payez la plateforme pour la capacité dont vous avez besoin. AI Darasa ne prélève aucune
            commission sur les nouvelles ventes de vos formations.
          </p>
          <p className="drs-note" style={{ marginTop: "1.2rem" }}>
            Les frais de traitement Stripe restent applicables.
            <br />
            L’utilisation de vos fournisseurs d’IA est facturée séparément par ceux-ci.
          </p>
        </div>

        <ul className="drs-tableau-points">
          {POINTS_ACTIVITE.map((p, i) => (
            <li key={p.titre}>
              <Revele delai={i * 120} effet="droite" className="drs-tableau-point">
                <span aria-hidden>
                  <p.icone size={22} strokeWidth={1.8} />
                </span>
                <div>
                  <h3 className="drs-h3">{p.titre}</h3>
                  <p>{p.texte}</p>
                </div>
              </Revele>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// ── Avis ─────────────────────────────────────────────────────────────────

/**
 * Sur combien de colonnes ranger les avis.
 *
 * Trois de front tant que la dernière ligne n'est pas réduite à une seule
 * fiche ; sinon deux. Quatre avis donnent ainsi deux lignes de deux, et non
 * trois fiches suivies d'une quatrième toute seule.
 */
function colonnesAvis(n: number): 1 | 2 | 3 {
  if (n <= 2) return n <= 1 ? 1 : 2;
  return n % 3 === 1 ? 2 : 3;
}

export function AvisFormateurs({ avis }: { avis: NonNullable<HomepageSettings["avis"]> }) {
  if (!avis.length) return null;
  return (
    <section className="drs-section">
      <div className="drs-shell">
        <Revele>
          <div className="drs-section-tete">
            <h2 className="drs-h2">Ils enseignent avec AI Darasa.</h2>
          </div>
        </Revele>
        <div className="drs-avis" data-colonnes={colonnesAvis(avis.length)}>
          {avis.map((a, i) => {
            const note = Math.max(1, Math.min(5, Math.round(a.note ?? 5)));
            return (
              <Revele key={`${a.nom}-${i}`} delai={(i % 2) * 130} effet="grandit">
                <figure>
                  <div className="drs-avis-etoiles" role="img" aria-label={`Note : ${note} sur 5`}>
                    {Array.from({ length: 5 }, (_, e) => (
                      <Star key={e} size={18} aria-hidden data-pleine={e < note} />
                    ))}
                  </div>
                  {/* Saisi par le Super Admin : l'avis reste dans sa langue. Ses
                      guillemets tapés à la main sont retirés, la mise en page en pose. */}
                  <blockquote data-no-translate>{a.texte.trim().replace(/^["«“\s]+|["»”\s]+$/g, "")}</blockquote>
                  <figcaption data-no-translate>
                    <span className="drs-avis-initiales" aria-hidden>
                      {a.nom
                        .trim()
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((m) => m.charAt(0).toUpperCase())
                        .join("")}
                    </span>
                    <span>
                      <b>{a.nom.trim()}</b>
                      {a.role?.trim()}
                    </span>
                  </figcaption>
                </figure>
              </Revele>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// ── Offres ───────────────────────────────────────────────────────────────

function montant(valeur: number, devise: Devise) {
  return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: devise === "XOF" ? 0 : 2 }).format(valeur);
}

export function Offres() {
  const [catalogue, setCatalogue] = React.useState<Catalogue>(CATALOGUE_DEFAUT);
  const [annuel, setAnnuel] = React.useState(false);
  const [devise, setDevise] = React.useState<Devise>("EUR");

  React.useEffect(() => {
    let vivant = true;
    fetchCatalogue()
      .then((c) => {
        if (vivant) setCatalogue(c);
      })
      .catch(() => {});
    return () => {
      vivant = false;
    };
  }, []);

  return (
    <section id="tarifs" className="drs-section drs-section--blanche">
      <div className="drs-shell">
        <div className="drs-section-tete drs-section-tete--deux">
          <div>
            <h2 className="drs-h2">Une formule par taille d&apos;académie.</h2>
            <p className="drs-chapeau" style={{ marginTop: "1rem" }}>
              Un abonnement pour votre académie. Aucune commission AI Darasa sur vos nouvelles ventes de
              formations.
            </p>
          </div>
          <div className="drs-offres-reglages">
            <div className="drs-bascule" role="group" aria-label="Période de facturation">
              <button type="button" aria-pressed={!annuel} onClick={() => setAnnuel(false)}>
                {catalogue.textes.mensuel}
              </button>
              <button type="button" aria-pressed={annuel} onClick={() => setAnnuel(true)}>
                {catalogue.textes.annuel}
              </button>
            </div>
            <label className="drs-devise">
              <Globe2 size={16} aria-hidden />
              <select aria-label="Devise des tarifs" value={devise} onChange={(e) => setDevise(e.target.value as Devise)}>
                {(Object.keys(DEVISES) as Devise[]).map((d) => (
                  <option key={d} value={d}>
                    {d} {DEVISES[d].symbole}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="drs-offres">
          {catalogue.plans.map((p, i) => {
            const total = annuel ? p.annuel[devise] : p.mensuel[devise];
            return (
              <Revele key={p.id} delai={i * 110} className="drs-revele--etire">
              <article className={`drs-offre ${p.vedette ? "drs-offre--vedette" : ""}`}>
                {p.vedette && <span className="drs-offre-badge">{catalogue.textes.vedette}</span>}
                <h3 className="drs-h3">{p.nom}</h3>
                <p className="drs-offre-accroche">{p.accroche}</p>
                <div className="drs-offre-prix">
                  <strong data-no-translate>{montant(total, devise)}</strong>
                  <span>
                    <span data-no-translate>{DEVISES[devise].symbole}</span>
                    <small>/{annuel ? "an" : "mois"}</small>
                  </span>
                </div>
                <p className="drs-offre-facture">{annuel ? "Facturé une fois par an" : "Facturation mensuelle"}</p>
                <Link
                  href={`/register?plan=${encodeURIComponent(p.id)}&period=${annuel ? "yearly" : "monthly"}&currency=${devise}`}
                  className={`drs-btn drs-btn--large ${p.vedette ? "" : "drs-btn--clair"}`}
                >
                  Choisir {p.nom}
                </Link>
                <ul>
                  {p.avantages.map((a, j) => (
                    <li key={`${a}-${j}`}>
                      <Check size={16} strokeWidth={3} aria-hidden />
                      {a}
                    </li>
                  ))}
                </ul>
              </article>
              </Revele>
            );
          })}
        </div>

        {catalogue.lifetime.actif && (
          <div className="drs-licence">
            <div>
              <h3 className="drs-h3">
                {catalogue.lifetime.nom}{" "}
                <span data-no-translate>
                  — {montant(catalogue.lifetime.prix[devise], devise)} {DEVISES[devise].symbole}
                </span>
              </h3>
              <p>{catalogue.lifetime.accroche}</p>
            </div>
            <Link href={`/register?plan=illimite&period=lifetime&currency=${devise}`} className="drs-btn drs-btn--encre">
              Découvrir la licence
            </Link>
          </div>
        )}

        <p className="drs-note" style={{ marginTop: "1.6rem" }}>
          La consommation de vos fournisseurs d’IA et les frais Stripe restent distincts de l’abonnement.{" "}
          <Link href="/tarifs" className="drs-lien">
            Comparer les offres
          </Link>
        </p>
      </div>
    </section>
  );
}

// ── Questions ────────────────────────────────────────────────────────────

const QUESTIONS = [
  {
    q: "À qui s’adresse AI Darasa ?",
    a: "Aux formateurs indépendants, organismes de formation et équipes pédagogiques qui souhaitent créer, publier et gérer leurs formations en ligne dans un espace à leur marque.",
  },
  {
    q: "Dois-je savoir coder pour créer mon académie ?",
    a: "Non. Vous préparez vos cours, personnalisez votre identité et gérez vos étudiants depuis l’interface. L’IA peut vous aider à structurer vos supports, mais vous gardez le contrôle sur le contenu publié.",
  },
  {
    q: "Que comprend mon abonnement ?",
    a: "Votre formule donne accès à la plateforme avec une capacité d’étudiants, de formations et de comptes administrateurs définie. Consultez les avantages de chaque offre. La consommation de vos fournisseurs d’IA, avec vos propres clés, est facturée séparément par ces fournisseurs.",
  },
  {
    q: "AI Darasa prend-elle une commission sur mes formations ?",
    a: "Non, aucune commission AI Darasa n’est prélevée sur les nouvelles commandes de formations. Vous définissez vos prix. Les frais de traitement Stripe restent applicables lorsque vous utilisez le paiement en ligne.",
  },
  {
    q: "Mes étudiants peuvent-ils créer des formations ?",
    a: "Non. Les étudiants disposent d’un espace d’apprentissage : ils suivent leurs cours, répondent aux quiz et consultent leur progression. Pour accéder à une formation payante, leur règlement doit être confirmé.",
  },
  {
    q: "Puis-je utiliser mes documents et ma propre marque ?",
    a: "Oui. Vous pouvez partir de supports PDF, Word ou texte et personnaliser votre espace avec votre logo et vos couleurs. Les exports et les autres fonctionnalités disponibles dépendent de votre formule.",
  },
];

export function Questions() {
  return (
    <section className="drs-section">
      <div className="drs-shell drs-faq">
        <div>
          <h2 className="drs-h2">Les questions qu&apos;on nous pose.</h2>
          <p style={{ marginTop: "1.2rem" }}>
            <Link href="/contact" className="drs-lien">
              Une question sur votre projet ?
            </Link>
          </p>
        </div>
        <div>
          {QUESTIONS.map((f) => (
            <details key={f.q} className="drs-question">
              <summary>
                {f.q}
                <Plus size={20} aria-hidden />
              </summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

// ── Fin de visite ────────────────────────────────────────────────────────

export function FinDeVisite() {
  return (
    <section className="drs-fin drs-quadrille">
      <div className="drs-shell">
        <Revele effet="grandit">
        <div className="drs-diplome">
          <div className="drs-diplome-texte">
            <span className="drs-pastille drs-pastille--peche">
              <Award size={15} aria-hidden />
              Certificat de visite
            </span>
            <h2 className="drs-h2">Vous avez fait le tour. À vous de transmettre.</h2>
            <p className="drs-chapeau">
              Votre première formation peut être en ligne cet après-midi : déposez un document, relisez,
              publiez.
            </p>
            <div className="drs-actions">
              <Link href="/register" className="drs-btn">
                Créer mon académie
              </Link>
              <Link href="/contact" className="drs-btn drs-btn--clair">
                Parlons de mon projet
              </Link>
            </div>
          </div>

          {/* Le sceau : le nom de la marque qui tourne autour de son emblème. */}
          <div className="drs-diplome-sceau" aria-hidden data-no-translate>
            <svg viewBox="0 0 200 200">
              <defs>
                <path id="drs-cercle" d="M100 100m-82 0a82 82 0 1 1 164 0a82 82 0 1 1-164 0" />
              </defs>
              <circle cx="100" cy="100" r="97" fill="none" stroke="#0b1f4b" strokeWidth="2" />
              <circle cx="100" cy="100" r="66" fill="none" stroke="#0b1f4b" strokeWidth="1" strokeDasharray="2 5" />
              <text fill="#0b1f4b" fontSize="15.5" fontWeight="700" letterSpacing="3.4" style={{ fontFamily: "var(--drs-titre)" }}>
                <textPath href="#drs-cercle">AI DARASA ✦ INTELLIGENT LEARNING PLATFORM ✦</textPath>
              </text>
            </svg>
            <span>
              <Embleme />
            </span>
          </div>
        </div>
        </Revele>
      </div>
    </section>
  );
}
