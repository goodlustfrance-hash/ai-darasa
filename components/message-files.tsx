"use client";

import { useEffect, useRef, useState } from "react";
import { Download, FileText, ImagePlus, Mic, Paperclip, Square, X } from "lucide-react";
import { accept, fileType, MAX_FILE, sizeLabel } from "@/lib/message-files";

export const tooLarge = "Fichier trop volumineux. Maximum 10 Mo.";
export const unsupported = "Fichier vide ou format non pris en charge.";
const style = "inline-flex min-h-10 min-w-10 items-center justify-center gap-2 rounded-xl bg-muted px-3 text-sm font-semibold hover:bg-orange-100 hover:text-slate-950 disabled:opacity-50";

export function Attachment({name,mime,bytes,url,preview=false}:{
  name:string;mime:string;bytes:number;url:string;preview?:boolean
}) {
  const image = mime.startsWith("image/");
  const voice = mime.startsWith("audio/");
  return <div className="my-1 min-w-0 max-w-full space-y-1">
    {image && <a href={url} target="_blank" rel="noopener noreferrer" className="block">
      <img alt={name} src={url} className={preview?"h-16 rounded-lg object-contain":"h-40 w-60 max-w-full rounded-xl bg-black/10 object-contain"}/>
    </a>}
    {voice && <audio controls preload={preview?"metadata":"none"} aria-label={name} src={url}
      className="block h-11 w-64 max-w-full"/>}
    <a href={preview ? url : url+"&download=1"} download={name}
      className="flex min-w-0 items-center gap-2 rounded-lg bg-black/5 px-2 py-2 text-xs hover:underline">
      {image || voice ? <Download size={16} className="shrink-0"/> : <FileText size={18} className="shrink-0"/>}
      <span className="min-w-0 break-all" data-no-translate>{name}</span>
      <span className="shrink-0 opacity-80">{sizeLabel(bytes)}</span>
    </a>
  </div>;
}

type Recording = {recorder:MediaRecorder;stream:MediaStream;timer:number};
function release(session:Recording) {
  window.clearInterval(session.timer);
  session.stream.getTracks().forEach(t=>t.stop());
}

export function MessageFiles({file,choose,locked,recording,record,error}:{
  file:File|null;choose:(f:File|null)=>void;locked:boolean;recording:boolean;
  record:(b:boolean)=>void;error:(s:string)=>void
}) {
  const photo = useRef<HTMLInputElement>(null);
  const documentInput = useRef<HTMLInputElement>(null);
  const session = useRef<Recording|null>(null);
  const request = useRef(0);
  const [seconds,tick] = useState(0);
  const [ready,setReady] = useState(false);
  const [preview,show] = useState("");
  useEffect(()=>{
    if (!file) {show("");return;}
    const url=URL.createObjectURL(file);
    show(url);
    return ()=>URL.revokeObjectURL(url);
  },[file]);

  function discard() {
    request.current++;
    const active=session.current;
    session.current=null;
    if (active) {
      if (active.recorder.state!=="inactive") active.recorder.stop();
      release(active);
    }
  }
  useEffect(()=>()=>{
    discard();
  },[]);

  function pick(input:HTMLInputElement) {
    const f=input.files?.[0];
    input.value="";
    if (!f) return;
    if (f.size>MAX_FILE) return error(tooLarge);
    if (!f.size || !fileType(f.name)) return error(unsupported);
    error("");
    choose(f);
  }
  async function start() {
    if (recording || locked) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      error("Micro indisponible. Joignez un fichier audio.");
      return;
    }
    const token=++request.current;
    error("");
    tick(0);
    setReady(false);
    record(true);
    let stream:MediaStream|undefined;
    try {
      stream=await navigator.mediaDevices.getUserMedia({audio:true});
      if (token!==request.current) {stream.getTracks().forEach(t=>t.stop());return;}
      const mimeType=["audio/webm;codecs=opus","audio/mp4","audio/ogg;codecs=opus"].find(t=>MediaRecorder.isTypeSupported(t));
      const recorder=new MediaRecorder(stream,{...(mimeType?{mimeType}:{}),audioBitsPerSecond:64000});
      const chunks:Blob[]=[];
      const active:Recording={recorder,stream,timer:0};
      session.current=active;
      recorder.ondataavailable=e=>{if(e.data.size) chunks.push(e.data);};
      recorder.onerror=()=>{
        if(token!==request.current)return;
        discard();
        record(false);
        error("Enregistrement interrompu. Réessayez.");
      };
      recorder.onstop=()=>{
        release(active);
        if(token!==request.current)return;
        session.current=null;
        record(false);
        const mime=(recorder.mimeType || chunks[0]?.type || "").split(";")[0];
        const ext=mime==="audio/mp4"?"m4a":mime==="audio/ogg"?"ogg":"webm";
        const audio=new File(chunks,"Vocal-"+Date.now()+"."+ext,{type:mime});
        if (!audio.size || audio.size>MAX_FILE) return error(audio.size?tooLarge:unsupported);
        choose(audio);
      };
      recorder.start(1000);
      setReady(true);
      const began=Date.now();
      active.timer=window.setInterval(()=>{
        const s=Math.floor((Date.now()-began)/1000);
        tick(s);
        if (s>=180 && recorder.state==="recording") recorder.stop();
      },250);
    } catch {
      stream?.getTracks().forEach(t=>t.stop());
      if(token!==request.current)return;
      discard();
      record(false);
      error("Micro inaccessible. Vérifiez son autorisation dans le navigateur.");
    }
  }

  if (file) return <div className="flex items-start gap-1">
    <div className="min-w-0 flex-1">{preview && <Attachment name={file.name} mime={fileType(file.name)!}
      bytes={file.size} url={preview} preview/>}</div>
    <button type="button" className={style} disabled={locked} aria-label="Retirer le fichier" onClick={()=>{choose(null);error("");}}><X size={18}/></button>
  </div>;
  if (recording) return <div className="flex flex-wrap items-center gap-2">
    <span className="flex items-center gap-2 text-sm tabular-nums"><Mic size={18} className="text-red-500"/>
      {ready ? <>{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,"0")} / 3:00</> : "Activation du micro…"}</span>
    <button type="button" disabled={!ready} className={style} onClick={()=>{
      const active=session.current;
      if (active?.recorder.state==="recording") active.recorder.stop();
      else if(!active){discard();record(false);}
    }}><Square size={15} fill="currentColor"/>Arrêter</button>
    <button type="button" aria-label="Annuler l’enregistrement" className={style} onClick={()=>{discard();record(false);}}><X size={17}/></button>
  </div>;

  return <div className="flex flex-wrap items-center gap-1.5">
    <input hidden ref={photo} type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>pick(e.currentTarget)}/>
    <input hidden ref={documentInput} type="file" accept={accept} onChange={e=>pick(e.currentTarget)}/>
    <button type="button" disabled={locked} className={style} onClick={start}><Mic size={17}/>Vocal</button>
    <button type="button" disabled={locked} className={style} onClick={()=>photo.current?.click()}><ImagePlus size={17}/>Photo</button>
    <button type="button" disabled={locked} className={style} onClick={()=>documentInput.current?.click()}><Paperclip size={17}/>Fichier</button>
    <span className="text-xs text-muted-foreground">10 Mo max.</span>
  </div>;
}
