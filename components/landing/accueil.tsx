"use client";

import * as React from "react";
import Link from "next/link";
import { motion, useReducedMotion, useScroll, useSpring } from "framer-motion";
import {
  AudioLines,
  Award,
  Check,
  FileText,
  Globe2,
  LayoutDashboard,
  ListChecks,
  Plus,
  Presentation,
  ShieldCheck,
  Users,
} from "lucide-react";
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
// Le mouvement est réservé à deux choses : l'entrée du héros, une fois, et la
// réponse à un geste (onglet, quiz, couleur, question). Rien ne s'anime tout
// seul au défilement, sauf le trait de craie sous le « 0 % ».
// ============================================================

/** La visite avance : la barre du haut le dit, comme dans un cours. */
export function ProgressionVisite() {
  const { scrollYProgress } = useScroll();
  const echelle = useSpring(scrollYProgress, { stiffness: 140, damping: 28, mass: 0.3 });
  return <motion.div className="ad-progression" style={{ scaleX: echelle }} aria-hidden />;
}

// ── Héros ────────────────────────────────────────────────────────────────

export function Heros() {
  return (
    <section className="ad-heros">
      <div className="ad-shell ad-heros-grille">
        <div className="ad-heros-texte ad-entree">
          <h1 className="ad-h1">Vos documents deviennent des formations que l&apos;on termine.</h1>
          <p className="ad-chapeau">
            Déposez un PDF, un support de cours ou quelques notes. AI Darasa en tire le plan, rédige
            les leçons, prépare les quiz et la voix off. Vous relisez, vous corrigez, vous publiez
            sous votre marque.
          </p>
          <div className="ad-actions">
            <Link href="/register" className="ad-btn">
              Créer mon académie
            </Link>
            <Link href="/formations" className="ad-btn ad-btn--clair">
              Voir les formations
            </Link>
          </div>
          <ul className="ad-heros-preuves">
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

        <div className="ad-entree-demo">
          <Demonstration />
        </div>
      </div>
    </section>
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
    <div className="ad-demo">
      <div className="ad-demo-cadre">
        <div className="ad-demo-onglets" role="tablist" aria-label="Démonstration en trois temps">
          {ETAPES.map((nom, i) => (
            <button
              key={nom}
              type="button"
              role="tab"
              id={`ad-onglet-${i}`}
              aria-selected={etape === i}
              aria-controls="ad-scene"
              className="ad-demo-onglet"
              data-fait={i < etape || (i === 2 && reussi)}
              data-minuteur={auto && !sansMouvement && etape === i && i < DUREES.length}
              style={{ "--ad-duree": `${DUREES[i] ?? 0}ms` } as React.CSSProperties}
              onClick={() => choisir(i)}
            >
              <i aria-hidden>{i < etape || (i === 2 && reussi) ? <Check size={14} strokeWidth={3} /> : i + 1}</i>
              {nom}
              <span className="ad-demo-jauge" aria-hidden />
            </button>
          ))}
        </div>

        {/* `key` : changer de scène relance ses animations d'entrée. */}
        <div className="ad-demo-scene" id="ad-scene" role="tabpanel" aria-labelledby={`ad-onglet-${etape}`} key={etape}>
          {etape === 0 && (
            <>
              <div className="ad-feuille">
                <div className="ad-feuille-nom">
                  <FileText size={16} aria-hidden />
                  <span data-no-translate>Securite-piste.pdf</span>
                </div>
                {[92, 100, 78, 96, 64, 100, 88, 54].map((largeur, i) => (
                  <div
                    key={i}
                    className="ad-ligne"
                    data-cle={i === 1 || i === 4 || i === 6}
                    style={{ width: `${largeur}%`, "--i": i === 1 ? 0 : i === 4 ? 1 : 2 } as React.CSSProperties}
                  />
                ))}
              </div>
              <div className="ad-releve">
                {["12 pages lues", "4 notions clés repérées", "2 QCM retrouvés"].map((t, i) => (
                  <span key={t} className="ad-pastille" style={{ "--i": i } as React.CSSProperties}>
                    {t}
                  </span>
                ))}
              </div>
            </>
          )}

          {etape === 1 && (
            <>
              <div className="ad-plan-titre">
                <strong>Sécurité sur piste</strong>
                <span className="ad-note">3 modules, 9 leçons</span>
              </div>
              {MODULES.map((m, i) => (
                <div key={m.titre} className="ad-module" style={{ "--i": i } as React.CSSProperties}>
                  <span className="ad-module-rang">{i + 1}</span>
                  <span>
                    <b>{m.titre}</b>
                    <small>{m.detail}</small>
                  </span>
                  <span className="ad-module-outils" aria-hidden>
                    <AudioLines size={17} />
                    <Presentation size={17} />
                    <ListChecks size={17} />
                  </span>
                </div>
              ))}
              <div className="ad-voix">
                <AudioLines size={18} aria-hidden />
                <span>Voix off prête</span>
                <span className="ad-onde" aria-hidden>
                  {Array.from({ length: 22 }, (_, i) => (
                    <i key={i} style={{ "--i": (i * 7) % 11 } as React.CSSProperties} />
                  ))}
                </span>
              </div>
            </>
          )}

          {etape === 2 && (
            <>
              <p className="ad-quiz-question" style={{ maxWidth: reussi ? "calc(100% - 104px)" : undefined }}>
                Avant d&apos;approcher un avion à l&apos;arrêt, que vérifiez-vous en premier ?
              </p>
              <div className="ad-quiz-choix">
                {CHOIX.map((choix, i) => (
                  <button
                    key={choix}
                    type="button"
                    className="ad-choix"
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
                  <p className="ad-quiz-retour" key={reponse}>
                    {reussi
                      ? "Exact. Tant que ces feux clignotent, les moteurs peuvent tourner : on n'approche pas. C'est ce que vivront vos apprenants."
                      : "Pas tout à fait. Regardez d'abord les feux anticollision : allumés, ils signalent des moteurs en marche. Essayez encore."}
                  </p>
                )}
              </div>
              {reussi && (
                <>
                  <div className="ad-tampon" aria-hidden>
                    <span>
                      <Check size={22} strokeWidth={3} />
                      Leçon validée
                    </span>
                  </div>
                  <div className="ad-confettis" aria-hidden>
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
        <div className="ad-demo-invite" aria-hidden>
          <svg viewBox="0 0 44 40" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 36C8 22 18 12 36 8" />
            <path d="M27 4l10 4-5 9" />
          </svg>
          <span className="ad-stylo">à vous de répondre</span>
        </div>
      )}
    </div>
  );
}

// ── Le programme ─────────────────────────────────────────────────────────

const PROGRAMME = [
  {
    titre: "Le plan sort de vos documents",
    texte:
      "PDF, Word, page web, vidéo ou simples notes : vous combinez vos sources, l'IA en tire modules et leçons. Vos consignes passent avant tout, du nombre de modules au ton employé.",
    points: ["PDF, Word, adresse web, vidéo, texte libre", "Vos instructions priment sur l'IA", "Un plan que vous réordonnez à la main"],
  },
  {
    titre: "Chaque leçon arrive rédigée",
    texte:
      "Texte, exemples, exercice pratique et illustration. Tout se corrige dans un éditeur par blocs : vous réécrivez une phrase, ou vous faites refaire un passage par l'IA sans toucher au reste.",
    points: ["Éditeur par blocs", "Un seul bloc refait à la demande", "Images et vidéos placées au bon endroit"],
  },
  {
    titre: "La voix off et le diaporama suivent",
    texte:
      "Chaque leçon peut être lue à voix haute et résumée en diaporama commenté, dans la langue de vos apprenants.",
    points: ["Voix naturelles incluses", "Sous-titres synchronisés", "Diaporama commenté en un clic"],
  },
  {
    titre: "Les quiz vérifient ce qui a été compris",
    texte:
      "Des questions à choix multiples closent chaque leçon. Si vos supports contiennent déjà des QCM, ils sont repris tels quels, à leur place dans le cours.",
    points: ["Correction et explication immédiates", "QCM de vos supports repris", "Réponses à vérifier signalées"],
  },
  {
    titre: "Vos apprenants repartent avec un certificat",
    texte:
      "À la fin du parcours, le certificat PDF est délivré à votre nom et à vos couleurs. Vous suivez la progression de chacun, leçon par leçon.",
    points: ["Certificat PDF à votre logo", "Suivi de chaque apprenant", "Exports SCORM et HTML"],
  },
  {
    titre: "Vous encaissez, sans commission",
    texte:
      "Formations gratuites ou payantes, règlement en ligne ou déclaré par l'apprenant : vous validez les inscriptions, et vos ventes vous reviennent en entier.",
    points: ["Paiement en ligne par Stripe", "Inscriptions validées par vous", "Aucune commission AI Darasa"],
  },
];

export function Programme() {
  return (
    <section id="fonctions" className="ad-section ad-section--blanche">
      <div className="ad-shell">
        <div className="ad-section-tete ad-section-tete--deux">
          <h2 className="ad-h2">Le programme, de votre document au certificat.</h2>
          <p className="ad-chapeau">
            Six étapes, dans l&apos;ordre où vous les vivrez. Ouvrez celles qui vous intéressent.
          </p>
        </div>

        <div className="ad-programme">
          {PROGRAMME.map((chapitre, i) => (
            <details key={chapitre.titre} className="ad-chapitre" name="ad-programme" open={i === 0}>
              <summary>
                <span className="ad-chapitre-rang" aria-hidden>
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="ad-chapitre-titre">{chapitre.titre}</span>
                <span className="ad-chapitre-signe" aria-hidden>
                  <Plus size={20} />
                </span>
              </summary>
              <div className="ad-chapitre-corps">
                <p>{chapitre.texte}</p>
                <ul className="ad-chapitre-points">
                  {chapitre.points.map((point) => (
                    <li key={point}>
                      <Check size={16} strokeWidth={3} aria-hidden />
                      {point}
                    </li>
                  ))}
                </ul>
              </div>
            </details>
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

  return (
    <section id="experience" className="ad-section">
      <div className="ad-shell ad-marque-jeu">
        <div>
          <h2 className="ad-h2">Votre académie porte votre nom, pas le nôtre.</h2>
          <p className="ad-chapeau" style={{ marginTop: "1rem" }}>
            Logo, couleurs, certificat : vos apprenants ne voient que votre marque. Essayez avec la
            vôtre.
          </p>

          <div style={{ marginTop: "1.8rem", maxWidth: "24rem" }}>
            <label className="ad-libelle" htmlFor="ad-nom-academie">
              Le nom de votre académie
            </label>
            <input
              id="ad-nom-academie"
              className="ad-champ"
              value={nom}
              maxLength={40}
              autoComplete="off"
              onChange={(e) => setNom(e.target.value)}
            />
          </div>

          <div style={{ marginTop: "1.4rem" }}>
            <span className="ad-libelle" id="ad-nuancier">
              Sa couleur
            </span>
            <div className="ad-nuancier" role="group" aria-labelledby="ad-nuancier">
              {NUANCES.map((n) => (
                <button
                  key={n.valeur}
                  type="button"
                  className="ad-nuance"
                  aria-label={n.nom}
                  title={n.nom}
                  aria-pressed={couleur === n.valeur}
                  style={{ "--c": n.valeur } as React.CSSProperties}
                  onClick={() => setCouleur(n.valeur)}
                />
              ))}
            </div>
          </div>
        </div>

        {/* L'aperçu reprend ce que l'apprenant verra : la barre du lecteur, une
            leçon en cours, le certificat. Il suit les deux réglages. */}
        <div className="ad-apercu" style={{ "--marque": couleur } as React.CSSProperties} aria-live="polite">
          <div className="ad-apercu-barre">
            <span className="ad-apercu-logo" aria-hidden data-no-translate>
              {affiche.charAt(0).toUpperCase()}
            </span>
            <b data-no-translate>{affiche}</b>
          </div>
          <div className="ad-apercu-corps">
            <div className="ad-apercu-lecon">
              <span className="ad-note">Leçon 3 sur 5</span>
              <div className="ad-h3" style={{ marginTop: "0.2rem" }}>
                Zones de danger et moteurs
              </div>
              <div className="ad-apercu-jauge" aria-hidden>
                <i />
              </div>
            </div>
            <div className="ad-apercu-diplome">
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
  const ref = React.useRef<HTMLSpanElement>(null);
  const [vu, setVu] = React.useState(false);

  React.useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVu(true);
      return;
    }
    const obs = new IntersectionObserver(
      ([entree]) => {
        if (entree.isIntersecting) {
          setVu(true);
          obs.disconnect();
        }
      },
      { threshold: 0.6 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <section className="ad-section ad-tableau">
      <div className="ad-shell ad-tableau-grille">
        <div>
          <span className="ad-zero" ref={ref} data-vu={vu} data-no-translate aria-hidden>
            0<small>%</small>
            <svg viewBox="0 0 300 30" fill="none" preserveAspectRatio="none">
              <path d="M4 20C60 6 120 26 178 12s86 2 118 6" stroke="currentColor" strokeWidth="7" strokeLinecap="round" />
            </svg>
          </span>
          <h2 className="ad-h2" style={{ marginTop: "2.2rem" }}>
            Ce que vous vendez vous revient.
          </h2>
          <p className="ad-chapeau" style={{ marginTop: "1rem" }}>
            Vous payez la plateforme pour la capacité dont vous avez besoin. AI Darasa ne prélève aucune
            commission sur les nouvelles ventes de vos formations.
          </p>
          <p className="ad-note" style={{ marginTop: "1.2rem" }}>
            Les frais de traitement Stripe restent applicables.
            <br />
            L’utilisation de vos fournisseurs d’IA est facturée séparément par ceux-ci.
          </p>
        </div>

        <ul className="ad-tableau-points">
          {POINTS_ACTIVITE.map((p) => (
            <li key={p.titre}>
              <span aria-hidden>
                <p.icone size={22} strokeWidth={1.8} />
              </span>
              <div>
                <h3 className="ad-h3">{p.titre}</h3>
                <p>{p.texte}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// ── Avis ─────────────────────────────────────────────────────────────────

export function AvisFormateurs({ avis }: { avis: NonNullable<HomepageSettings["avis"]> }) {
  if (!avis.length) return null;
  return (
    <section className="ad-section">
      <div className="ad-shell">
        <div className="ad-section-tete">
          <h2 className="ad-h2">Ils enseignent avec AI Darasa.</h2>
        </div>
        {/* Les avis sont saisis par le Super Admin : ils restent dans leur langue. */}
        <div className="ad-avis" data-no-translate>
          {avis.map((a, i) => (
            <figure key={`${a.nom}-${i}`}>
              <blockquote>{a.texte}</blockquote>
              <figcaption>
                <b>{a.nom}</b>
                {a.role}
              </figcaption>
            </figure>
          ))}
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
    <section id="tarifs" className="ad-section ad-section--blanche">
      <div className="ad-shell">
        <div className="ad-section-tete ad-section-tete--deux">
          <div>
            <h2 className="ad-h2">Une formule par taille d&apos;académie.</h2>
            <p className="ad-chapeau" style={{ marginTop: "1rem" }}>
              Un abonnement pour votre académie. Aucune commission AI Darasa sur vos nouvelles ventes de
              formations.
            </p>
          </div>
          <div className="ad-offres-reglages">
            <div className="ad-bascule" role="group" aria-label="Période de facturation">
              <button type="button" aria-pressed={!annuel} onClick={() => setAnnuel(false)}>
                {catalogue.textes.mensuel}
              </button>
              <button type="button" aria-pressed={annuel} onClick={() => setAnnuel(true)}>
                {catalogue.textes.annuel}
              </button>
            </div>
            <label className="ad-devise">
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

        <div className="ad-offres">
          {catalogue.plans.map((p) => {
            const total = annuel ? p.annuel[devise] : p.mensuel[devise];
            return (
              <article key={p.id} className={`ad-offre ${p.vedette ? "ad-offre--vedette" : ""}`}>
                {p.vedette && <span className="ad-offre-badge">{catalogue.textes.vedette}</span>}
                <h3 className="ad-h3">{p.nom}</h3>
                <p className="ad-offre-accroche">{p.accroche}</p>
                <div className="ad-offre-prix">
                  <strong data-no-translate>{montant(total, devise)}</strong>
                  <span>
                    <span data-no-translate>{DEVISES[devise].symbole}</span>
                    <small>/{annuel ? "an" : "mois"}</small>
                  </span>
                </div>
                <p className="ad-offre-facture">{annuel ? "Facturé une fois par an" : "Facturation mensuelle"}</p>
                <Link
                  href={`/register?plan=${encodeURIComponent(p.id)}&period=${annuel ? "yearly" : "monthly"}&currency=${devise}`}
                  className={`ad-btn ad-btn--large ${p.vedette ? "" : "ad-btn--clair"}`}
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
            );
          })}
        </div>

        {catalogue.lifetime.actif && (
          <div className="ad-licence">
            <div>
              <h3 className="ad-h3">
                {catalogue.lifetime.nom}{" "}
                <span data-no-translate>
                  — {montant(catalogue.lifetime.prix[devise], devise)} {DEVISES[devise].symbole}
                </span>
              </h3>
              <p>{catalogue.lifetime.accroche}</p>
            </div>
            <Link href={`/register?plan=illimite&period=lifetime&currency=${devise}`} className="ad-btn ad-btn--encre">
              Découvrir la licence
            </Link>
          </div>
        )}

        <p className="ad-note" style={{ marginTop: "1.6rem" }}>
          La consommation de vos fournisseurs d’IA et les frais Stripe restent distincts de l’abonnement.{" "}
          <Link href="/tarifs" className="ad-lien">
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
    <section className="ad-section">
      <div className="ad-shell ad-faq">
        <div>
          <h2 className="ad-h2">Les questions qu&apos;on nous pose.</h2>
          <p style={{ marginTop: "1.2rem" }}>
            <Link href="/contact" className="ad-lien">
              Une question sur votre projet ?
            </Link>
          </p>
        </div>
        <div>
          {QUESTIONS.map((f) => (
            <details key={f.q} className="ad-question">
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
    <section className="ad-fin ad-quadrille">
      <div className="ad-shell">
        <div className="ad-diplome">
          <div className="ad-diplome-texte">
            <span className="ad-pastille ad-pastille--peche">
              <Award size={15} aria-hidden />
              Certificat de visite
            </span>
            <h2 className="ad-h2">Vous avez fait le tour. À vous de transmettre.</h2>
            <p className="ad-chapeau">
              Votre première formation peut être en ligne cet après-midi : déposez un document, relisez,
              publiez.
            </p>
            <div className="ad-actions">
              <Link href="/register" className="ad-btn">
                Créer mon académie
              </Link>
              <Link href="/contact" className="ad-btn ad-btn--clair">
                Parlons de mon projet
              </Link>
            </div>
          </div>

          {/* Le sceau : le nom de la marque qui tourne autour de son emblème. */}
          <div className="ad-diplome-sceau" aria-hidden data-no-translate>
            <svg viewBox="0 0 200 200">
              <defs>
                <path id="ad-cercle" d="M100 100m-82 0a82 82 0 1 1 164 0a82 82 0 1 1-164 0" />
              </defs>
              <circle cx="100" cy="100" r="97" fill="none" stroke="#0b1f4b" strokeWidth="2" />
              <circle cx="100" cy="100" r="66" fill="none" stroke="#0b1f4b" strokeWidth="1" strokeDasharray="2 5" />
              <text fill="#0b1f4b" fontSize="15.5" fontWeight="700" letterSpacing="3.4" style={{ fontFamily: "var(--ad-titre)" }}>
                <textPath href="#ad-cercle">AI DARASA ✦ INTELLIGENT LEARNING PLATFORM ✦</textPath>
              </text>
            </svg>
            <span>
              <Embleme />
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
