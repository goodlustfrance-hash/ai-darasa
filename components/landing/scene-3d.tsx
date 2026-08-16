"use client";

import * as React from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Float, Sparkles } from "@react-three/drei";
import * as THREE from "three";

// ============================================================
// Objet 3D du héros.
//
// La première version était une sphère de verre pleine. Sur fond noir, une
// grosse boule transmissive produit exactement deux choses : un disque
// sombre et un reflet spéculaire brillant — soit un iris et une pupille.
// Elle se lisait comme un œil, ce qui est tout sauf le propos.
//
// Celle-ci est bâtie sur la structure plutôt que sur la matière : un noyau
// lumineux, deux résilles concentriques qui tournent à contretemps, trois
// anneaux inclinés et une poussière d'étincelles. Rien de plein, donc rien
// qui puisse évoquer une pupille — et une silhouette qui évoque la
// connaissance qui s'organise, ce que fait la plateforme.
//
// Gain secondaire, réel : la transmission était de loin l'effet le plus
// coûteux de la scène. Sans elle, le rendu tient sans peine sur un
// téléphone.
//
// Trois précautions de charge conservées :
//   1. jamais dans le paquet initial — le héros importe ce module en
//      différé, avec un substitut flouté à la même place ;
//   2. le rendu s'arrête dès que la section quitte l'écran ;
//   3. densité de pixels plafonnée à 2.
// ============================================================

const VIOLET = "#7c4dff";
const CYAN = "#22d3ee";

/** Noyau : une petite sphère émissive, le point de fuite du regard. */
function Noyau() {
  const halo = React.useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (!halo.current) return;
    // Respiration lente — un noyau parfaitement fixe paraît éteint.
    const t = state.clock.getElapsedTime();
    const s = 1 + Math.sin(t * 0.9) * 0.045;
    halo.current.scale.setScalar(s);
  });

  return (
    <group>
      <mesh>
        <sphereGeometry args={[0.42, 32, 32]} />
        <meshBasicMaterial color="#eae4ff" />
      </mesh>
      <mesh ref={halo}>
        <sphereGeometry args={[0.62, 32, 32]} />
        {/* `BackSide` + transparence : une écorce de lumière autour du
            noyau, sans post-traitement (un vrai bloom coûterait une passe
            de rendu supplémentaire pour un halo de cette taille). */}
        <meshBasicMaterial
          color={VIOLET}
          transparent
          opacity={0.32}
          side={THREE.BackSide}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
    </group>
  );
}

/** Résille : polyèdre en fil de fer, tournant sur son axe. */
function Resille({
  rayon,
  detail,
  couleur,
  opacite,
  vitesse,
}: {
  rayon: number;
  detail: number;
  couleur: string;
  opacite: number;
  vitesse: number;
}) {
  const ref = React.useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (!ref.current) return;
    const t = state.clock.getElapsedTime();
    ref.current.rotation.y = t * vitesse;
    ref.current.rotation.x = t * vitesse * 0.42;
  });

  return (
    <mesh ref={ref}>
      <icosahedronGeometry args={[rayon, detail]} />
      <meshBasicMaterial color={couleur} wireframe transparent opacity={opacite} />
    </mesh>
  );
}

/** Anneaux inclinés : ils donnent l'échelle et le sens de rotation. */
function Anneaux() {
  const groupe = React.useRef<THREE.Group>(null);

  useFrame((state) => {
    if (!groupe.current) return;
    const t = state.clock.getElapsedTime();
    groupe.current.rotation.z = t * 0.11;
    groupe.current.rotation.x = Math.PI / 3 + Math.sin(t * 0.25) * 0.08;
  });

  const anneaux: { r: number; inclinaison: [number, number, number]; couleur: string }[] = [
    { r: 1.95, inclinaison: [0, 0, 0], couleur: CYAN },
    { r: 2.25, inclinaison: [Math.PI / 3.2, 0, 0], couleur: VIOLET },
    { r: 1.68, inclinaison: [0, Math.PI / 2.6, Math.PI / 5], couleur: "#f0abfc" },
  ];

  return (
    <group ref={groupe}>
      {anneaux.map((a, i) => (
        <mesh key={i} rotation={a.inclinaison}>
          <torusGeometry args={[a.r, 0.008, 8, 160]} />
          <meshBasicMaterial color={a.couleur} transparent opacity={0.55} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Parallaxe : la scène s'incline vers le curseur.
 *
 * On fait pivoter l'objet plutôt que déplacer la caméra — sans matière
 * réfractante, c'est la STRUCTURE qui doit révéler sa profondeur, et une
 * légère rotation la montre bien mieux qu'un déplacement de point de vue.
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
        camera={{ position: [0, 0, 6], fov: 42 }}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        aria-hidden
      >
        <Float speed={sansMouvement ? 0 : 1.1} rotationIntensity={0.18} floatIntensity={0.5}>
          <InclinaisonAuCurseur actif={!sansMouvement && !petitEcran}>
            <Noyau />
            <Resille rayon={1.15} detail={1} couleur={CYAN} opacite={0.5} vitesse={0.16} />
            <Resille rayon={1.55} detail={2} couleur={VIOLET} opacite={0.26} vitesse={-0.09} />
            <Anneaux />
          </InclinaisonAuCurseur>
        </Float>

        {/* Poussière lumineuse : peu dense, elle suffit à donner un volume
            à l'espace autour de l'objet sans coûter de passe de rendu. */}
        <Sparkles
          count={petitEcran ? 40 : 90}
          scale={6}
          size={2.4}
          speed={sansMouvement ? 0 : 0.32}
          opacity={0.55}
          color="#c4b5fd"
        />
      </Canvas>
    </div>
  );
}
