"use client";

import { useEffect, useRef, useState } from "react";
import { Download, X } from "lucide-react";

type InstallEvent = Event & {prompt:()=>Promise<void>};

export function appleMobile() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform==="MacIntel" && navigator.maxTouchPoints>1);
}

export function installed() {
  return window.matchMedia("(display-mode: standalone)").matches ||
    Boolean((navigator as Navigator & {standalone?:boolean}).standalone);
}

export function InstallButton(){
  const [visible,show]=useState(false);
  useEffect(()=>{
    const hide=()=>show(false);
    show(!installed() && window.top===window);
    window.addEventListener("appinstalled",hide);
    return ()=>window.removeEventListener("appinstalled",hide);
  },[]);
  if(!visible)return null;
  return <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-start text-sm font-semibold hover:underline"
    onClick={()=>window.dispatchEvent(new Event("darasa:install"))}>
    <Download size={17} aria-hidden/>Installer AI Darasa
  </button>;
}

export function InstallDialog(){
  const modal=useRef<HTMLDialogElement>(null);
  const [ready,setReady]=useState<InstallEvent|null>(null);
  const [os,setOS]=useState("");
  useEffect(()=>{
    if(window.top!==window)return;
    if("serviceWorker" in navigator)
      void navigator.serviceWorker.register("/push-sw.js",{scope:"/",updateViaCache:"none"}).catch(()=>{});
    const show=()=>{
      setOS(appleMobile()?"ios":/Android/.test(navigator.userAgent)?"android":/Mac/.test(navigator.platform)?"mac":"pc");
      modal.current?.showModal();
    };
    const save=(e:Event)=>{e.preventDefault();setReady(e as InstallEvent);};
    const done=()=>{setReady(null);modal.current?.close();};
    window.addEventListener("darasa:install",show);
    window.addEventListener("beforeinstallprompt",save);
    window.addEventListener("appinstalled",done);
    return ()=>{
      window.removeEventListener("darasa:install",show);
      window.removeEventListener("beforeinstallprompt",save);
      window.removeEventListener("appinstalled",done);
    };
  },[]);
  async function install(){
    if(!ready)return;
    setReady(null);
    try { await ready.prompt(); } catch { /* Les instructions manuelles restent visibles. */ }
  }
  return <dialog ref={modal} aria-labelledby="darasa-install-title"
    className="m-auto w-[min(92vw,420px)] rounded-3xl bg-[#fbf8f1] p-6 text-[#0b203a] shadow-2xl backdrop:bg-slate-950/70">
    <div className="flex items-start justify-between">
      <img src="/darasa-192.png" alt="" width={80} height={80} className="rounded-2xl border"/>
      <button type="button" aria-label="Fermer" className="rounded-full border p-3" onClick={()=>modal.current?.close()}><X size={18}/></button>
    </div>
    <h2 id="darasa-install-title" className="my-4 text-2xl font-bold">Installer AI Darasa</h2>
    {ready && <button type="button" onClick={install} className="mb-4 w-full rounded-xl bg-[#ff903d] p-3 font-bold">Installer maintenant</button>}
    <p className="leading-relaxed">{os==="ios" ?
      "Dans Safari, touche Partager, puis Sur l’écran d’accueil. Active Ouvrir comme app web si proposé, puis touche Ajouter." :
      os==="android" ? "Dans Chrome, ouvre le menu ⋮, choisis Ajouter à l’écran d’accueil, puis Installer." :
      os==="mac" ? "Dans Safari sous macOS Sonoma ou plus récent, choisis Fichier puis Ajouter au Dock. Dans Chrome, utilise l’icône d’installation dans la barre d’adresse." :
      "Dans Chrome ou Edge, clique sur l’icône d’installation dans la barre d’adresse, puis sur Installer."}</p>
    <p className="mt-4 border-t pt-4 text-sm leading-relaxed">Ouvre AI Darasa depuis son icône, connecte-toi et active les notifications dans la messagerie. Une connexion Internet est nécessaire.</p>
  </dialog>;
}
