"use client";

import { Academie } from "./landing/academie";
import { MessageBadge } from "./message-notifications";
import { MessagesSquare } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, Download, BookOpen, Plus, Sparkles, Award, Users, Building2 } from "lucide-react";
import type { Course } from "@/lib/types";
import type { LearnerEnrollment } from "@/lib/people-store";
import { countLessons } from "@/lib/demo-data";

type Props = { afficher: (n: number)=>void; cours: Course[]; creer?: () => void; clients?: number; comptes?: number; progression?: (c: Course)=>number };
export function VueCampus({afficher, cours, creer, clients, comptes, progression}: Props) {
  const global = clients !== undefined;
  const messages = progression ? "/student/messages" : "/admin-pro/messages";
  const total = cours.length;
  const valeur = cours.filter(c=>progression ? progression(c)>=100 : c.is_published).length;
  const taux = total ? Math.round(100*valeur/total) : 0;
  const ancre = progression ? (total ? "#mes-cours" : "/formations") : "#courses";
  const liens = [
    {nom: progression ? "Mes cours" : "Cours", href:ancre, n:total, Icon:BookOpen},
    {nom:"Leçons au total",href:ancre,n:cours.reduce((n,c)=>n+countLessons(c),0),Icon:Award},
    ...(global ? [{nom:"Clients PRO",href:"/admin-super/clients",n:clients,Icon:Building2},
      {nom:"Comptes",href:"/admin-super/users",n:comptes,Icon:Users}] : []),
  ];
  const action = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white/10 px-4 text-sm font-semibold hover:bg-white/20";
  return <section className="overflow-hidden rounded-[1.7rem] bg-[#081c34] text-white shadow-lg">
    <div className="flex flex-wrap items-center justify-between gap-5 bg-[radial-gradient(ellipse_at_top_right,#204b70,transparent_70%)] p-5 sm:p-8">
      <div className="min-w-0 space-y-4">
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.16em] text-orange-300"><span className="h-2 w-2 rounded-full bg-orange-400"/>{global ? "Super Admin" : progression ? "Mon espace apprenant" : "Admin PRO"}</p>
        <h1 className="text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl">{global ? "Vue globale" : progression ? "Mes formations" : "Tableau de bord"}</h1>
        <div className="flex flex-wrap gap-2">
          {creer && <button className={action} onClick={creer}><Plus size={16}/>Nouvelle formation</button>}
          {!global && <a href={messages} className={action}><MessagesSquare size={16}/>Messagerie<MessageBadge href={messages}/></a>}
          <Link href={progression ? "/student/certificates" : "/admin-pro/builder"} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#ff943f] px-4 text-sm font-bold text-[#091d31] hover:bg-orange-300">
            {progression ? <Award size={17}/> : <Sparkles size={17}/>}{progression ? "Mes certificats" : "Générer avec l’IA"}
          </Link>
          <Link className={action} href={progression ? "/formations" : "/admin-pro/export"}>{progression ? "Catalogue" : "Export & Embed"}<ArrowUpRight size={15}/></Link>
        </div>
      </div>
      <div className="flex items-center gap-4">
        <div className="hidden xl:block [&_.objet-formation]:size-36"><Academie sujet={global ? "academie" : progression ? "toque" : "livres"}/></div>
        <div className="grid justify-items-center gap-2">
          {!progression && <span className="text-center text-xs font-semibold text-white sm:text-sm">Taux de publication</span>}
          <div className="grid size-20 place-items-center rounded-full sm:size-28" style={{background:"conic-gradient(#ff984d "+taux+"%,#ffffff22 0)"}}>
            <div className="grid h-[84%] w-[84%] place-items-center rounded-full bg-[#102b45] text-xl font-bold sm:text-2xl">{taux} %</div>
          </div>
        </div>
        <div className="grid gap-2 text-sm"><a className="py-1 hover:underline" href={ancre} onClick={()=>afficher(progression?3:1)}><b className="me-1 text-orange-300">{valeur}</b> {progression ? "Terminés" : "Publiés"}</a>
          <a className="py-1 hover:underline" href={ancre} onClick={()=>afficher(progression?4:2)}><b className="me-1">{total-valeur}</b> {progression ? "À terminer" : "Brouillons"}</a></div>
      </div>
    </div>
    <div className={"grid grid-cols-2 gap-px bg-white/10 " + (global ? "sm:grid-cols-4" : "")}>
      {liens.map(({nom,href,n,Icon})=><Link key={nom} href={href} onClick={()=>{if(href===ancre)afficher(0)}} className="flex flex-wrap items-center gap-x-3 gap-y-1 bg-[#112c48] p-4 hover:bg-[#1d4063] sm:px-6">
        <Icon className="text-orange-300" size={18}/><strong className="text-xl">{n}</strong><span className="text-sm text-slate-200">{nom}</span>
      </Link>)}
    </div>
  </section>;
}

