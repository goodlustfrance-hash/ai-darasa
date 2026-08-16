"use client";

import * as React from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Float, Lightformer, MeshTransmissionMaterial } from "@react-three/drei";
import * as THREE from "three";

// ============================================================
// Sphère de verre du héros.
//
// C'est la seule vraie 3D du site, et elle coûte cher : three.js et ses
// compagnons pèsent plusieurs centaines de kilo-octets. D'où trois
// précautions, toutes visibles ci-dessous :
//
//   1. le module n'est jamais dans le paquet initial — le héros l'appelle
//      par `dynamic(..., { ssr: false })` avec un substitut flouté ;
//   2. le rendu s'arrête dès que la section quitte l'écran, sinon une
//      boucle d'animation continue de consommer batterie et GPU pendant que
//      le visiteur lit les tarifs, trois écrans plus bas ;
//   3. la densité de pixels est plafonnée à 2 — au-delà, le gain est
//      invisible et le coût quadratique.
//
// La transmission (réfraction du verre) est l'effet le plus lourd du lot.
// Sa résolution est réduite sur petit écran : un téléphone n'a ni le GPU
// ni la surface d'affichage pour la justifier.
// ============================================================

/** Sphère centrale, en verre épais, animée par une lente dérive. */
function Sphere({ petitEcran }: { petitEcran: boolean }) {
  const ref = React.useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (!ref.current) return;
    const t = state.clock.getElapsedTime();
    ref.current.rotation.y = t * 0.12;
    ref.current.rotation.x = Math.sin(t * 0.2) * 0.08;
  });

  return (
    <Float speed={1.1} rotationIntensity={0.25} floatIntensity={0.6}>
      <mesh ref={ref} scale={petitEcran ? 1.15 : 1.35}>
        <icosahedronGeometry args={[1, 24]} />
        <MeshTransmissionMaterial
          thickness={1.1}
          roughness={0.06}
          transmission={1}
          ior={1.42}
          chromaticAberration={0.32}
          anisotropy={0.25}
          distortion={0.35}
          distortionScale={0.4}
          temporalDistortion={0.12}
          // Le tampon de transmission est re-rendu à chaque image : c'est le
          // poste le plus coûteux de la scène.
          resolution={petitEcran ? 128 : 256}
          samples={petitEcran ? 4 : 8}
          background={new THREE.Color("#050509")}
        />
      </mesh>
    </Float>
  );
}

/** Anneau fin qui ceinture la sphère — donne l'échelle et le sens de rotation. */
function Anneau() {
  const ref = React.useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (!ref.current) return;
    const t = state.clock.getElapsedTime();
    ref.current.rotation.z = t * 0.18;
    ref.current.rotation.x = Math.PI / 2.6 + Math.sin(t * 0.3) * 0.06;
  });

  return (
    <mesh ref={ref}>
      <torusGeometry args={[2.1, 0.012, 12, 128]} />
      <meshBasicMaterial color="#22d3ee" transparent opacity={0.5} />
    </mesh>
  );
}

/**
 * Parallaxe : la caméra suit le curseur, très légèrement.
 *
 * Elle se déplace, plutôt que l'objet, pour que la lumière et la réfraction
 * changent avec l'angle — c'est ce qui donne l'impression de matière. Le
 * lissage (`lerp`) évite que la sphère colle au curseur comme un aimant.
 */
function CameraSuiveuse({ actif }: { actif: boolean }) {
  const { camera, pointer } = useThree();

  useFrame(() => {
    if (!actif) return;
    camera.position.x += (pointer.x * 0.9 - camera.position.x) * 0.04;
    camera.position.y += (pointer.y * 0.5 - camera.position.y) * 0.04;
    camera.lookAt(0, 0, 0);
  });

  return null;
}

