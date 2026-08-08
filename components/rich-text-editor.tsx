"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

const FONT_FAMILIES = [
  { label: "Défaut",   value: "" },
  { label: "Arial",    value: "Arial, sans-serif" },
  { label: "Georgia",  value: "Georgia, serif" },
  { label: "Courier",  value: "'Courier New', monospace" },
  { label: "Times",    value: "'Times New Roman', serif" },
  { label: "Verdana",  value: "Verdana, sans-serif" },
  { label: "Trebuchet", value: "'Trebuchet MS', sans-serif" },
];

const FONT_SIZES = ["11", "13", "16", "18", "20", "24", "28", "32", "40", "48"];

const TEXT_COLORS = [
  "#0f1f3d", "#374151", "#6b7280", "#000000",
  "#f97316", "#ef4444", "#22c55e", "#3b82f6",
  "#a855f7", "#eab308", "#ffffff",
];

interface RichTextEditorProps {
  initialValue: string;
  onChange: (html: string) => void;
}

export function RichTextEditor({ initialValue, onChange }: RichTextEditorProps) {
  const editorRef = React.useRef<HTMLDivElement>(null);
  const [bold, setBold]         = React.useState(false);
  const [italic, setItalic]     = React.useState(false);
  const [underline, setUnder]   = React.useState(false);
  const [strike, setStrike]     = React.useState(false);

  React.useEffect(() => {
    if (editorRef.current) {
      editorRef.current.innerHTML = initialValue || "";
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function exec(cmd: string, val?: string) {
    editorRef.current?.focus();
    document.execCommand(cmd, false, val ?? undefined);
    refresh();
    emit();
  }

  function refresh() {
    setBold(document.queryCommandState("bold"));
    setItalic(document.queryCommandState("italic"));
    setUnder(document.queryCommandState("underline"));
    setStrike(document.queryCommandState("strikeThrough"));
  }

  function applyFontSize(px: string) {
    editorRef.current?.focus();
    document.execCommand("fontSize", false, "7");
    editorRef.current?.querySelectorAll('font[size="7"]').forEach(el => {
      const span = document.createElement("span");
      span.style.fontSize = px + "px";
      while (el.firstChild) span.appendChild(el.firstChild);
      el.parentNode?.replaceChild(span, el);
    });
    emit();
  }

  function applyFont(family: string) {
    editorRef.current?.focus();
    if (family) {
      document.execCommand("fontName", false, family);
    }
    emit();
  }

  function emit() {
    onChange(editorRef.current?.innerHTML ?? "");
  }

  return (
    <div className="overflow-hidden rounded-xl border border-gray-200">
      {/* Barre d'outils */}
      <div className="flex flex-wrap items-center gap-1 border-b border-gray-200 bg-gray-50 p-1.5">

        {/* Police */}
        <select
          defaultValue=""
          onChange={e => applyFont(e.target.value)}
          className="h-7 rounded border border-gray-200 bg-white px-1 text-xs"
        >
          {FONT_FAMILIES.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
        </select>

        {/* Taille */}
        <select
          defaultValue="16"
          onChange={e => applyFontSize(e.target.value)}
          className="h-7 w-[68px] rounded border border-gray-200 bg-white px-1 text-xs"
        >
          {FONT_SIZES.map(s => <option key={s} value={s}>{s}px</option>)}
        </select>

        <Sep />

        <Btn active={bold}    title="Gras (Ctrl+B)"    onClick={() => exec("bold")}>
          <span className="font-extrabold">G</span>
        </Btn>
        <Btn active={italic}  title="Italique (Ctrl+I)" onClick={() => exec("italic")}>
          <span className="italic font-serif">I</span>
        </Btn>
        <Btn active={underline} title="Souligné (Ctrl+U)" onClick={() => exec("underline")}>
          <span className="underline">S</span>
        </Btn>
        <Btn active={strike} title="Barré" onClick={() => exec("strikeThrough")}>
          <span className="line-through">B</span>
        </Btn>

        <Sep />

        <Btn active={false} title="Aligner à gauche"  onClick={() => exec("justifyLeft")}>   ≡←</Btn>
        <Btn active={false} title="Centrer"           onClick={() => exec("justifyCenter")}> ≡↔</Btn>
        <Btn active={false} title="Aligner à droite"  onClick={() => exec("justifyRight")}>  ≡→</Btn>
        <Btn active={false} title="Liste à puces"     onClick={() => exec("insertUnorderedList")}>• —</Btn>

        <Sep />

        {/* Palette de couleurs */}
        <div className="flex flex-wrap gap-0.5">
          {TEXT_COLORS.map(c => (
            <button
              key={c}
              type="button"
              title={c}
              onMouseDown={e => { e.preventDefault(); exec("foreColor", c); }}
              className="h-5 w-5 rounded-full border border-gray-300 transition-transform hover:scale-125"
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
      </div>

      {/* Zone de texte */}
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        onInput={emit}
        onKeyUp={refresh}
        onMouseUp={refresh}
        className="min-h-[140px] p-3 text-sm leading-relaxed text-gray-700 focus:outline-none"
      />
    </div>
  );
}

function Sep() {
  return <div className="h-5 w-px bg-gray-300 mx-0.5" />;
}

function Btn({
  active, title, onClick, children,
}: {
  active: boolean;
  title: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      onMouseDown={e => { e.preventDefault(); onClick(); }}
      className={cn(
        "flex h-7 min-w-[28px] items-center justify-center rounded px-1 text-xs transition-colors",
        active
          ? "bg-[#0f1f3d] text-white"
          : "text-gray-600 hover:bg-gray-200"
      )}
    >
      {children}
    </button>
  );
}