export function BilanCours({cours, inscriptions}: {cours: Course[]; inscriptions: LearnerEnrollment[]}) {
  const [tri, choisir] = useState("volume");
  const [tout, etendre] = useState(false);
  const parCours = new Map<string,LearnerEnrollment[]>();
  for (const e of inscriptions) {
    if (!parCours.has(e.course_id)) parCours.set(e.course_id, []);
    parCours.get(e.course_id)!.push(e);
  }
  const lignes = cours.map(c=>{
    const liste = parCours.get(c.id) || [];
    const n = liste.length;
    const finis = liste.filter(e=>e.completed).length;
    const moyenne = n ? Math.round(liste.reduce((s,e)=>s+e.progress,0)/n) : 0;
    const scores = liste.flatMap(e=>e.quiz_score == null ? [] : [e.quiz_score]);
    const quiz = scores.length ? Math.round(scores.reduce((x,y)=>x+y,0)/scores.length) : null;
    return {c,n,finis,moyenne,quiz};
  }).filter(l=>l.n).sort((a,b)=>tri==="progression" ? a.moyenne-b.moyenne : tri==="quiz" ? (a.quiz??101)-(b.quiz??101) : b.n-a.n);
  function exporter() {
    const rows = [["Formation","Inscriptions","Parcours terminés","Progression (%)","Quiz (%)"],
      ...lignes.map(({c,n,finis,moyenne,quiz})=>[c.title,n,finis,moyenne,quiz??""])];
    const csv = rows.map(row=>row.map(v=>'"'+String(v).replace(/^\s*[=+@-]/,"'$&").replace(/"/g,'""')+'"').join(";")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff",csv],{type:"text/csv;charset=utf-8"}));
    a.download = "bilan-formations.csv";
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),10000);
  }
  if (!lignes.length) return null;
  return <section className="rounded-3xl border bg-card p-4 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-bold">Résultats par formation</h2>
      <div className="flex flex-wrap gap-2">
        <select aria-label="Trier" className="max-w-full rounded-xl border bg-background p-2 text-sm" value={tri} onChange={e=>choisir(e.target.value)}>
          <option value="volume">Plus d’inscriptions</option><option value="progression">Progression la plus faible</option><option value="quiz">Score de quiz le plus faible</option>
        </select>
        <button className="flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-bold hover:bg-muted" onClick={exporter}><Download size={16}/>Exporter CSV</button>
      </div>
    </div>
    <div className="mt-4 divide-y">{lignes.slice(0,tout?undefined:4).map(({c,n,finis,moyenne,quiz})=>
      <div key={c.id} className="grid items-center gap-3 py-4 md:grid-cols-[1fr_28%_6rem]">
        <div className="min-w-0"><Link className="font-semibold hover:underline [overflow-wrap:anywhere]" href={"/admin-pro/builder/"+c.id}>{c.title}</Link>
          <p className="text-sm text-muted-foreground">Inscriptions · {n} &nbsp; / &nbsp; Terminés · {finis}</p></div>
        <div><p className="mb-1 flex justify-between text-sm">Progression <b>{moyenne} %</b></p><div className="h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-[#ed7929]" style={{width:moyenne+"%"}}/></div></div>
        <span className="text-sm md:text-end">Quiz <b>{quiz==null?"—":quiz+" %"}</b></span>
      </div>)}</div>
    {lignes.length>4 && <button className="font-semibold text-primary underline" onClick={()=>etendre(!tout)}>{tout?"Réduire":"Tout afficher"}</button>}
  </section>;
}
