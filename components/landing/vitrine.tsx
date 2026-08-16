"use client";

import * as React from "react";
import { motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import { Award, Check, FileText, Mic2, Sparkles } from "lucide-react";
import { ImageCharte, type EstompeImage, type FiltreImage } from "./image-charte";
import { Reveal, TitreRevele } from "./primitives";
import { cn } from "@/lib/utils";

// ============================================================
// Vitrine : trois grands visuels révélés au défilement.
//
// Le parti pris mérite d'être dit, parce qu'il se discute : les visuels
// sont DESSINÉS, pas photographiés. Trois raisons.
//
//   1. Une photo de banque d'images — l'équipe souriante autour d'un
//      portable — ne montre rien du produit et se reconnaît au premier
//      coup d'œil. Elle fait baisser la confiance, pas monter.
//   2. Une capture d'écran vieillit à la première évolution de
//      l'interface, et personne ne pense à la refaire.
//   3. Celles-ci pèsent zéro octet : rien à télécharger, rien qui
//      décale la mise en page, et elles restent nettes sur un écran
//      Retina comme sur un vidéoprojecteur.
//
// Le Super Admin peut malgré tout poser SES images : chaque panneau
// accepte une URL, et l'image remplace alors le visuel dessiné. C'est
// prévu pour le jour où il y aura de vraies photos de formation à
// montrer — pas pour du décor.
//
// L'animation est pilotée par le défilement, pas par une minuterie :
// chaque visuel se déplace à contre-sens de la page (parallaxe), ce qui
// crée la profondeur, et n'apparaît qu'en entrant dans le cadre. Tout
// est neutralisé si le système demande moins d'animation.
// ============================================================

interface Panneau {
  cle: string;
  eyebrow: string;
  titre: string;
  texte: string;
  points: string[];
  icone: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  /**
   * Maquette dessinée du panneau. C'est un COMPOSANT, à monter en JSX —
   * certains de ces visuels ont leurs propres hooks, et les appeler comme
   * de simples fonctions les mêlerait à ceux de l'appelant.
   */
  visuel: React.ComponentType<{ accent: string }>;
}

// ------------------------------------------------------------
// Photos déposées dans le dépôt.
//
// Trois manières de fournir un visuel, dans cet ordre de priorité :
//
//   1. l'URL renseignée par le Super Admin (import depuis l'écran de
//      réglage) — elle l'emporte toujours, c'est le geste le plus récent ;
//   2. un fichier posé dans `public/vitrine/` sous le nom attendu ;
//   3. à défaut, le visuel dessiné.
//
// La deuxième voie existe pour le cas de figure « je commite mes photos
// avec le code ». Aucun réglage à faire : le fichier est là, il s'affiche.
//
// L'extension n'a pas à être devinée par l'utilisateur : on essaie les
// quatre courantes dans l'ordre, et la première qui se charge gagne. Le
// test se fait sur un objet Image détaché — un `<img>` dont la source
// échoue afficherait l'icône de vignette cassée le temps de l'essai.
// ------------------------------------------------------------

const EXTENSIONS = ["jpg", "webp", "png", "jpeg"] as const;

function useImageDeposee(base: string): string | null {
  const [trouvee, setTrouvee] = React.useState<string | null>(null);

  React.useEffect(() => {
    let vivant = true;

    const essayer = (i: number) => {
      if (!vivant || i >= EXTENSIONS.length) return;
      const url = `/vitrine/${base}.${EXTENSIONS[i]}`;
      const sonde = new Image();
      sonde.onload = () => {
        if (vivant) setTrouvee(url);
      };
      sonde.onerror = () => essayer(i + 1);
      sonde.src = url;
    };

    essayer(0);
    return () => {
      vivant = false;
    };
  }, [base]);

  return trouvee;
}

const PANNEAUX: Panneau[] = [
  {
    cle: "document",
    eyebrow: "Étape 1",
    titre: "Vos documents deviennent un programme",
    texte:
      "Déposez un PDF, un support de cours, une note interne. La plateforme en tire un plan structuré : modules, leçons, objectifs pédagogiques — que vous gardez la main de corriger.",
    points: ["PDF, Word, texte brut", "Plan modifiable ligne à ligne", "Vos propres clés d'IA"],
    icone: FileText,
    visuel: VisuelDocument,
  },
  {
    cle: "voix",
    eyebrow: "Étape 2",
    titre: "Chaque leçon prend la parole",
    texte:
      "La voix off est générée pour toutes vos leçons, dans la langue de vos apprenants. Les quiz s'écrivent en même temps, à partir du contenu réel du cours.",
    points: ["Voix neurales naturelles", "Français, anglais, espagnol, portugais, arabe", "Quiz générés depuis la leçon"],
    icone: Mic2,
    visuel: VisuelVoix,
  },
  {
    cle: "certificat",
    eyebrow: "Étape 3",
    titre: "Vos apprenants repartent avec une preuve",
    texte:
      "Progression suivie leçon par leçon, attestation PDF à votre marque au bout du parcours, exports SCORM et HTML pour les plateformes de vos clients.",
    points: ["Certificat à votre logo", "Suivi de progression détaillé", "Exports PDF, HTML et SCORM"],
    icone: Award,
    visuel: VisuelCertificat,
  },
];

export function Vitrine({
  accent,
  images = [],
  entieres = [],
  filtre = "nuit",
  estompe = "halo",
}: {
  accent: string;
  /** URLs facultatives, une par panneau — elles remplacent le visuel dessiné. */
  images?: (string | undefined)[];
  /** Par panneau : montrer l'image entière au lieu de la recadrer. */
  entieres?: (boolean | undefined)[];
  /** Traitement appliqué aux images importées, pour qu'elles épousent la charte. */
  filtre?: FiltreImage;
  /** Dégradé d'effacement du contour des images. */
  estompe?: EstompeImage;
}) {
  return (
    // La lueur d'ambiance est enfermée dans son propre calque plutôt que
    // contenue par un `overflow-hidden` posé sur la section : ce calque
    // n'est l'ancêtre de personne, et rien de ce qui mesure les panneaux
    // n'a donc à le traverser.
    <section id="vitrine" className="relative bg-black py-24 sm:py-32">
      {/* Lueur d'ambiance, très diffuse : elle empêche la section de
          paraître un simple trou noir entre deux blocs colorés. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="absolute left-1/2 top-1/3 h-[38rem] w-[38rem] -translate-x-1/2 rounded-full opacity-[0.14]"
          style={{ background: `radial-gradient(circle, ${accent}, transparent 68%)`, filter: "blur(120px)" }}
        />
      </div>

      <div className="relative mx-auto max-w-7xl px-6">
        <div className="mx-auto max-w-2xl text-center">
          <Reveal>
            <span
              className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.04] px-4 py-1.5 text-[12px] font-medium text-white/70"
            >
              <Sparkles className="h-3.5 w-3.5" style={{ color: accent }} />
              De la page blanche au certificat
            </span>
          </Reveal>

          <TitreRevele
            // Titre de SECTION, pas titre de page : l'accueil portait deux
            // `h1`, celui du héros et celui-ci. Un moteur en attend un seul —
            // c'est lui qui dit de quoi parle la page. Deux, et il choisit.
            as="h2"
            texte="Trois étapes, et la formation existe."
            className="mt-6 text-balance text-[2rem] font-semibold leading-[1.1] tracking-[-0.03em] text-white sm:text-[2.75rem]"
          />

          <Reveal delay={0.2}>
            <p className="mt-5 text-pretty text-base leading-relaxed text-white/55">
              Ce que fait la plateforme entre le document que vous déposez et l&apos;attestation
              que reçoit votre apprenant.
            </p>
          </Reveal>
        </div>

        <div className="mt-20 space-y-24 sm:mt-24 sm:space-y-32">
          {PANNEAUX.map((p, i) => (
            <PanneauVitrine
              key={p.cle}
              panneau={p}
              accent={accent}
              image={images[i]}
              entiere={entieres[i] ?? false}
              filtre={filtre}
              estompe={estompe}
              inverse={i % 2 === 1}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

// ------------------------------------------------------------
// Progression d'un élément à travers la fenêtre : 0 quand son haut
// touche le bas de l'écran, 1 quand son bas quitte le haut.
//
// La mesure est prise image par image tant que le bloc est à l'écran,
// et pas du tout le reste du temps.
//
// Écrit à la main plutôt qu'avec le `useScroll({ target })` de
// framer-motion, pour une raison de lisibilité du raisonnement : ce
// dernier doit deviner PAR RAPPORT À QUOI mesurer, en remontant les
// ancêtres à la recherche d'un conteneur défilant. Un `overflow: hidden`
// posé plus haut — par exemple pour contenir une lueur d'ambiance —
// suffit à lui faire choisir un conteneur qui ne défile jamais, et
// l'animation ne démarre alors tout simplement pas. Rien ne casse, rien
// ne s'affiche dans la console : c'est le pire genre de piège.
//
// Ici, aucune devinette : on lit la position du bloc dans la fenêtre,
// ce qui est exactement la question posée. Un observateur d'intersection
// répond à l'autre — « est-il à l'écran ? » — et la boucle s'arrête net
// dès qu'il sort. Coût réel : une lecture de rectangle par image pour un
// ou deux blocs, ce que fait n'importe quelle page à défilement animé.
// Rien du tout quand l'onglet est en arrière-plan, le navigateur
// suspendant lui-même les images.
//
// Note pour la relecture : cette animation n'a PAS pu être vérifiée
// automatiquement. L'onglet du navigateur d'inspection est masqué
// (`document.hidden`), et un onglet masqué ne peint aucune image et
// n'émet aucun évènement de défilement — la page défile bien, mais rien
// ne s'anime, quelle que soit l'implémentation. Ce qui a été vérifié,
// c'est le calcul lui-même : la progression relevée aux hauteurs 0,
// 1500, 2200, 2900, 3600 et 4300 donne bien 0 → 1 pour chaque panneau,
// décalés dans l'ordre attendu.
// ------------------------------------------------------------

function useTraversee(cadre: React.RefObject<HTMLElement>) {
  const progression = useMotionValue(0);

  React.useEffect(() => {
    const el = cadre.current;
    if (!el) return;

    let boucle = 0;

    const mesurer = () => {
      const r = el.getBoundingClientRect();
      const hauteurVue = window.innerHeight || 1;
      // 0 quand le haut du bloc touche le bas de l'écran,
      // 1 quand son bas quitte le haut.
      const course = hauteurVue + r.height;
      const parcouru = hauteurVue - r.top;
      progression.set(Math.min(1, Math.max(0, parcouru / course)));
    };

    const tourner = () => {
      mesurer();
      boucle = requestAnimationFrame(tourner);
    };

    mesurer();

    const observateur = new IntersectionObserver(
      ([entree]) => {
        if (entree.isIntersecting && !boucle) {
          boucle = requestAnimationFrame(tourner);
        } else if (!entree.isIntersecting && boucle) {
          cancelAnimationFrame(boucle);
          boucle = 0;
          // Une dernière lecture : sans elle, le bloc garde la pose qu'il
          // avait à l'image précédant sa sortie, et la reprend telle
          // quelle au retour — un saut visible.
          mesurer();
        }
      },
      // Marge généreuse : la boucle démarre avant que le bloc n'entre,
      // donc il est déjà dans la bonne pose quand on le découvre.
      { rootMargin: "200px 0px" }
    );
    observateur.observe(el);

    return () => {
      observateur.disconnect();
      if (boucle) cancelAnimationFrame(boucle);
    };
  }, [cadre, progression]);

  return progression;
}

// ------------------------------------------------------------
// Un panneau : le visuel d'un côté, le texte de l'autre.
// ------------------------------------------------------------

function PanneauVitrine({
  panneau,
  accent,
  image,
  entiere,
  filtre,
  estompe,
  inverse,
}: {
  panneau: Panneau;
  accent: string;
  image?: string;
  entiere: boolean;
  filtre: FiltreImage;
  estompe: EstompeImage;
  inverse: boolean;
}) {
  const sansMouvement = useReducedMotion();
  const cadre = React.useRef<HTMLDivElement>(null);

  // Photo déposée dans `public/vitrine/`, si elle existe. L'URL réglée
  // depuis l'administration reste prioritaire : c'est le geste le plus
  // récent, et le plus facile à défaire.
  const deposee = useImageDeposee(panneau.cle);
  const [echouee, setEchouee] = React.useState(false);
  const visuel = echouee ? null : (image?.trim() || deposee);

  const traversee = useTraversee(cadre);

  // Le visuel remonte plus vite que la page, et penche légèrement en
  // passant : c'est ce décalage qui donne la profondeur, bien plus qu'une
  // ombre portée.
  const y = useTransform(traversee, [0, 1], sansMouvement ? [0, 0] : [70, -70]);
  const rotation = useTransform(traversee, [0, 0.5, 1], sansMouvement ? [0, 0, 0] : [2.2, 0, -2.2]);
  const echelle = useTransform(traversee, [0, 0.5, 1], sansMouvement ? [1, 1, 1] : [0.94, 1, 0.94]);

  const Icone = panneau.icone;
  // Le visuel dessiné est monté COMME UN COMPOSANT, jamais appelé comme une
  // fonction. La nuance a l'air scolastique ; elle a fait planter toute la
  // page d'accueil.
  //
  // `panneau.visuel({ accent })` exécute le corps de la fonction dans le
  // rendu de CE composant-ci : ses hooks — le `useMemo` des barres de l'onde
  // sonore — sont comptés parmi ceux de PanneauVitrine. Tant que le choix
  // entre photo et dessin était figé, cela passait inaperçu. Depuis que la
  // photo est cherchée sur le serveur, le choix bascule EN COURS DE VIE :
  // au premier rendu il n'y a pas de photo, on dessine, un hook de plus ;
  // à la réponse la photo arrive, on ne dessine plus, un hook de moins.
  // React refuse — « Rendered fewer hooks than expected » — et l'erreur
  // remonte jusqu'à la frontière la plus proche, qui emporte la page entière.
  //
  // Écrit en JSX, le dessin devient son propre composant : ses hooks lui
  // appartiennent, et il peut apparaître et disparaître à volonté.
  const Dessin = panneau.visuel;

  return (
    <div
      ref={cadre}
      className={cn(
        "grid items-center gap-10 lg:grid-cols-2 lg:gap-16",
        inverse && "lg:[&>*:first-child]:order-2"
      )}
    >
      {/* ---- Visuel ---- */}
      <motion.div style={{ y, rotate: rotation, scale: echelle }} className="relative">
        {/* Halo derrière le cadre — il détache le visuel du fond noir. */}
        <div
          aria-hidden
          className="pointer-events-none absolute -inset-6 rounded-[2.5rem] opacity-40 blur-3xl"
          style={{ background: `linear-gradient(135deg, ${accent}55, #7c4dff33 60%, transparent)` }}
        />

        {/* Le cadre de verre disparaît quand la photo s'estompe : une
            bordure nette autour d'une image qui se dissout annulerait
            précisément l'effet qu'on cherche. Les maquettes dessinées, elles,
            gardent leur cadre — ce sont des captures, elles ont un bord. */}
        {visuel && estompe !== "aucune" ? (
          <ImageCharte
            src={visuel}
            filtre={filtre}
            estompe={estompe}
            entiere={entiere}
            accent={accent}
            arrondi="rounded-[1.75rem]"
            onErreur={() => setEchouee(true)}
            className="aspect-[4/3] w-full sm:aspect-[16/11]"
          />
        ) : (
          <div className="relative overflow-hidden rounded-3xl border border-white/[0.09] bg-white/[0.025] p-3 shadow-2xl backdrop-blur-sm sm:p-4">
            {visuel ? (
              <ImageCharte
                src={visuel}
                filtre={filtre}
                entiere={entiere}
                accent={accent}
                arrondi="rounded-2xl"
                onErreur={() => setEchouee(true)}
                className="aspect-[4/3] w-full sm:aspect-[16/11]"
              />
            ) : (
              <Dessin accent={accent} />
            )}
          </div>
        )}
      </motion.div>

      {/* ---- Texte ---- */}
      <div className={cn(inverse && "lg:order-1")}>
        <Reveal>
          <span
            className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-white/60"
          >
            <Icone className="h-3.5 w-3.5" style={{ color: accent }} />
            {panneau.eyebrow}
          </span>
        </Reveal>

        <Reveal delay={0.1}>
          <h3 className="mt-5 text-balance text-[1.6rem] font-semibold leading-[1.15] tracking-[-0.02em] text-white sm:text-[2rem]">
            {panneau.titre}
          </h3>
        </Reveal>

        <Reveal delay={0.18}>
          <p className="mt-4 text-pretty text-[15px] leading-relaxed text-white/55">
            {panneau.texte}
          </p>
        </Reveal>

        <Reveal delay={0.26}>
          <ul className="mt-6 space-y-2.5">
            {panneau.points.map((pt) => (
              <li key={pt} className="flex items-start gap-2.5 text-[14px] text-white/70">
                <span
                  className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full"
                  style={{ background: `${accent}22` }}
                >
                  <Check className="h-2.5 w-2.5" style={{ color: accent }} />
                </span>
                {pt}
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
    </div>
  );
}

// ============================================================
// Les trois visuels.
//
// Chacun est une petite maquette du produit, composée en HTML. Aucune
// image n'est chargée : ce sont des rectangles, des dégradés et du texte.
// ============================================================

const CADRE_INTERIEUR =
  "relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-gradient-to-br from-[#0d0d14] to-[#08080c] p-5 sm:aspect-[16/11] sm:p-7";

/** Étape 1 : un document se transforme en plan de cours. */
function VisuelDocument({ accent }: { accent: string }) {
  const lignes = [
    { titre: "Module 1 — Fondamentaux", lecons: 4 },
    { titre: "Module 2 — Mise en pratique", lecons: 6 },
    { titre: "Module 3 — Évaluation", lecons: 3 },
  ];

  return (
    <div className={CADRE_INTERIEUR}>
      <div className="flex h-full items-center gap-4 sm:gap-6">
        {/* Le document déposé */}
        <div className="relative w-[38%] shrink-0">
          <div className="absolute inset-0 translate-x-2 translate-y-2 rounded-lg border border-white/[0.06] bg-white/[0.02]" />
          <div className="relative rounded-lg border border-white/[0.10] bg-white/[0.05] p-3">
            <div className="mb-2.5 flex items-center gap-1.5">
              <FileText className="h-3 w-3 text-white/50" />
              <span className="text-[9px] font-medium text-white/50">support.pdf</span>
            </div>
            <div className="space-y-1.5">
              {[100, 88, 94, 62, 90, 74].map((l, i) => (
                <div
                  key={i}
                  className="h-1 rounded-full bg-white/[0.14]"
                  style={{ width: `${l}%` }}
                />
              ))}
            </div>
          </div>
        </div>

        {/* La flèche de transformation */}
        <div className="flex shrink-0 flex-col items-center gap-1">
          <span
            className="flex h-7 w-7 items-center justify-center rounded-full"
            style={{ background: `${accent}22`, boxShadow: `0 0 24px ${accent}44` }}
          >
            <Sparkles className="h-3.5 w-3.5" style={{ color: accent }} />
          </span>
        </div>

        {/* Le plan généré */}
        <div className="min-w-0 flex-1 space-y-2">
          {lignes.map((l) => (
            <div
              key={l.titre}
              className="rounded-lg border border-white/[0.08] bg-white/[0.04] px-3 py-2"
            >
              <p className="truncate text-[10px] font-medium text-white/80">{l.titre}</p>
              <p className="mt-0.5 text-[9px] text-white/40">{l.lecons} leçons · quiz inclus</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Étape 2 : la voix off et les langues. */
function VisuelVoix({ accent }: { accent: string }) {
  // Hauteurs figées et arrondies : calculées au rendu, elles n'auraient pas
  // donné la même chaîne côté serveur et côté navigateur — c'est exactement
  // ainsi que naissent les erreurs d'hydratation.
  const barres = React.useMemo(
    () =>
      Array.from({ length: 44 }, (_, i) => {
        const enveloppe = Math.sin((i / 43) * Math.PI);
        const detail = 0.5 + 0.5 * Math.sin(i * 1.9);
        return Number((Math.max(0.16, enveloppe * detail) * 100).toFixed(1));
      }),
    []
  );

  const langues = ["FR", "EN", "ES", "PT", "AR"];

  return (
    <div className={CADRE_INTERIEUR}>
      <div className="flex h-full flex-col justify-center gap-5">
        <div className="flex items-center gap-3">
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
            style={{ background: `${accent}22`, boxShadow: `0 0 26px ${accent}33` }}
          >
            <Mic2 className="h-4 w-4" style={{ color: accent }} />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[11px] font-medium text-white/85">
              Leçon 3 — Les gestes qui préviennent
            </p>
            <p className="text-[9.5px] text-white/40">Voix neurale · 4 min 12 s</p>
          </div>
        </div>

        {/* Onde sonore */}
        <div className="flex h-16 items-center gap-[3px]">
          {barres.map((h, i) => (
            <span
              key={i}
              className="flex-1 rounded-full"
              style={{
                height: `${h}%`,
                background:
                  i < barres.length * 0.42
                    ? accent
                    : "rgba(255,255,255,0.16)",
                opacity: i < barres.length * 0.42 ? 0.9 : 1,
              }}
            />
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {langues.map((l, i) => (
            <span
              key={l}
              className={cn(
                "rounded-full px-2.5 py-1 text-[9.5px] font-semibold",
                i === 0 ? "text-black" : "border border-white/[0.10] text-white/55"
              )}
              style={i === 0 ? { background: accent } : undefined}
            >
              {l}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Étape 3 : la progression et le certificat. */
function VisuelCertificat({ accent }: { accent: string }) {
  // Anneau de progression à 100 %, dessiné en SVG : un cercle et un trait.
  const rayon = 30;
  const circonference = 2 * Math.PI * rayon;

  return (
    <div className={CADRE_INTERIEUR}>
      <div className="flex h-full items-center gap-5 sm:gap-7">
        {/* Anneau */}
        <div className="relative shrink-0">
          <svg width="76" height="76" viewBox="0 0 76 76" className="-rotate-90">
            <circle cx="38" cy="38" r={rayon} fill="none" stroke="rgba(255,255,255,0.10)" strokeWidth="5" />
            <circle
              cx="38"
              cy="38"
              r={rayon}
              fill="none"
              stroke={accent}
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={circonference}
              strokeDashoffset={0}
            />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-[13px] font-semibold text-white">
            100%
          </span>
        </div>

        {/* Le certificat */}
        <div className="min-w-0 flex-1">
          <div className="relative overflow-hidden rounded-xl border border-white/[0.10] bg-white/[0.05] p-4">
            <div
              aria-hidden
              className="absolute -right-6 -top-6 h-20 w-20 rounded-full opacity-30 blur-2xl"
              style={{ background: accent }}
            />
            <div className="relative">
              <div className="flex items-center gap-1.5">
                <Award className="h-3 w-3" style={{ color: accent }} />
                <span className="text-[9px] font-semibold uppercase tracking-[0.16em] text-white/50">
                  Attestation
                </span>
              </div>
              <p className="mt-2 text-[12px] font-semibold text-white/90">Amina Diallo</p>
              <p className="mt-0.5 text-[9.5px] text-white/45">
                a suivi l&apos;intégralité de la formation
              </p>
              <div className="mt-2.5 h-1 w-2/3 rounded-full bg-white/[0.14]" />
              <div className="mt-1.5 h-1 w-1/3 rounded-full bg-white/[0.10]" />
            </div>
          </div>

          <div className="mt-2.5 flex gap-1.5">
            {["PDF", "HTML", "SCORM"].map((f) => (
              <span
                key={f}
                className="rounded-md border border-white/[0.10] px-2 py-0.5 text-[9px] font-medium text-white/50"
              >
                {f}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
