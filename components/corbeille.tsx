"use client";
import { useEffect, useState } from "react";
import { Trash2, RotateCcw, ChevronDown } from "lucide-react";

type Item={id:string;title:string;at:number;expires:number};
type Bin={items:Item[];bytes:number};
const size=(n:number)=>n>=1048576?(n/1048576).toLocaleString("fr-FR",{maximumFractionDigits:2})+" Mo":Math.ceil(n/1024)+" Ko";

export function Corbeille({count}:{count:number}){
  const [data,setData]=useState<Bin>();
  const [busy,setBusy]=useState(false);
  const [failed,setFailed]=useState(false);
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    setFailed(false);
    fetch("/api/corbeille",{cache:"no-store",signal:controller.signal}).then(async r=>{
      if(r.status===403){setData(undefined);return;}
      if(!r.ok)throw Error();
      setData(await r.json());
    }).catch(()=>{if(!controller.signal.aborted)setFailed(true)});
    return ()=>controller.abort();
  },[count,retry]);
  async function change(item:Item,restore:boolean){
    if(busy || (!restore && !confirm(item.title+"\n"+"Supprimer définitivement cette formation ? Cette action est irréversible.")))return;
    setBusy(true);
    try{
      const res=await fetch("/api/corbeille",{method:restore?"PATCH":"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:item.id,at:item.at})});
      if(!res.ok)throw Error();
      if(restore){location.reload();return;}
      setRetry(n=>n+1);
    }catch{setFailed(true)}finally{setBusy(false)}
  }
  if(failed)return <button onClick={()=>setRetry(n=>n+1)}>Corbeille indisponible · Réessayer</button>;
  if(!data)return null;
  return <details className="group rounded-2xl border bg-card p-4 text-card-foreground shadow-sm">
    <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3">
      <Trash2 size={19}/><strong>Corbeille</strong><span className="rounded-full bg-muted px-2">{data.items.length}</span>
      <span className="ms-auto text-sm"><span>Espace récupérable estimé</span> · <b>{size(data.bytes)}</b></span>
      <ChevronDown size={18} className="group-open:rotate-180"/>
    </summary>
    <p className="my-4 text-sm text-muted-foreground">Suppression définitive après 30 jours. Les formations restaurées reviennent en brouillon.</p>
    {!data.items.length && <p>La corbeille est vide.</p>}
    {data.items.map(item=><div key={item.id} className="flex flex-wrap items-center gap-3 border-t py-3">
      <div className="min-w-0 flex-1 basis-52 break-words"><b>{item.title}</b>
        <div className="text-sm text-muted-foreground"><span>Expiration</span> · {new Date(item.expires).toLocaleString()}</div>
      </div>
      <button className="inline-flex min-h-11 items-center gap-2 rounded-xl border px-3" disabled={busy||Date.now()>=item.expires} onClick={()=>change(item,true)}><RotateCcw size={16}/>Restaurer</button>
      <button className="min-h-11 rounded-xl px-3 text-red-700 dark:text-red-300" disabled={busy} onClick={()=>change(item,false)}>Supprimer définitivement</button>
    </div>)}
  </details>
}
