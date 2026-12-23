"use client";

import { useRef, useState } from "react";
import { Download, Printer, X } from "lucide-react";
import { fetchCourse } from "@/lib/course-service";
import { origineCanonique } from "@/lib/origine";
import { useBranding } from "@/components/branding-provider";
import { Button } from "@/components/ui/button";
import type { Course } from "@/lib/types";

export function SupportCours({ cours, organisme }: { cours: Course | string; organisme?: string }) {
  const { branding } = useBranding();
  const [attente, charger] = useState(false);
  const [erreur, signaler] = useState(false);
  const [documentHtml, ouvrir] = useState("");
  const [pret, activer] = useState(false);
  const cadre = useRef<HTMLIFrameElement>(null);
  const dialogue = useRef<HTMLDialogElement>(null);
  async function preparer(imprimer: boolean) {
    charger(true);
    signaler(false);
    try {
      const [formation, { supportPapier }] = await Promise.all([
        typeof cours === "string" ? fetchCourse(cours) : cours,
        import("@/lib/course-export"),
      ]);
      if (!formation) throw Error();
      const html = supportPapier(formation, origineCanonique(), organisme || branding.name);
      if (imprimer) {
        activer(false);
        ouvrir(html);
        dialogue.current?.showModal();
      } else {
        const lien = document.createElement("a");
        lien.download = (formation.title.replace(/[\\/:*?"<>|]/g, "-").slice(0,100) || "formation") + ".html";
        lien.href = URL.createObjectURL(new Blob([html], {type:"text/html;charset=utf-8"}));
        lien.click();
        setTimeout(() => URL.revokeObjectURL(lien.href), 60000);
      }
    } catch { signaler(true); }
    finally { charger(false); }
  }
  return <div className="flex w-full flex-wrap gap-2 pt-2">
    <Button size="sm" variant="outline" disabled={attente} className="flex-1 text-xs" onClick={()=>preparer(false)}>
      <Download size={15}/> Télécharger HTML
    </Button>
    <Button size="sm" disabled={attente} className="flex-1 text-xs" onClick={()=>preparer(true)}>
      <Printer size={15}/> Imprimer / PDF
    </Button>
    {erreur && <p role="alert" className="text-sm text-destructive">Chargement impossible.</p>}
    <dialog ref={dialogue} onClose={()=>ouvrir("")} aria-label="Imprimer / PDF"
      className="fixed inset-0 m-auto h-[92dvh] w-[56rem] max-w-[96vw] overflow-hidden rounded-2xl bg-white p-0 shadow-xl backdrop:bg-slate-950/60">
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between bg-slate-100 p-3">
          <Button disabled={!pret} onClick={()=>cadre.current?.contentWindow?.print()}><Printer/> Imprimer / PDF</Button>
          <Button variant="outline" size="icon" aria-label="Fermer" onClick={()=>dialogue.current?.close()}><X/></Button>
        </div>
        {documentHtml && <iframe ref={cadre} onLoad={()=>activer(true)} title="Imprimer / PDF"
          sandbox="allow-same-origin allow-modals" className="w-full flex-1 border-0" srcDoc={documentHtml}/>}
      </div>
    </dialog>
  </div>;
}
