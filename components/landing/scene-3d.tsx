"use client";

import * as React from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Float, Sparkles } from "@react-three/drei";
import * as THREE from "three";

// ============================================================
// Objet 3D du héros.
//
// Troisième version, et le raisonnement mérite d'être écrit.
//
// La première était une sphère de verre pleine. Sur fond noir, une grosse
// boule transmissive produit exactement deux choses : un disque sombre et
// un reflet spéculaire brillant — soit un iris et une pupille. Elle se
// lisait comme un œil.
//
// La deuxième, en fil de fer, corrigeait cela mais restait immobile dans
// sa forme : des polyèdres qui tournent sur eux-mêmes. Rien ne bougeait
// VRAIMENT, seule l'orientation changeait, et l'œil s'en lasse en deux
// secondes.
//
// Celle-ci est vivante. Six mille points de lumière forment un globe dont
// la surface ondule en continu : trois ondes de fréquences différentes se
// croisent, si bien que le motif ne se répète jamais à l'œil nu. Au centre,
// un nœud de trèfle tourne lentement, et trois anneaux inclinés donnent
// l'échelle. Le tout s'incline vers le curseur.
//
// Ce qui coûte, et pourquoi cela reste tenable :
//
//   • les points sont un SEUL objet de rendu, pas six mille. Le coût par
//     image est celui de la boucle qui recalcule leurs positions — six
//     mille multiplications, négligeable — et d'une seule passe GPU ;
//   • aucune lumière, aucun matériau physique : tout est `meshBasic` et
//     `points` en fusion additive. Sur fond noir, l'addition EST la lueur,
//     et elle ne coûte pas la passe de post-traitement qu'exigerait un
//     vrai bloom ;
//   • le nombre de points est divisé par trois sur téléphone ;
//   • le rendu s'arrête dès que la section quitte l'écran ;
//   • densité de pixels plafonnée à 2 ;
//   • jamais dans le paquet initial : le héros importe ce module en
//     différé, avec un substitut flouté à la même place.
//
// « Mouvement réduit » n'est pas ignoré : les ondes se figent à leur
// premier instant, et la scène reste une belle image fixe.
// ============================================================

const VIOLET = new THREE.Color("#7c4dff");
const LAVANDE = new THREE.Color("#c4b5fd");
const CYAN = new THREE.Color("#22d3ee");

const RAYON = 1.85;

/**
 * Globe de points ondulant.
 *
 * Les directions de base sont tirées d'une spirale de Fibonacci plutôt
 * que d'un maillage latitude/longitude : ce dernier entasse ses points aux
 * pôles et les espace à l'équateur, ce qui se voit immédiatement — deux
 * touffes lumineuses en haut et en bas d'un globe clairsemé au milieu.
 */
function GlobeDePoints({ nombre, fige }: { nombre: number; fige: boolean }) {
  const points = React.useRef<THREE.Points>(null);

  const { geometrie, base } = React.useMemo(() => {
    const base = new Float32Array(nombre * 3);
    const positions = new Float32Array(nombre * 3);
    const couleurs = new Float32Array(nombre * 3);
    const teinte = new THREE.Color();

    // Angle d'or : chaque point tombe dans le plus grand trou laissé par
    // les précédents, d'où une répartition régulière sans grille.
    const or = Math.PI * (3 - Math.sqrt(5));

    for (let i = 0; i < nombre; i++) {
      const y = 1 - (i / (nombre - 1)) * 2; // de +1 à -1
      const rayonAnneau = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = or * i;

      const ux = Math.cos(theta) * rayonAnneau;
      const uz = Math.sin(theta) * rayonAnneau;

      base[i * 3] = ux;
      base[i * 3 + 1] = y;
      base[i * 3 + 2] = uz;

      positions[i * 3] = ux * RAYON;
      positions[i * 3 + 1] = y * RAYON;
      positions[i * 3 + 2] = uz * RAYON;

      // Violet en bas, lavande à l'équateur, cyan en haut.
      const h = (y + 1) / 2;
      if (h < 0.5) teinte.copy(VIOLET).lerp(LAVANDE, h * 2);
      else teinte.copy(LAVANDE).lerp(CYAN, (h - 0.5) * 2);

      couleurs[i * 3] = teinte.r;
      couleurs[i * 3 + 1] = teinte.g;
      couleurs[i * 3 + 2] = teinte.b;
    }

    const geometrie = new THREE.BufferGeometry();
    geometrie.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometrie.setAttribute("color", new THREE.BufferAttribute(couleurs, 3));
    return { geometrie, base };
  }, [nombre]);

  // La géométrie vit hors de React : elle doit être libérée à la main,
  // sinon chaque montage laisse un tampon sur la carte graphique.
  React.useEffect(() => () => geometrie.dispose(), [geometrie]);

  useFrame((state) => {
    const objet = points.current;
    if (!objet || fige) return;

    const t = state.clock.getElapsedTime();
    const attribut = objet.geometry.getAttribute("position") as THREE.BufferAttribute;
    const pos = attribut.array as Float32Array;

    for (let i = 0; i < nombre; i++) {
      const j = i * 3;
      const ux = base[j];
      const uy = base[j + 1];
      const uz = base[j + 2];

      // Trois ondes de périodes incommensurables : leur somme ne se répète
      // pas dans le temps d'attention d'un visiteur.
      const onde =
        Math.sin(uy * 4.0 - t * 1.15) * 0.1 +
        Math.sin(ux * 3.1 + uz * 2.4 + t * 0.75) * 0.07 +
        Math.sin((uy + 1) * 6.0 - t * 2.1) * 0.045;

      const r = RAYON * (1 + onde);
      pos[j] = ux * r;
      pos[j + 1] = uy * r;
      pos[j + 2] = uz * r;
    }

    attribut.needsUpdate = true;
    objet.rotation.y = t * 0.06;
  });

  return (
    <points ref={points} geometry={geometrie}>
      <pointsMaterial
        size={0.03}
        sizeAttenuation
        vertexColors
        transparent
        opacity={0.95}
        blending={THREE.AdditiveBlending}
        // Sans cela, les points du fond effacent ceux de devant : le globe
        // devient une coquille opaque au lieu d'un volume traversé de lumière.
        depthWrite={false}
      />
    </points>
  );
}

