"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, BookOpen, CheckCheck, MessagesSquare, Search, Send } from "lucide-react";
import { refreshMessages } from "./message-notifications";
import { RetourHaut } from "./navigation-mobile";
import { PushToggle } from "./push-toggle";
import { threadTarget } from "@/lib/message-target";
import { cn } from "@/lib/utils";
import { Attachment, MessageFiles, tooLarge, unsupported } from "./message-files";
import type { FileMeta } from "@/lib/message-files";

type Thread = {id:string; courseId:string; title:string; contact:string; preview:string|null; sent:number|null; unread:number};
type Message = Partial<FileMeta> & {id:number; author:string; body:string; lesson:string|null; sent:number; mine:number; seen:number};
type Page = {items:Message[]; more:boolean};
const date = (seconds:number) => new Date(seconds * 1000).toLocaleString("fr-FR", {day:"numeric", month:"short", hour:"2-digit", minute:"2-digit"});
const api = "/api/messages";
const headers = {"Content-Type":"application/json"};
function usePoll(load: (signal:AbortSignal) => Promise<void>, delay:number) {
  useEffect(() => {
    let controller: AbortController | undefined;
    const run = () => {
      if (document.hidden) return;
      controller?.abort();
      controller = new AbortController();
      void load(controller.signal);
    };
    run();
    const timer = setInterval(run, delay);
    document.addEventListener("visibilitychange", run);
    window.addEventListener("messages:refresh", run);
    return () => {
      controller?.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", run);
      window.removeEventListener("messages:refresh", run);
    };
  }, [load, delay]);
}

export function Messagerie({student}: {student:boolean}) {
  const [threads, list] = useState<Thread[]>();
  const [filter, search] = useState("");
  const [unread, toggle] = useState(false);
  const [selected, select] = useState("");
  const [lesson, context] = useState("");
  const [error, fail] = useState(false);
  const initial = useRef(true);
  const drafts = useRef(new Map<string,string>());
  const load = useCallback(async (signal:AbortSignal) => {
    try {
      const res = await fetch(api, {signal, cache:"no-store"});
      if (!res.ok) throw Error();
      const rows:Thread[] = await res.json();
      if (signal.aborted) return;
      list(rows);
      fail(false);
      if (initial.current) {
        initial.current = false;
        const params = new URLSearchParams(location.search);
        const course = params.get("courseId");
        const target = rows.find(r => r.courseId === course);
        const requested=params.get("thread");
        if (requested) {
          select(threadTarget(rows,requested));
        } else if (student && course) {
          select(target?.id ?? "missing");
          context(params.get("lessonId") || "");
        }
      }
    } catch { if (!signal.aborted) { fail(true); list(undefined); } }
  }, [student]);
  usePoll(load, 10000);
  const active = threads?.find(t => t.id === selected);
  const visible = threads?.filter(t => (!unread || t.unread > 0) &&
    (t.contact + " " + t.title).toLowerCase().includes(filter.trim().toLowerCase()));
  function open(id:string) {
    const url=new URL(location.href);
    url.searchParams.delete("courseId");
    url.searchParams.delete("lessonId");
    if(id)url.searchParams.set("thread",id);
    else url.searchParams.delete("thread");
    window.history.replaceState(null,"",url);
    context("");
    select(id);
  }
  return <section className="messagerie mx-auto max-w-6xl py-4">
    <header className="mb-4 flex items-center gap-3">
      <span className="rounded-2xl bg-orange-400 p-3 text-slate-950"><MessagesSquare /></span>
      <div><h1 className="text-2xl font-bold">Messagerie</h1>
        <p className="text-sm text-muted-foreground">{student ? "Échangez avec l’équipe pédagogique de chaque formation." : "Boîte partagée avec les formateurs de votre organisme."}</p>
      </div>
    </header>
    <PushToggle/>
    {error ? <p role="alert">Messagerie indisponible. Nouvelle tentative automatique dans quelques secondes.</p> :
      <div className="grid h-[max(26rem,calc(100dvh-14rem))] grid-cols-1 grid-rows-1 overflow-hidden rounded-3xl border bg-card shadow-sm lg:grid-cols-[35%_1fr]">
        <aside className={cn("min-h-0 flex-col border-r",active ? "hidden lg:flex":"flex")}>
          <div className="space-y-3 border-b p-4">
            <label className="flex items-center gap-2 rounded-xl border bg-background px-3">
              <Search size={17}/><input type="search" value={filter} onChange={e=>search(e.target.value)}
                aria-label="Rechercher une conversation" placeholder={student ? "Formation ou organisme" : "Apprenant ou formation"}
                className="min-w-0 flex-1 bg-transparent py-2.5 text-base"/>
            </label>
            <button aria-pressed={unread} onClick={()=>toggle(!unread)}
              className={cn("rounded-full px-3 py-1 text-sm font-medium", unread ? "bg-orange-400 text-slate-950":"bg-muted")}>Non lus uniquement</button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {selected && threads && !active && <p role="alert" className="p-4">Cette conversation est indisponible.</p>}
            {!threads ? <p className="p-5">Chargement…</p> : !visible?.length ?
              <p className="p-5 text-sm">{threads.length ? "Aucune conversation pour ce filtre." : "Les conversations apparaissent dès qu’une inscription est validée et qu’une équipe pédagogique est disponible."}</p> :
              visible.map(t=><button key={t.id} aria-current={selected===t.id} onClick={()=>open(t.id)}
                className={cn("block w-full space-y-1 border-b border-l-4 p-4 text-left transition-colors hover:bg-muted",selected===t.id?"border-l-orange-400 bg-muted":"border-l-transparent")}>
                <span className="flex items-center gap-2"><strong className="truncate" data-no-translate>{t.contact}</strong>
                  {t.unread>0 && <span className="ml-auto rounded-full bg-orange-400 px-2 text-xs font-bold leading-5 text-slate-950">{t.unread}</span>}
                </span>
                <span className="line-clamp-2 text-sm">{t.title}</span>
                <span data-no-translate className="block truncate text-xs text-muted-foreground">{t.preview ?? "Démarrer une conversation →"}</span>
                {t.sent && <span className="block text-xs text-muted-foreground">{date(t.sent)}</span>}
              </button>)}
          </div>
        </aside>
        {active ? <Conversation key={active.id} thread={active} close={()=>open("")} lesson={lesson}
          clear={()=>context("")} drafts={drafts.current}/> :
          <div className="hidden place-content-center gap-3 p-8 text-center text-muted-foreground lg:grid">
            <MessagesSquare className="mx-auto text-orange-500" size={38}/>Sélectionnez une formation pour échanger.
          </div>}
      </div>}
    <RetourHaut inline/>
  </section>;
}

