"use client";

import { useEffect, useState } from "react";
import { BellRing, BellOff, CircleCheck } from "lucide-react";
import { appleMobile, installed, InstallButton } from "./install-app";

function permissionHelp(permission: NotificationPermission) {
  if (/Android/i.test(navigator.userAgent)) {
    return permission==="denied"
      ? "Notifications bloquées. Dans Chrome, ouvre les paramètres du site et autorise les notifications. Vérifie aussi les notifications de Chrome dans les réglages Android, puis réessaie."
      : "Autorisation non confirmée. Ouvre cette page directement dans Chrome, touche Activer les notifications puis Autoriser.";
  }
  return permission==="denied"
    ? "Autorisez les notifications dans les paramètres du site et du téléphone."
    : "Autorisation non confirmée. Réessayez et choisissez Autoriser.";
}

async function device(action:string, sub:PushSubscription) {
  const response=await fetch("/api/push",{method:"POST",headers:{"Content-Type":"application/json","X-Darasa-Push":"1"},
    body:JSON.stringify({action,endpoint:sub.endpoint,keys:sub.toJSON().keys})});
  const result=await response.json();
  if (result.preview) throw Error("preview");
  if (!response.ok) throw Error(result.enabled===false?"expired":"failed");
  return Boolean(result.enabled);
}

export function PushToggle() {
  const [enabled,setEnabled]=useState(false);
  const [busy,setBusy]=useState(true);
  const [info,setInfo]=useState("");
  const [supported,setSupported]=useState(true);
  const [key,setKey]=useState("");
  const [needsInstall,setNeedsInstall]=useState(false);
  useEffect(()=>{
    let active=true;
    async function check() {
      if(appleMobile() && !installed()){
        setSupported(false);
        setNeedsInstall(true);
        setInfo("Sur iPhone ou iPad, ajoutez AI Darasa à l’écran d’accueil depuis Safari, puis ouvrez son icône.");
        return;
      }
      if (!("serviceWorker" in navigator && "PushManager" in window && "Notification" in window)) {
        setSupported(false);
        setInfo(appleMobile()
          ? "Les notifications nécessitent iOS ou iPadOS 16.4 ou une version plus récente."
          : "Notifications indisponibles dans ce navigateur. Ouvrez cette page dans Chrome, Edge, Firefox ou Safari.");
        return;
      }
      const response=await fetch("/api/push",{cache:"no-store"});
      if (!response.ok) throw Error();
      const config=await response.json();
      if (!active) return;
      if(config.preview){
        setSupported(false);
        setInfo("Connectez-vous à votre propre compte pour activer les notifications.");
        return;
      }
      await navigator.serviceWorker.register("/push-sw.js",{scope:"/",updateViaCache:"none"});
      const registration=await navigator.serviceWorker.ready;
      if (!active) return;
      setKey(config.publicKey);
      const sub=await registration.pushManager.getSubscription();
      if(sub && active && Notification.permission==="granted") setEnabled(await device("status",sub));
      else if(active && Notification.permission==="denied") setInfo(permissionHelp("denied"));
    }
    check().catch(e=>{if(active)setInfo(e.message==="preview"?"Connectez-vous à votre propre compte pour activer les notifications.":"Notifications indisponibles. Actualisez la page.")})
      .finally(()=>{if(active)setBusy(false)});
    return ()=>{active=false;};
  },[]);

  async function toggle(test=false) {
    if(busy)return;
    setBusy(true);
    setInfo("");
    try {
      if (!enabled && Notification.permission!=="granted") {
        const permission=await Notification.requestPermission();
        if(permission!=="granted"){
          setInfo(permissionHelp(permission));
          return;
        }
      }
      const reg=await navigator.serviceWorker.ready;
      let sub=await reg.pushManager.getSubscription();
      if (enabled) {
        if(!sub){setEnabled(false);return;}
        if(test){
          await device("test",sub);
          setInfo("Test envoyé. Vérifiez les notifications de cet appareil.");
        } else {
          await device("disable",sub);
          setEnabled(false);
          await sub.unsubscribe();
        }
      } else {
        const bytes=Uint8Array.from(atob(key.replace(/-/g,"+").replace(/_/g,"/")+"="),ch=>ch.charCodeAt(0));
        if (!sub) sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
        setEnabled(await device("enable",sub));
      }
    } catch(e) {
      const code=e instanceof Error ? e.message : "";
      if(code==="expired" || Notification.permission!=="granted")setEnabled(false);
      setInfo(code==="preview"?"Connectez-vous à votre propre compte pour activer les notifications.":
        Notification.permission!=="granted"?permissionHelp(Notification.permission):
        "Échec des notifications. Vérifiez les autorisations puis réessayez.");
    } finally {setBusy(false);}
  }
  return <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
    <div role="status" aria-live="polite" className="w-full">
      {enabled && <p className="flex items-center gap-2 rounded-xl bg-emerald-100 p-3 font-semibold text-emerald-950">
        <CircleCheck aria-hidden="true" className="shrink-0" size={20}/>
        Notifications activées sur cet appareil pour cette session.
      </p>}
      {info && <p className="mt-1 rounded-xl border bg-card p-3 text-card-foreground">{info}</p>}
    </div>
    {needsInstall && <InstallButton />}
    {supported && <button type="button" disabled={busy || !key} onClick={()=>toggle()}
      className="inline-flex min-h-11 items-center gap-2 rounded-xl border bg-card px-3 font-semibold disabled:opacity-60">
      {enabled?<BellOff size={17}/>:<BellRing size={17}/>}
      {enabled?"Désactiver les notifications":"Activer les notifications"}
    </button>}
    {enabled && <button type="button" disabled={busy} onClick={()=>toggle(true)}
      className="min-h-11 rounded-xl bg-orange-400 px-3 font-semibold text-slate-950">Envoyer un test</button>}
    {!info && !enabled && !busy && <p className="text-xs text-muted-foreground">Recevez une alerte même lorsque le site est fermé.</p>}
  </div>;
}