/** Cœur : un nœud de trèfle lumineux, entouré d'une écorce de lumière. */
function CoeurNoue({ fige }: { fige: boolean }) {
  const noeud = React.useRef<THREE.Mesh>(null);
  const halo = React.useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (fige) return;
    const t = state.clock.getElapsedTime();
    if (noeud.current) {
      noeud.current.rotation.y = t * 0.24;
      noeud.current.rotation.z = t * 0.13;
    }
    // Respiration lente — un cœur parfaitement fixe paraît éteint.
    if (halo.current) halo.current.scale.setScalar(1 + Math.sin(t * 0.9) * 0.05);
  });

  return (
    <group>
      <mesh ref={noeud}>
        <torusKnotGeometry args={[0.56, 0.045, 160, 10, 2, 3]} />
        <meshBasicMaterial color="#eae4ff" />
      </mesh>
      <mesh ref={halo}>
        {/* `BackSide` + fusion additive : une écorce de lumière autour du
            cœur, sans la passe de rendu supplémentaire qu'exigerait un
            vrai bloom. */}
        <sphereGeometry args={[0.86, 32, 32]} />
        <meshBasicMaterial
          color="#7c4dff"
          transparent
          opacity={0.28}
          side={THREE.BackSide}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
    </group>
  );
}

/**
 * Rayon occupé par l'ensemble, en unités de scène.
 *
 * Le plus grand anneau mesure 2,62 ; le flottement vertical de `Float` en
 * ajoute un peu. C'est cette valeur, et non celle de la sphère, qui décide
 * si l'objet tient dans son cadre.
 */
const RAYON_OCCUPE = 2.8;

/**
 * Met l'objet à l'échelle de son cadre.
 *
 * Les anneaux étaient rognés, et ce n'était pas un hasard : la caméra est
 * posée à 6,4 avec un champ de 42°, ce qui ne montre que 2,46 unités de
 * part et d'autre du centre — moins que le rayon des anneaux. Ils
 * sortaient du cadre PAR CONSTRUCTION, en haut comme en bas.
 *
 * Le champ de vision d'une caméra en perspective se mesure verticalement :
 * sur un cadre plus haut que large — un téléphone — c'est la largeur qui
 * manque, et reculer la caméra d'une valeur fixe ne suffit pas. On mesure
 * donc ce que le cadre offre réellement, et on réduit si besoin.
 *
 * Jamais d'agrandissement : l'objet a été composé à sa taille juste, un
 * grand écran ne doit pas le gonfler.
 */
function AjusteAuCadre({ children }: { children: React.ReactNode }) {
  const { viewport } = useThree();
  const disponible = Math.min(viewport.width, viewport.height) / 2;
  const echelle = Math.min(1, disponible / RAYON_OCCUPE);
  return <group scale={echelle}>{children}</group>;
}