function Conversation({thread,close,lesson,clear,drafts}:{
  thread:Thread;close:()=>void;lesson:string;clear:()=>void;drafts:Map<string,string>
}) {
  const [page, update] = useState<Page>();
  const [body, edit] = useState(drafts.get(thread.id) || "");
  const [sending, busy] = useState(false);
  const [file, choose] = useState<File|null>(null);
  const [recording, record] = useState(false);
  const [error, fail] = useState("");
  const [offline, disconnect] = useState(false);
  const [before, older] = useState<number[]>([]);
  const cursor = before[before.length-1];
  const panel = useRef<HTMLDivElement>(null);
  const bottom = useRef(true);
  const [below, notify] = useState(false);
  const url = api + "?thread=" + encodeURIComponent(thread.id);
  const load = useCallback(async(signal:AbortSignal)=>{
    try {
      const res = await fetch(url + (cursor ? "&before="+cursor : ""), {signal,cache:"no-store"});
      if (!res.ok) throw Error();
      const data:Page = await res.json();
      if (signal.aborted) return;
      disconnect(false);
      update(data);
    } catch { if (!signal.aborted) disconnect(true); }
  },[url,cursor]);
  usePoll(load,5000);
  const latest = page?.items[page.items.length-1];
  function scrollEnd() {
    if (panel.current) panel.current.scrollTop = panel.current.scrollHeight;
    bottom.current = true;
    notify(false);
  }
  useEffect(()=>{
    if (bottom.current) scrollEnd();
    else if (latest) notify(true);
  },[latest?.id]);
  useEffect(()=>{
    if (!page || cursor || below || !bottom.current || document.hidden || !latest ||
      !page.items.some(m=>!m.mine && !m.seen)) return;
    void fetch(api,{method:"PATCH", headers, body:JSON.stringify({thread:thread.id,through:latest.id})})
      .then(r=>{if(r.ok) refreshMessages();}).catch(()=>{});
  },[page,cursor,below,latest,thread.id]);
  function move(ids:number[]) {
    update(undefined);
    bottom.current = true;
    older(ids);
  }
  return <div className="flex min-h-0 min-w-0 flex-col">
    <div className="flex items-center gap-3 bg-[#0b203a] p-4 text-white">
      <button onClick={close} aria-label="Retour aux conversations" className="p-1 lg:hidden"><ArrowLeft/></button>
      <div className="min-w-0"><strong data-no-translate className="block truncate">{thread.contact}</strong>
      <p className="line-clamp-2 text-sm text-slate-200">{thread.title}</p></div>
    </div>
    <div ref={panel} className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-muted/40 p-4" onScroll={e=>{
      const el=e.currentTarget;
      bottom.current = el.scrollHeight-el.scrollTop-el.clientHeight<24;
      if (bottom.current) notify(false);
    }}>
      {page?.more && <button disabled={recording || sending} className="mb-4 w-full text-sm underline" onClick={()=>move([...before,page.items[0].id])}>Messages précédents</button>}
      {offline ? <p role="alert">Connexion interrompue. Nouvelle tentative en cours…</p> : !page ? "Chargement…" :
        !page.items.length ? <p className="py-6 text-center text-sm">Écrivez le premier message de cette conversation.</p> :
        <ol className="space-y-4" aria-label="Historique des messages">{page.items.map(m=>
          <li key={m.id} className={cn("w-fit max-w-[90%] rounded-2xl p-3 shadow-sm [overflow-wrap:anywhere]",m.mine?"ml-auto rounded-br-sm bg-[#13355b] text-white":"rounded-bl-sm border bg-card")}>
            <strong className="text-xs" data-no-translate>{m.mine ? "Vous" : m.author}</strong>
            {m.lesson && <p className="my-1 flex gap-1 text-xs"><BookOpen size={15} className="shrink-0"/>{m.lesson}</p>}
            {m.fileName && m.mime && m.bytes && <Attachment name={m.fileName} mime={m.mime}
              bytes={m.bytes} url={url+"&file="+m.id}/>}
            {m.body && <p data-no-translate className="whitespace-pre-wrap py-1 text-sm">{m.body}</p>}
            <span className="flex items-center justify-end gap-1 text-xs opacity-80">{date(m.sent)}
              {!!m.mine && (m.seen ? <><CheckCheck size={14}/> Lu</> : " · Envoyé")}</span>
          </li>)}</ol>}
    </div>
    {below && !cursor && <button onClick={scrollEnd} className="bg-muted py-2 text-sm">Nouveaux messages ↓</button>}
    {cursor ? <button onClick={()=>move(before.slice(0,-1))} className="p-4 underline">Messages plus récents</button> :
    <form className="max-h-[65%] shrink-0 space-y-2 overflow-y-auto border-t p-3" onSubmit={async e=>{
      e.preventDefault();
      if (sending || recording || (!body.trim() && !file)) return;
      busy(true);
      fail("");
      try {
        const payload = {thread:thread.id,body,lessonId:lesson};
        const form = new FormData();
        if (file) {
          Object.entries(payload).forEach(([key,value])=>form.set(key,value));
          form.set("file",file);
        }
        const res = await fetch(api,{method:"POST",headers:file?{"X-Darasa-Upload":"1"}:headers,body:file?form:JSON.stringify(payload)});
        if (res.status===413) return fail(tooLarge);
        if (res.status===415) return fail(unsupported);
        if (!res.ok) {fail(res.status===429?"Trop de messages. Réessayez dans une minute.":"Envoi impossible. Vérifiez votre accès à la formation.");return;}
        edit("");
        choose(null);
        drafts.delete(thread.id);
        clear();
        bottom.current=true;
        refreshMessages();
      } catch {fail("Envoi non confirmé. Vérifiez la conversation avant de réessayer.");}
      finally {busy(false);}
    }}>
      {lesson && <button type="button" onClick={clear} className="text-xs underline">Leçon en cours jointe · Retirer</button>}
      {error && <p role="alert" className="text-sm">{error}</p>}
      <MessageFiles file={file} choose={choose} locked={sending} recording={recording} record={record} error={fail}/>
      <div className="flex items-end gap-2">
        <textarea rows={file?1:2} maxLength={2000} value={body} disabled={sending} aria-label="Votre message" placeholder="Écrire un message…"
          onChange={e=>{edit(e.target.value);drafts.set(thread.id,e.target.value);}}
          className="min-w-0 flex-1 resize-none rounded-xl border bg-background p-3 text-base"/>
        <button aria-label="Envoyer le message" disabled={sending || recording || (!body.trim() && !file) || !page || offline}
          className="shrink-0 rounded-xl bg-orange-400 p-3 text-slate-950 disabled:opacity-50"><Send size={21}/></button>
      </div>
    </form>}
  </div>;
}
