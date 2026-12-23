"use client";

import { BilanCours } from "./vue-campus";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, BookOpenCheck, ChartColumn, ClipboardCheck, Search, Users, UserCheck } from "lucide-react";
import type { Course } from "@/lib/types";
import type { Person } from "@/lib/people-store";
import { fetchStudents } from "@/lib/student-service";

const normaliser = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export function useRecherche() {
  const [texte, saisir] = useState("");
  const [filtre, filtrer] = useState(0);
  const [ordre, trier] = useState("initial");
  function selection<T extends { title: string }>(liste: T[], categorie: (c: T) => number | number[], complement?: (c: T) => string) {
    const motif = normaliser(texte);
    const resultat = liste.filter(c => {
      const groupe = categorie(c);
      return (!filtre || (Array.isArray(groupe) ? groupe.includes(filtre) : groupe === filtre)) &&
        normaliser(c.title + " " + (complement?.(c) ?? "")).includes(motif);
    });
    if (ordre === "az") resultat.sort((a,b) => a.title.localeCompare(b.title, "fr", {numeric:true}));
    return resultat;
  }
  function barre(labels: string[], nombre: number) {
    return <div className="mb-5 space-y-3">
      <div className="flex flex-wrap gap-2">
        <label className="flex min-w-0 flex-[1_1_12rem] items-center gap-2 rounded-xl border bg-card px-3 focus-within:ring-2 focus-within:ring-primary">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <input type="search" aria-label="Rechercher une formation" placeholder="Rechercher une formation" value={texte}
            onChange={e => saisir(e.target.value)} className="h-11 min-w-0 flex-1 bg-transparent outline-none" />
        </label>
        <select aria-label="Trier" className="h-11 max-w-full rounded-xl border bg-card px-3 text-sm" value={ordre} onChange={e => trier(e.target.value)}>
          <option value="initial">Ordre par défaut</option><option value="az">Titre A–Z</option>
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {labels.map((l,i) => <button type="button" key={i} aria-pressed={filtre === i} onClick={() => filtrer(i)}
          className="min-h-10 rounded-full border bg-card px-3 text-sm font-medium aria-pressed:border-transparent aria-pressed:bg-[#102b48] aria-pressed:text-white">{l}</button>)}
        <span role="status" className="ms-auto text-sm text-muted-foreground">Résultats · {nombre}</span>
      </div>
      {!nombre && <div className="rounded-xl border border-dashed p-5 text-center">
        <p>Aucun résultat</p>
        <button className="mt-2 font-semibold underline" onClick={() => { saisir(""); filtrer(0); trier("initial"); }}>Réinitialiser</button>
      </div>}
    </div>;
  }
  return { selection, barre, afficher: (n: number) => { saisir(""); filtrer(n); } };
}

export const publication = (c: Course) => c.is_published ? 1 : 2;
export const publications = ["Tous", "Publiés", "Brouillons"];

export function Pilotage({ cours, personnes }: { cours: Course[]; personnes?: Person[] }) {
  const [eleves, definir] = useState<Person[]>();
  const [demandes, compter] = useState<number>();
  const global = personnes !== undefined;
  useEffect(() => {
    let actif = true;
    if (!global) fetchStudents().then(p => { if (actif) definir(p); }).catch(() => {});
    fetch("/api/admin/approvals", { cache: "no-store" })
      .then(r => r.ok ? r.json() : null)
      .then(d => {
        if (actif && d) compter((d.pending?.length ?? 0) + (d.pending_enrollments?.length ?? 0));
      }).catch(() => {});
    return () => { actif = false; };
  }, [global]);
  const etudiants = (personnes ?? eleves)?.filter(p => p.role === "STUDENT");
  const inscrits = etudiants?.flatMap(p => p.enrollments.filter(e => !e.status || e.status === "APPROVED"));
  const moyenne = inscrits?.length ? Math.round(inscrits.reduce((s,e) => s + e.progress, 0) / inscrits.length) : null;
  const base = global ? "/admin-super" : "/admin-pro";
  const liens = [
    { titre: "Demandes à traiter", url: "/approvals", valeur: demandes, Icone: UserCheck },
    { titre: "Étudiants", url: global ? "/users" : "/students", valeur: etudiants?.length, Icone: Users },
    { titre: "Progression moyenne", url: global ? "/users" : "/analytics", valeur: moyenne === null ? null : moyenne + " %", Icone: ChartColumn },
    { titre: "Parcours terminés", url: global ? "/users" : "/analytics", valeur: inscrits?.filter(e => e.completed).length, Icone: BookOpenCheck },
  ];
  return <section className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-bold tracking-tight">Suivi des apprenants</h2>
      <Link href="/admin-pro/exercices" className="inline-flex items-center gap-2 rounded-xl border bg-card px-3 py-2 text-sm font-semibold hover:border-primary">
        <ClipboardCheck size={17} /> Exercices à corriger
      </Link>
    </div>
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {liens.map(({titre,url,valeur,Icone}) => <Link key={titre} href={base + url}
        className="group rounded-2xl border bg-card p-3 transition-colors hover:border-orange-400 sm:p-5">
        <div className="flex justify-between"><Icone className="size-5 text-orange-600" /><ArrowUpRight className="size-4 text-muted-foreground group-hover:text-orange-500"/></div>
        <strong className="mt-3 block text-2xl tabular-nums sm:text-3xl">{valeur ?? "—"}</strong>
        <span className="text-sm text-muted-foreground">{titre}</span>
      </Link>)}
    </div>
    {inscrits && <BilanCours cours={cours} inscriptions={inscrits}/>}
  </section>;
}
