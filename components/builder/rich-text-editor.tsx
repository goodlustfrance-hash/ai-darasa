"use client";

import * as React from "react";
import { enTexte } from "@/lib/normaliser-blocs";
import {
  Bold,
  Highlighter,
  Italic,
  Palette,
  RemoveFormatting,
  Strikethrough,
  Type,
  Underline,
} from "lucide-react";
import { FONTS, FONT_CATEGORIES } from "@/lib/fonts";
import { sanitizeHtml } from "@/lib/sanitize";
import { cn } from "@/lib/utils";

// ============================================================
// Éditeur de texte enrichi : sélectionnez quelques lettres, un mot
// ou un paragraphe, puis stylisez uniquement cette sélection
// (police, taille, couleur, surlignage, gras/italique/souligné…).
// ============================================================

const PALETTE = [
  "#000000", "#374151", "#ef4444", "#f97316", "#f59e0b", "#eab308",
  "#84cc16", "#22c55e", "#10b981", "#06b6d4", "#3b82f6", "#6366f1",
  "#8b5cf6", "#a855f7", "#ec4899", "#ffffff",
];

const SIZES = [12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 64];

export function RichTextEditor({
  html,
  plainText,
  onChange,
  placeholder,
  minHeight = 120,
  singleLine = false,
  className,
}: {
  html?: string;
  plainText: string;
  onChange: (next: { html: string; content: string }) => void;
  placeholder?: string;
  minHeight?: number;
  singleLine?: boolean;
  className?: string;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [hasSelection, setHasSelection] = React.useState(false);
  const [openPanel, setOpenPanel] = React.useState<"color" | "highlight" | "font" | "size" | null>(null);

  // Contenu initial : HTML enrichi si présent, sinon texte brut converti
  const initialHtml = React.useMemo(() => {
    if (html) return html;
    // `plainText` peut ne pas être une chaîne : un modèle rend parfois un
    // objet structuré là où le contrat demande du texte. La lecture le remet
    // à plat, mais un cours enregistré avant cette correction rendait la page
    // entière inaccessible sur « a.split is not a function ». Un composant
    // d'affichage ne doit pas pouvoir faire tomber l'éditeur.
    return enTexte(plainText)
      .split("\n\n")
      .map((p) => `<p>${escapeHtml(p)}</p>`)
      .join("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    if (ref.current && ref.current.innerHTML !== initialHtml) {
      ref.current.innerHTML = initialHtml;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function commit() {
    const el = ref.current;
    if (!el) return;
    const clean = sanitizeHtml(el.innerHTML);
    onChange({ html: clean, content: el.innerText });
  }

  /** Vérifie qu'une sélection existe à l'intérieur de l'éditeur. */
  function selectionInside(): Range | null {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
    const range = sel.getRangeAt(0);
    if (!ref.current?.contains(range.commonAncestorContainer)) return null;
    return range;
  }

  React.useEffect(() => {
    function onSelChange() {
      setHasSelection(Boolean(selectionInside()));
    }
    document.addEventListener("selectionchange", onSelChange);
    return () => document.removeEventListener("selectionchange", onSelChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Applique un style CSS à la portion de texte sélectionnée. */
  function styleSelection(css: Record<string, string>) {
    const range = selectionInside();
    if (!range) return;
    const span = document.createElement("span");
    Object.entries(css).forEach(([k, v]) => span.style.setProperty(k, v));
    try {
      const contents = range.extractContents();
      span.appendChild(contents);
      range.insertNode(span);
      // Re-sélectionne la portion stylée
      const sel = window.getSelection();
      sel?.removeAllRanges();
      const r = document.createRange();
      r.selectNodeContents(span);
      sel?.addRange(r);
    } catch {
      /* sélection non découpable : ignorée */
    }
    commit();
  }

  /** Commandes natives (bascule propre gras/italique/souligné). */
  function exec(cmd: string) {
    if (!selectionInside()) return;
    document.execCommand("styleWithCSS", false, "true");
    document.execCommand(cmd);
    commit();
  }

  function clearFormatting() {
    const range = selectionInside();
    if (!range) return;
    const text = range.toString();
    range.deleteContents();
    range.insertNode(document.createTextNode(text));
    commit();
  }

  const toolbarDisabled = !hasSelection;

  return (
    <div className={cn("space-y-2", className)}>
      {/* Barre d'outils de sélection */}
      <div
        className={cn(
          "flex flex-wrap items-center gap-1 rounded-lg border p-1.5 transition-opacity",
          toolbarDisabled ? "opacity-50" : "opacity-100"
        )}
        onMouseDown={(e) => e.preventDefault()} // préserve la sélection
      >
        {[
          { cmd: "bold", icon: Bold, label: "Gras" },
          { cmd: "italic", icon: Italic, label: "Italique" },
          { cmd: "underline", icon: Underline, label: "Souligné" },
          { cmd: "strikeThrough", icon: Strikethrough, label: "Barré" },
        ].map((b) => (
          <button
            key={b.cmd}
            type="button"
            title={b.label}
            disabled={toolbarDisabled}
            onClick={() => exec(b.cmd)}
            className="flex h-7 w-7 items-center justify-center rounded hover:bg-secondary disabled:cursor-not-allowed"
          >
            <b.icon className="h-3.5 w-3.5" />
          </button>
        ))}

        <span className="mx-1 h-5 w-px bg-border" />

        {/* Police */}
        <PanelButton
          icon={Type}
          label="Police"
          open={openPanel === "font"}
          disabled={toolbarDisabled}
          onToggle={() => setOpenPanel(openPanel === "font" ? null : "font")}
        >
          <div className="max-h-64 w-56 overflow-y-auto p-1">
            {FONT_CATEGORIES.map((cat) => (
              <div key={cat}>
                <p className="px-2 pb-0.5 pt-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {cat}
                </p>
                {FONTS.filter((f) => f.category === cat && f.value).map((f) => (
                  <button
                    key={f.label}
                    type="button"
                    onClick={() => {
                      styleSelection({ "font-family": f.value });
                      setOpenPanel(null);
                    }}
                    style={{ fontFamily: f.value }}
                    className="block w-full rounded px-2 py-1.5 text-left text-sm hover:bg-secondary"
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </PanelButton>

        {/* Taille */}
        <PanelButton
          label="Taille"
          text="Aa"
          open={openPanel === "size"}
          disabled={toolbarDisabled}
          onToggle={() => setOpenPanel(openPanel === "size" ? null : "size")}
        >
          <div className="grid w-40 grid-cols-3 gap-1 p-1.5">
            {SIZES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  styleSelection({ "font-size": `${s}px` });
                  setOpenPanel(null);
                }}
                className="rounded px-2 py-1 text-xs hover:bg-secondary"
              >
                {s}px
              </button>
            ))}
          </div>
        </PanelButton>

        {/* Couleur du texte */}
        <PanelButton
          icon={Palette}
          label="Couleur du texte"
          open={openPanel === "color"}
          disabled={toolbarDisabled}
          onToggle={() => setOpenPanel(openPanel === "color" ? null : "color")}
        >
          <ColorGrid
            onPick={(c) => {
              styleSelection({ color: c });
              setOpenPanel(null);
            }}
          />
        </PanelButton>

        {/* Surlignage */}
        <PanelButton
          icon={Highlighter}
          label="Surlignage"
          open={openPanel === "highlight"}
          disabled={toolbarDisabled}
          onToggle={() => setOpenPanel(openPanel === "highlight" ? null : "highlight")}
        >
          <ColorGrid
            onPick={(c) => {
              styleSelection({ "background-color": c });
              setOpenPanel(null);
            }}
          />
        </PanelButton>

        <span className="mx-1 h-5 w-px bg-border" />

        <button
          type="button"
          title="Effacer la mise en forme de la sélection"
          disabled={toolbarDisabled}
          onClick={clearFormatting}
          className="flex h-7 w-7 items-center justify-center rounded hover:bg-secondary disabled:cursor-not-allowed"
        >
          <RemoveFormatting className="h-3.5 w-3.5" />
        </button>

        {toolbarDisabled && (
          <span className="ml-auto pr-1 text-[11px] text-muted-foreground">
            Sélectionnez du texte pour le styliser
          </span>
        )}
      </div>

      {/* Zone d'édition */}
      <div
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline={!singleLine}
        data-placeholder={placeholder}
        onInput={commit}
        onBlur={commit}
        onKeyDown={(e) => {
          if (singleLine && e.key === "Enter") e.preventDefault();
        }}
        onPaste={(e) => {
          // Colle en texte brut pour éviter d'importer des styles parasites
          e.preventDefault();
          const text = e.clipboardData.getData("text/plain");
          document.execCommand("insertText", false, text);
        }}
        className={cn(
          "rich-editor w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm leading-relaxed",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background",
          "empty:before:text-muted-foreground empty:before:content-[attr(data-placeholder)]"
        )}
        style={{ minHeight }}
      />
    </div>
  );
}

function PanelButton({
  icon: Icon,
  text,
  label,
  open,
  disabled,
  onToggle,
  children,
}: {
  icon?: React.ElementType;
  text?: string;
  label: string;
  open: boolean;
  disabled?: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="relative">
      <button
        type="button"
        title={label}
        disabled={disabled}
        onClick={onToggle}
        className={cn(
          "flex h-7 min-w-7 items-center justify-center rounded px-1.5 text-xs font-semibold hover:bg-secondary disabled:cursor-not-allowed",
          open && "bg-secondary"
        )}
      >
        {Icon ? <Icon className="h-3.5 w-3.5" /> : text}
      </button>
      {open && (
        <div className="absolute left-0 top-9 z-50 rounded-lg border bg-popover shadow-xl">
          {children}
        </div>
      )}
    </div>
  );
}

function ColorGrid({ onPick }: { onPick: (color: string) => void }) {
  return (
    <div className="w-48 p-2">
      <div className="grid grid-cols-8 gap-1">
        {PALETTE.map((c) => (
          <button
            key={c}
            type="button"
            title={c}
            onClick={() => onPick(c)}
            style={{ background: c }}
            className="h-5 w-5 rounded border transition-transform hover:scale-110"
          />
        ))}
      </div>
      <div className="mt-2 flex items-center gap-2 border-t pt-2">
        <input
          type="color"
          onChange={(e) => onPick(e.target.value)}
          className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
        />
        <span className="text-[11px] text-muted-foreground">Couleur libre</span>
      </div>
    </div>
  );
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
