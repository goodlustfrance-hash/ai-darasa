"use client";

import { useEffect, useRef } from "react";

// Même modèle Blender pour l'affiche statique et la version interactive.
type Sujet = "academie" | "casque" | "diplome" | "livres" | "toque";
export function Academie({ sujet }: { sujet?: Sujet }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const calme = matchMedia("(prefers-reduced-motion: reduce)");
    if (!canvas || calme.matches || !window.WebGL2RenderingContext ||
        (navigator as Navigator & {connection?: {saveData?:boolean}}).connection?.saveData) return;
    let detruit = false;
    let nettoyer = () => {};
    async function monter(el: HTMLCanvasElement) {
      const [T, {GLTFLoader}] = await Promise.all([import("three"), import("three/examples/jsm/loaders/GLTFLoader.js")]);
      if (detruit) return;
      const contexte = el.getContext("webgl2",{alpha:true,antialias:true,powerPreference:"low-power"});
      if (!contexte) return;
      const {scene: objet} = await new GLTFLoader().loadAsync("/images/premium/" + (sujet ?? "parcours") + ".glb");
      if (detruit) return;
      const rendu = new T.WebGLRenderer({canvas:el,context:contexte,alpha:true,antialias:true});
      const scene = new T.Scene();
      const camera = new T.OrthographicCamera(-2.76,2.76,2.76,-2.76,.1,40);
      camera.position.set(4.6,4.55,9);
      camera.lookAt(0,0,0);
      const ciel = new T.HemisphereLight(0xfffaff,0xffdfc9,1.6);
      const soleil = new T.DirectionalLight(0xfff5ea,2.45);
      soleil.position.set(-4,6,4);
      soleil.castShadow = true;
      soleil.shadow.mapSize.set(1024,1024);
      soleil.shadow.normalBias = .009;
      soleil.shadow.radius = 4;
      const contre = new T.DirectionalLight(0xffeedc,3);
      contre.position.set(3,3,-4);
      scene.add(ciel,soleil,contre,objet);
      rendu.shadowMap.enabled = true;
      rendu.shadowMap.type = T.PCFSoftShadowMap;
      objet.traverse(m=>{ if (m instanceof T.Mesh) m.castShadow = m.receiveShadow = true; });
      function animerParcours() {
        const toque = objet.getObjectByName("Toque")!;
        const volumes = objet.children.find(node => node.name === "Volumes")!;
        const casque = objet.children.find(node => node.name === "Casque")!;
        const diplome = objet.children.find(node => node.name === "Diplome")!;
        const pile = new T.Group();
        pile.add(volumes,toque);
        objet.add(pile);
        const sujets = [pile,casque,diplome];
        const base = toque.position.y;
        const parcours = el.closest<HTMLElement>(".scene-parcours");
        const livres = volumes.children.filter(child => child.name.startsWith("Tome")).map(mesh => {
          return {mesh,y:mesh.position.y,angle:mesh.rotation.y};
        });
        return (ms:number) => {
          const p=Number(parcours?.style.getPropertyValue("--avance") || 0);
          const ouverture=Math.sin(Math.min(1,p*3)*Math.PI);
          sujets.forEach((sujet,i)=>{
            const delta = 2*p-i;
            const taille = 1-T.MathUtils.smoothstep(Math.abs(delta),.16,.84);
            sujet.visible = taille > 0;
            sujet.scale.setScalar(taille*(i===0 ? 1 : 1.24));
            sujet.position.x = -delta*3.4;
          });
          objet.rotation.y += (cible + .10*Math.sin(ms*.0007) + .85*Math.sin(p*Math.PI*4) - objet.rotation.y)*.11;
          livres.forEach(({mesh,y,angle},i)=>{
            mesh.rotation.y = angle + ouverture*(i-1)*.86;
            mesh.position.y = y + ouverture*(i-1)*.44;
          });
          toque.position.y = base + .075*Math.sin(ms*.0017) + .72*ouverture;
          toque.rotation.y = -p*Math.PI*3;
          camera.zoom = 1.04 - .20*ouverture;
        };
      }
      let frame=0, cible=0, visible=false, dernier=0;
      const tourner = (e:PointerEvent) => {
        const r = el.getBoundingClientRect();
        cible = ((e.clientX-r.left)/r.width-.5)*1.65;
      };
      const relacher = () => {cible=0;};
      const animer = sujet ? (ms:number) => {
        const rect = el.getBoundingClientRect();
        const progression = (innerHeight - rect.top) / (innerHeight + rect.height);
        const angle = (progression - .5) * 1.3 + .2 * Math.sin(ms*.00085);
        objet.rotation.y += (angle + cible - objet.rotation.y)*.1;
        objet.position.y = .085 * Math.sin(ms*.0015);
        camera.zoom = sujet === "academie" ? 1 : sujet === "livres" ? 1.15 : 1.22;
      } : animerParcours();
      const afficher = (ms:number) => {
        frame=requestAnimationFrame(afficher);
        if (ms-dernier<30) return;
        dernier=ms;
        animer(ms);
        camera.updateProjectionMatrix();
        rendu.render(scene,camera);
        if (!el.hasAttribute("data-pret")) {el.setAttribute("data-pret","");el.style.opacity="1";}
      };
      const activer = () => {
        cancelAnimationFrame(frame);
        if (calme.matches || contexte.isContextLost()) {el.removeAttribute("data-pret");el.style.opacity="0";}
        else if (visible) frame=requestAnimationFrame(afficher);
      };
      const vue = new IntersectionObserver(([e]) => {visible=e.isIntersecting;activer()});
      const taille = new ResizeObserver(()=>{
        const cote=Math.min(1160,Math.round(Math.min(el.clientWidth,el.clientHeight)*devicePixelRatio));
        rendu.setSize(cote,cote,false);
      });
      taille.observe(el);vue.observe(el);
      el.addEventListener("webglcontextlost",activer);
      el.addEventListener("webglcontextrestored",activer);
      el.addEventListener("pointermove",tourner);
      el.addEventListener("pointerleave",relacher);
      calme.addEventListener("change",activer);
      nettoyer=()=>{
        cancelAnimationFrame(frame);
        taille.disconnect();vue.disconnect();
        el.removeEventListener("webglcontextlost",activer);
        el.removeEventListener("webglcontextrestored",activer);
        el.removeEventListener("pointermove",tourner);
        el.removeEventListener("pointerleave",relacher);
        calme.removeEventListener("change",activer);
        objet.traverse(m=>{if(m instanceof T.Mesh){
          m.geometry.dispose();
          for(const mat of [m.material].flat()) mat.dispose();
        }});
        soleil.shadow.dispose();
        rendu.dispose();
      };
    }
    monter(canvas).catch(()=>{canvas.style.opacity="0";});
    return ()=>{detruit=true;nettoyer()};
  },[sujet]);
  if (sujet) return <div className="objet-formation campus-objet" aria-hidden>
    <canvas ref={ref} />
    <img src={"/images/premium/"+sujet+".webp"} alt="" />
  </div>;
  return <div className="campus-modele" aria-hidden>
    <canvas ref={ref} />
    <img width={1000} height={1000} src="/images/premium/academie.webp" alt="" loading="lazy" />
    <img width={1000} height={1000} src="/images/premium/casque.webp" alt="" loading="lazy" />
    <img width={1000} height={1000} src="/images/premium/diplome.webp" alt="" loading="lazy" />
  </div>;
}
