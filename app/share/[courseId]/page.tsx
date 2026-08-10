"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  GraduationCap,
  Layers,
  Lock,
  Package,
} from "lucide-react";
import { useParams } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { downloadCourseScorm } from "@/lib/scorm-export";
import type { Course, CourseModule, Lesson } from "@/lib/types";
import { cn } from "@/lib/utils";

function totalLessons(course: Course) {
  return course.modules.reduce((a: number, m: CourseModule) => a + (m.lessons?.length ?? 0), 0);
}

function ModuleAccordion({ mod, index }: { mod: CourseModule; index: number }) {
  const [open, setOpen] = React.useState(index === 0);
  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left hover:bg-gray-50"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0f1f3d] text-xs font-bold text-white">
            {index + 1}
          </span>
          <span className="font-semibold text-gray-900 truncate">{mod.title}</span>
          <Badge variant="secondary" className="shrink-0 text-[10px]">
            {mod.lessons?.length ?? 0} leçon{(mod.lessons?.length ?? 0) > 1 ? "s" : ""}
          </Badge>
        </div>
        {open ? (
          <ChevronDown className="h-4 w-4 shrink-0 text-gray-400" />
        ) : (
          <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" />
        )}
      </button>

      {open && (
        <ul className="divide-y border-t bg-gray-50/50">
          {(mod.lessons ?? []).map((lesson: Lesson, li: number) => (
            <li key={lesson.id ?? li} className="flex items-center gap-3 px-5 py-3">
              <Lock className="h-3.5 w-3.5 shrink-0 text-gray-300" />
              <span className="flex-1 text-sm text-gray-700 truncate">{lesson.title}</span>
              {lesson.blocks && lesson.blocks.length > 0 && (
                <span className="text-[10px] text-gray-400">{lesson.blocks.length} blocs</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function SharePage() {
  const { courseId } = useParams<{ courseId: string }>();
  const [course, setCourse] = React.useState<Course | null | undefined>(undefined);
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    fetch(`/api/share/${courseId}`)
      .then((r) => r.json())
      .then((d) => setCourse(d.course ?? null))
      .catch(() => setCourse(null));
  }, [courseId]);

  function copyLink() {
    navigator.clipboard.writeText(window.location.href).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  async function downloadPdf() {
    if (!course) return;
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const W = 210;
    let y = 20;

    doc.setFillColor(15, 31, 61);
    doc.rect(0, 0, W, 35, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.text(course.title, 15, 22);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text("AI Darasa — Fiche de formation", 15, 30);
    y = 50;

    if (course.description) {
      doc.setTextColor(60, 60, 60);
      doc.setFont("helvetica", "italic");
      doc.setFontSize(10);
      const lines = doc.splitTextToSize(course.description, W - 30) as string[];
      doc.text(lines, 15, y);
      y += lines.length * 5 + 8;
    }

    doc.setFillColor(243, 244, 246);
    doc.rect(10, y, W - 20, 16, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(30, 30, 30);
    doc.text(`${course.modules.length} module${course.modules.length > 1 ? "s" : ""}`, 18, y + 7);
    doc.text(`${totalLessons(course)} leçon${totalLessons(course) > 1 ? "s" : ""}`, 60, y + 7);
    doc.text(`Lien : ${window.location.href}`, 18, y + 13);
    y += 24;

    for (let mi = 0; mi < course.modules.length; mi++) {
      const mod = course.modules[mi];
      if (y > 260) { doc.addPage(); y = 20; }
      doc.setFillColor(15, 31, 61);
      doc.rect(10, y, W - 20, 9, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(255, 255, 255);
      doc.text(`${mi + 1}. ${mod.title}`, 15, y + 6.2);
      y += 12;

      for (const lesson of mod.lessons ?? []) {
        if (y > 270) { doc.addPage(); y = 20; }
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.setTextColor(60, 60, 60);
        doc.text(`• ${lesson.title}`, 18, y);
        y += 6;
      }
      y += 4;
    }

    doc.save(`${course.title.replace(/\s+/g, "-").toLowerCase()}.pdf`);
  }

  if (course === undefined) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#0f1f3d] border-t-transparent" />
      </div>
    );
  }

  if (course === null) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-gray-50 p-4">
        <GraduationCap className="h-12 w-12 text-gray-300" />
        <p className="text-gray-500">Formation introuvable ou non publiée.</p>
        <Button variant="outline" asChild>
          <Link href="/"><ArrowLeft className="h-4 w-4" /> Accueil</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/90 shadow-sm backdrop-blur-md">
        <div className="mx-auto flex min-h-14 max-w-4xl items-center justify-between gap-3 px-4 py-2">
          <Link href="/" className="shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="AI Darasa" className="h-14 w-auto object-contain" />
          </Link>
          <div className="flex shrink-0 items-center gap-2">
            <Button variant="outline" size="sm" onClick={copyLink} className="gap-1.5">
              {copied ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-green-500" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">
                {copied ? "Copié !" : "Copier le lien"}
              </span>
            </Button>
            <Button size="sm" onClick={downloadPdf} className="gap-1.5 bg-[#0f1f3d] hover:bg-[#162d56] text-white">
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">PDF</span>
            </Button>
            <Button size="sm" variant="outline" onClick={() => course && downloadCourseScorm(course)} className="gap-1.5">
              <Package className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">SCORM</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-8 px-4 py-10">
        <div className={cn(
          "relative h-56 overflow-hidden rounded-2xl bg-gradient-to-br shadow-lg",
          course.cover_gradient ?? "from-violet-500 to-cyan-400"
        )}>
          {course.cover_image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={course.cover_image} alt="" className="absolute inset-0 h-full w-full object-cover" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent" />
          <div className="absolute bottom-5 left-6 right-6">
            <p className="mb-2 text-xs font-medium uppercase tracking-wider text-white/70">Formation</p>
            <h1 className="text-2xl font-bold leading-snug text-white drop-shadow">{course.title}</h1>
          </div>
          {!course.is_published && (
            <Badge variant="warning" className="absolute right-4 top-4">Brouillon</Badge>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          {[
            { icon: Layers, value: course.modules.length, label: "Module", color: "bg-[#0f1f3d]/10", iconColor: "text-[#0f1f3d]" },
            { icon: BookOpen, value: totalLessons(course), label: "Leçon", color: "bg-[#f97316]/10", iconColor: "text-[#f97316]" },
            { icon: GraduationCap, value: "PDF", label: "Téléchargeable", color: "bg-green-50", iconColor: "text-green-600" },
          ].map(({ icon: Icon, value, label, color, iconColor }) => (
            <div key={label} className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white p-4">
              <span className={cn("flex h-10 w-10 items-center justify-center rounded-lg", color)}>
                <Icon className={cn("h-5 w-5", iconColor)} />
              </span>
              <div>
                <p className="text-xl font-bold text-[#0f1f3d]">
                  {typeof value === "number" ? value : value}
                </p>
                <p className="text-xs text-gray-500">
                  {typeof value === "number" ? `${label}${value > 1 ? "s" : ""}` : label}
                </p>
              </div>
            </div>
          ))}
        </div>

        {course.description && (
          <p className="rounded-xl border border-gray-200 bg-white p-5 text-sm leading-relaxed text-gray-600">
            {course.description}
          </p>
        )}

        {course.modules.length > 0 && (
          <section>
            <h2 className="mb-4 text-lg font-bold text-[#0f1f3d]">Programme de la formation</h2>
            <div className="space-y-3">
              {course.modules.map((mod, i) => (
                <ModuleAccordion key={mod.id} mod={mod} index={i} />
              ))}
            </div>
          </section>
        )}

        <div className="rounded-2xl bg-[#0f1f3d] p-8 text-center text-white">
          <h3 className="mb-2 text-xl font-bold">Prêt à commencer ?</h3>
          <p className="mb-5 text-sm text-blue-200">
            {course.price && course.price > 0
              ? `Accès à toutes les leçons pour ${course.price} ${course.currency ?? "€"}.`
              : "Inscrivez-vous gratuitement et accédez à toutes les leçons."}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button asChild className="rounded-full bg-[#f97316] px-6 hover:bg-[#e8650a]">
              <Link href="/register">S&apos;inscrire gratuitement</Link>
            </Button>
            <Button variant="outline" asChild className="rounded-full border-white/30 text-white hover:bg-white/10">
              <Link href="/login">Se connecter</Link>
            </Button>
          </div>
        </div>
      </main>

      <footer className="border-t bg-white py-6 text-center text-xs text-gray-400">
        © {new Date().getFullYear()} AI Darasa — Plateforme LMS propulsée par l&apos;IA
      </footer>
    </div>
  );
}