/** Anneaux inclinés : ils donnent l'échelle et le sens de rotation. */
function Anneaux({ fige }: { fige: boolean }) {
  const groupe = React.useRef<THREE.Group>(null);

  useFrame((state) => {
    if (!groupe.current || fige) return;
    const t = state.clock.getElapsedTime();
    groupe.current.rotation.z = t * 0.11;
    groupe.current.rotation.x = Math.PI / 3 + Math.sin(t * 0.25) * 0.08;
  });

  const anneaux: { r: number; inclinaison: [number, number, number]; couleur: string }[] = [
    { r: 2.35, inclinaison: [0, 0, 0], couleur: "#22d3ee" },
    { r: 2.62, inclinaison: [Math.PI / 3.2, 0, 0], couleur: "#7c4dff" },
    { r: 2.14, inclinaison: [0, Math.PI / 2.6, Math.PI / 5], couleur: "#f0abfc" },
  ];

  return (
    <group ref={groupe}>
      {anneaux.map((a, i) => (
        <mesh key={i} rotation={a.inclinaison}>
          <torusGeometry args={[a.r, 0.007, 8, 160]} />
          <meshBasicMaterial color={a.couleur} transparent opacity={0.5} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Parallaxe : la scène s'incline vers le curseur.
 *
 * On fait pivoter l'objet plutôt que déplacer la caméra — c'est la
 * STRUCTURE qui doit révéler sa profondeur, et une légère rotation la
 * montre bien mieux qu'un déplacement de point de vue.
 */
function InclinaisonAuCurseur({ actif, children }: { actif: boolean; children: React.ReactNode }) {
  const ref = React.useRef<THREE.Group>(null);

  useFrame((state) => {
    if (!ref.current) return;
    const cibleY = actif ? state.pointer.x * 0.35 : 0;
    const cibleX = actif ? -state.pointer.y * 0.22 : 0;
    ref.current.rotation.y += (cibleY - ref.current.rotation.y) * 0.05;
    ref.current.rotation.x += (cibleX - ref.current.rotation.x) * 0.05;
  });

  return <group ref={ref}>{children}</group>;
}

/**
 * Réveille la mesure de react-three-fiber, une fois, après le montage.
 *
 * Le canevas restait à sa taille par défaut — 300 × 150 pixels dans un
 * cadre de 559 —, l'objet occupant un coin de l'écran. La cause tient à un
 * enchaînement : la scène est importée en différé, donc montée alors que la
 * mise en page du héros n'est pas encore stabilisée ; react-three-fiber
 * mesure zéro, et tant qu'il mesure zéro il ne monte PAS le contenu du
 * canevas. Tout correctif placé à l'intérieur de la scène était donc
 * inatteignable — c'est le premier que j'ai tenté, et il ne s'exécutait
 * jamais.
 *
 * La mesure se rafraîchit à l'évènement `resize`. Un envoi unique juste
 * après peinture partait encore trop tôt ; d'où cette relance courte et
 * bornée, qui s'arrête dès que le canevas a la largeur de son cadre — ou au
 * bout de deux secondes, pour ne jamais laisser tourner une boucle sur une
 * page qu'on n'a pas su corriger.
 */
function useReveilMesure(hote: React.RefObject<HTMLElement>) {
  React.useEffect(() => {
    let essais = 0;

    const minuteur = setInterval(() => {
      const el = hote.current;
      const canevas = el?.querySelector("canvas");
      essais += 1;

      if (!el || !canevas) {
        if (essais > 13) clearInterval(minuteur);
        return;
      }

      const cadre = el.getBoundingClientRect();
      const rendu = canevas.getBoundingClientRect();
      if (Math.abs(rendu.width - cadre.width) < 2 || essais > 13) {
        clearInterval(minuteur);
        return;
      }
      window.dispatchEvent(new Event("resize"));
    }, 150);

    return () => clearInterval(minuteur);
  }, [hote]);
}

export default function Scene3D() {
  const [visible, setVisible] = React.useState(true);
  const [petitEcran, setPetitEcran] = React.useState(false);
  const [sansMouvement, setSansMouvement] = React.useState(false);
  const hote = React.useRef<HTMLDivElement>(null);

  useReveilMesure(hote);

  React.useEffect(() => {
    const petit = window.matchMedia("(max-width: 768px)");
    const calme = window.matchMedia("(prefers-reduced-motion: reduce)");
    const lire = () => {
      setPetitEcran(petit.matches);
      setSansMouvement(calme.matches);
    };
    lire();
    petit.addEventListener("change", lire);
    calme.addEventListener("change", lire);
    return () => {
      petit.removeEventListener("change", lire);
      calme.removeEventListener("change", lire);
    };
  }, []);

  React.useEffect(() => {
    const el = hote.current;
    if (!el) return;
    const obs = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), {
      threshold: 0.05,
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <div ref={hote} className="h-full w-full">
      <Canvas
        frameloop={visible ? "always" : "never"}
        dpr={[1, 2]}
        camera={{ position: [0, 0, 6.4], fov: 42 }}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        aria-hidden
      >
        <AjusteAuCadre>
          <Float speed={sansMouvement ? 0 : 1.1} rotationIntensity={0.16} floatIntensity={0.45}>
            <InclinaisonAuCurseur actif={!sansMouvement && !petitEcran}>
              <CoeurNoue fige={sansMouvement} />
              <GlobeDePoints nombre={petitEcran ? 2200 : 6000} fige={sansMouvement} />
              <Anneaux fige={sansMouvement} />
            </InclinaisonAuCurseur>
          </Float>
        </AjusteAuCadre>

        {/* Poussière lumineuse : peu dense, elle suffit à donner un volume
            à l'espace autour de l'objet sans coûter de passe de rendu. */}
        <Sparkles
          count={petitEcran ? 30 : 70}
          scale={7}
          size={2.4}
          speed={sansMouvement ? 0 : 0.32}
          opacity={0.5}
          color="#c4b5fd"
        />
      </Canvas>
    </div>
  );
}
