"use client";

import { useEffect, useState } from "react";
import { BellRing, BellOff } from "lucide-react";

async function device(action:string, sub:PushSubscription) {
  const response=await fetch("/api/push",{method:"POST",headers:{"Content-Type":"application/json","X-Darasa-Push":"1"},
    body:JSON.stringify({action,endpoint:sub.endpoint})});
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
  useEffect(()=>{
    let active=true;
    async function check() {
      if (!("serviceWorker" in navigator && "PushManager" in window && "Notification" in window)) {
        setSupported(false);
        setInfo(/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform==="MacIntel" && navigator.maxTouchPoints>1)
          ? "Sur iPhone ou iPad, ajoutez AI Darasa à l’écran d’accueil depuis Safari, puis ouvrez son icône."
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
      if(sub && active) setEnabled(await device("status",sub));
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
      if (!enabled && await Notification.requestPermission()!=="granted") {
        setInfo("Autorisez les notifications dans les paramètres du site et du téléphone.");
        return;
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
      if(code==="expired")setEnabled(false);
      setInfo(code==="preview"?"Connectez-vous à votre propre compte pour activer les notifications.":
        Notification.permission==="denied"?"Autorisez les notifications dans les paramètres du site et du téléphone.":
        "Échec des notifications. Vérifiez les autorisations puis réessayez.");
    } finally {setBusy(false);}
  }
  return <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
    {supported && <button type="button" disabled={busy || !key} onClick={()=>toggle()}
      className="inline-flex min-h-11 items-center gap-2 rounded-xl border bg-card px-3 font-semibold disabled:opacity-60">
      {enabled?<BellOff size={17}/>:<BellRing size={17}/>}
      {enabled?"Désactiver les notifications":"Activer les notifications"}
    </button>}
    {enabled && <button type="button" disabled={busy} onClick={()=>toggle(true)}
      className="min-h-11 rounded-xl bg-orange-400 px-3 font-semibold text-slate-950">Envoyer un test</button>}
    <p role="status" className="text-xs text-muted-foreground">{info || (enabled?
      "Activées sur cet appareil pour cette session.":"Recevez une alerte même lorsque le site est fermé.")}</p>
  </div>;
}