/**
 * Impose au rendu la taille réelle de son hôte.
 *
 * La mesure automatique de react-three-fiber n'a pas pris ici : le canevas
 * restait à sa taille par défaut — 300 × 150 pixels — dans un cadre de 559,
 * et la sphère apparaissait minuscule en haut à gauche. Vérifié : un simple
 * évènement `resize` la remettait d'aplomb, donc seule la PREMIÈRE mesure
 * manquait.
 *
 * Plutôt que de simuler un redimensionnement de la fenêtre entière — qui
 * secouerait toute la page pour un seul élément —, on observe l'hôte et on
 * transmet ses dimensions.
 */
/**
 * Réveille la mesure de react-three-fiber, une fois, après le montage.
 *
 * Le canevas restait à sa taille par défaut — 300 × 150 pixels dans un
 * cadre de 559 —, la sphère occupant un coin de l'écran. La cause tient à
 * un enchaînement : la scène est importée en différé, donc montée alors que
 * la mise en page du héros n'est pas encore stabilisée ; react-three-fiber
 * mesure zéro, et tant qu'il mesure zéro, il ne monte PAS le contenu du
 * canevas. Tout correctif placé à l'intérieur de la scène était donc
 * inatteignable — c'était le premier que j'ai tenté, et il ne s'exécutait
 * jamais.
 *
 * La mesure se rafraîchit à l'évènement `resize` de la fenêtre. On le
 * provoque donc nous-mêmes — mais un seul envoi, juste après peinture,
 * partait encore trop tôt : mesuré, il ne changeait rien.
 *
 * D'où cette relance courte et bornée : on vérifie toutes les 150 ms que le
 * canevas a bien la largeur de son cadre, on renvoie l'évènement tant que
 * ce n'est pas le cas, et on s'arrête dès que ça l'est — ou au bout de deux
 * secondes, pour ne jamais laisser tourner une boucle sur une page qu'on
 * n'a pas su corriger.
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
      const accorde = Math.abs(rendu.width - cadre.width) < 2;

      if (accorde || essais > 13) {
        clearInterval(minuteur);
        return;
      }
      window.dispatchEvent(new Event("resize"));
    }, 150);

    return () => clearInterval(minuteur);
  }, [hote]);
}

export default function SceneVerre() {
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

  // Hors de l'écran, on coupe la boucle de rendu.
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
        // `demand` avec `frameloop` piloté : aucune image calculée quand la
        // section est hors champ.
        frameloop={visible ? "always" : "never"}
        dpr={[1, 2]}
        camera={{ position: [0, 0, 5], fov: 42 }}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        // La scène est décorative : le lecteur d'écran n'a rien à y lire.
        aria-hidden
      >
        <ambientLight intensity={0.6} />
        <directionalLight position={[4, 6, 4]} intensity={1.6} color="#c4b5fd" />
        <directionalLight position={[-5, -2, -3]} intensity={1.1} color="#22d3ee" />
        <Sphere petitEcran={petitEcran} />
        <Anneau />
        <CameraSuiveuse actif={!sansMouvement && !petitEcran} />

        {/* Environnement de studio, indispensable au verre : un matériau
            transparent ne montre que ce qu'il reflète, et sans lui la
            sphère apparaît grise et morte.

            Il est composé ici de sources lumineuses plutôt qu'appelé par
            `preset`, qui téléchargerait un fichier HDR de plusieurs
            mégaoctets sur un CDN tiers — à rebours du parti pris de ce
            projet, où rien ne dépend d'un hôte extérieur au chargement. */}
        <Environment resolution={128}>
          <Lightformer intensity={2.4} color="#a78bfa" position={[0, 4, -6]} scale={[10, 6, 1]} />
          <Lightformer intensity={1.6} color="#22d3ee" position={[-6, 1, -2]} scale={[6, 8, 1]} />
          <Lightformer intensity={1.2} color="#ffffff" position={[5, -2, 2]} scale={[6, 4, 1]} />
          <Lightformer intensity={0.8} color="#f0abfc" position={[0, -5, 1]} scale={[10, 3, 1]} />
        </Environment>
      </Canvas>
    </div>
  );
}
