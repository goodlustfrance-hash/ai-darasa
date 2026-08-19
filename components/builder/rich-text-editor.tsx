"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { enTexte } from "@/lib/normaliser-blocs";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Highlighter,
  Image as ImageIcon,
  Indent,
  Italic,
  Link2,
  List,
  ListOrdered,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  Outdent,
  Palette,
  Redo2,
  RemoveFormatting,
  Smile,
  Strikethrough,
  Table as TableIcon,
  Type,
  Underline,
  Undo2,
  X,
} from "lucide-react";
import { FONTS, FONT_CATEGORIES } from "@/lib/fonts";
import { uploadFile } from "@/lib/media-upload";
import { sanitizeHtml } from "@/lib/sanitize";
import { cn } from "@/lib/utils";

// ============================================================
// Éditeur de texte enrichi du Course Builder.
//
// Il ne savait que styliser une SÉLECTION : police, taille, couleur,
// surlignage, gras. Tout le reste — une liste à puces, un tableau, une
// image au milieu d'un paragraphe, un lien — obligeait à sortir du bloc
// texte et à en empiler d'autres, ou n'était tout simplement pas possible.
//
// Deux familles de commandes cohabitent ici, et la distinction explique
// toute la barre d'outils :
//
//   · celles qui agissent sur le PARAGRAPHE où se trouve le curseur —
//     format, alignement, listes, retraits, insertions. Elles n'ont besoin
//     de rien d'autre que d'un curseur posé quelque part.
//
//   · celles qui habillent une PORTION de texte — police, taille, couleur,
//     surlignage, effacement. Sans sélection, elles ne veulent rien dire :
//     elles restent grisées, et le disent.
//
// L'ancienne version grisait la barre ENTIÈRE faute de sélection. Insérer
// un tableau devenait impossible dans un bloc vide — il n'y a rien à
// sélectionner dans un bloc vide.
// ============================================================

const PALETTE = [
  "#000000", "#374151", "#ef4444", "#f97316", "#f59e0b", "#eab308",
  "#84cc16", "#22c55e", "#10b981", "#06b6d4", "#3b82f6", "#6366f1",
  "#8b5cf6", "#a855f7", "#ec4899", "#ffffff",
];

const SIZES = [12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 64];

const FORMATS: { valeur: string; label: string }[] = [
  { valeur: "p", label: "Paragraphe" },
  { valeur: "h1", label: "Titre 1" },
  { valeur: "h2", label: "Titre 2" },
  { valeur: "h3", label: "Titre 3" },
  { valeur: "h4", label: "Titre 4" },
  { valeur: "blockquote", label: "Citation" },
  { valeur: "pre", label: "Bloc de code" },
];

/**
 * Émoticônes proposées.
 *
 * Une liste courte et choisie plutôt que le catalogue Unicode complet :
 * dans un support de formation, on annote, on avertit, on félicite — on ne
 * cherche pas le drapeau des Kiribati.
 */
const EMOJIS: { titre: string; liste: string[] }[] = [
  { titre: "Repères", liste: ["✅", "❌", "⚠️", "❗", "❓", "💡", "📌", "🔍", "⭐", "🎯", "🔑", "📝"] },
  { titre: "Formation", liste: ["📚", "🎓", "🧠", "👩‍🏫", "👨‍🏫", "🗂️", "📊", "📈", "🧩", "🛠️", "⏱️", "🏆"] },
  { titre: "Sécurité", liste: ["🦺", "⛑️", "🧯", "🚧", "🚫", "🩺", "🔒", "👀", "🚨", "☢️", "🧤", "🥽"] },
  { titre: "Visages", liste: ["🙂", "😀", "😉", "🤔", "👍", "👏", "🙌", "🤝", "💪", "🙏", "😊", "🎉"] },
];

type Panneau = "color" | "highlight" | "font" | "size" | "emoji" | "table" | null;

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
  /** Titre : une seule ligne, donc pas de listes ni de tableaux. */
  singleLine?: boolean;
  className?: string;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [hasSelection, setHasSelection] = React.useState(false);
  const [openPanel, setOpenPanel] = React.useState<Panneau>(null);
  const [pleinEcran, setPleinEcran] = React.useState(false);
  const [dialogue, setDialogue] = React.useState<"lien" | "image" | null>(null);
  const [format, setFormat] = React.useState("p");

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

  /** Le curseur est-il dans l'éditeur, sélection ou non ? */
  function curseurDedans(): boolean {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return false;
    return Boolean(ref.current?.contains(sel.getRangeAt(0).commonAncestorContainer));
  }

  /**
   * Position mémorisée avant l'ouverture d'une fenêtre.
   *
   * Cliquer dans un champ de saisie déplace le curseur hors de l'éditeur :
   * sans cette mémoire, le lien ou l'image atterrissaient à la fin du bloc
   * au lieu de l'endroit visé.
   */
  const memoire = React.useRef<Range | null>(null);

  function memoriser() {
    const sel = window.getSelection();
    memoire.current =
      sel && sel.rangeCount > 0 && ref.current?.contains(sel.getRangeAt(0).commonAncestorContainer)
        ? sel.getRangeAt(0).cloneRange()
        : null;
  }

  function restaurer() {
    ref.current?.focus();
    const range = memoire.current;
    if (!range) return;
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
  }

  React.useEffect(() => {
    function onSelChange() {
      setHasSelection(Boolean(selectionInside()));
      // Le sélecteur de format doit refléter le paragraphe courant, sinon il
      // affiche « Paragraphe » alors que le curseur est dans un titre.
      if (curseurDedans()) {
        try {
          const bloc = String(document.queryCommandValue("formatBlock") || "p").toLowerCase();
          setFormat(FORMATS.some((f) => f.valeur === bloc) ? bloc : "p");
        } catch {
          /* commande non gérée : on garde la valeur précédente */
        }
      }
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

  /**
   * Commande d'édition native.
   *
   * `styleWithCSS` produit des `<span style>` plutôt que des `<font>` :
   * c'est ce que le nettoyeur sait conserver.
   */
  function exec(cmd: string, valeur?: string) {
    ref.current?.focus();
    if (!curseurDedans()) {
      // Curseur ailleurs : on repart de la fin du contenu plutôt que de ne
      // rien faire — un bouton qui ne réagit pas passe pour cassé.
      const sel = window.getSelection();
      const r = document.createRange();
      if (ref.current) {
        r.selectNodeContents(ref.current);
        r.collapse(false);
        sel?.removeAllRanges();
        sel?.addRange(r);
      }
    }
    try {
      document.execCommand("styleWithCSS", false, "true");
      document.execCommand(cmd, false, valeur);
    } catch {
      /* commande refusée par le navigateur */
    }
    commit();
  }

  /** Insère du HTML à l'emplacement du curseur. */
  function inserer(html: string) {
    restaurer();
    exec("insertHTML", html);
  }

  function clearFormatting() {
    const range = selectionInside();
    if (!range) return;
    const text = range.toString();
    range.deleteContents();
    range.insertNode(document.createTextNode(text));
    commit();
  }

  function insererTableau(lignes: number, colonnes: number) {
    const cellule = `<td style="border: 1px solid #d1d5db; padding: 6px 10px"><br></td>`;
    const entete = `<th style="border: 1px solid #d1d5db; padding: 6px 10px; background-color: #f3f4f6; text-align: left"><br></th>`;
    const corps = Array.from({ length: lignes }, (_, i) =>
      `<tr>${Array.from({ length: colonnes }, () => (i === 0 ? entete : cellule)).join("")}</tr>`
    ).join("");
    inserer(
      `<table style="width: 100%; border-collapse: collapse"><tbody>${corps}</tbody></table><p><br></p>`
    );
  }

  const sansSelection = !hasSelection;

  // ── Rendu ────────────────────────────────────────────────────────────────
  const editeur = (
    <div
      className={cn(
        "space-y-2",
        pleinEcran && "fixed inset-0 z-[70] flex flex-col overflow-auto bg-background p-4",
        className
      )}
    >
      {/* Barre d'outils */}
      <div
        className="flex flex-wrap items-center gap-0.5 rounded-lg border p-1.5"
        onMouseDown={(e) => {
          // Préserve la sélection : cliquer sur un bouton ne doit pas sortir
          // le curseur du texte.
          if (!(e.target as HTMLElement).closest("input, select, textarea")) {
            e.preventDefault();
          }
        }}
      >
        <Outil icone={Undo2} label="Annuler" onClick={() => exec("undo")} />
        <Outil icone={Redo2} label="Rétablir" onClick={() => exec("redo")} />

        <Separateur />

        {!singleLine && (
          <>
            <select
              value={format}
              onChange={(e) => {
                setFormat(e.target.value);
                exec("formatBlock", `<${e.target.value}>`);
              }}
              title="Format du paragraphe"
              className="h-7 rounded border bg-transparent px-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-ring"
            >
              {FORMATS.map((f) => (
                <option key={f.valeur} value={f.valeur}>
                  {f.label}
                </option>
              ))}
            </select>
            <Separateur />
          </>
        )}

        <Outil icone={Bold} label="Gras" onClick={() => exec("bold")} />
        <Outil icone={Italic} label="Italique" onClick={() => exec("italic")} />
        <Outil icone={Underline} label="Souligné" onClick={() => exec("underline")} />
        <Outil icone={Strikethrough} label="Barré" onClick={() => exec("strikeThrough")} />

        <Separateur />

        <Outil icone={AlignLeft} label="Aligner à gauche" onClick={() => exec("justifyLeft")} />
        <Outil icone={AlignCenter} label="Centrer" onClick={() => exec("justifyCenter")} />
        <Outil icone={AlignRight} label="Aligner à droite" onClick={() => exec("justifyRight")} />
        <Outil icone={AlignJustify} label="Justifier" onClick={() => exec("justifyFull")} />

        {!singleLine && (
          <>
            <Separateur />
            <Outil icone={List} label="Liste à puces" onClick={() => exec("insertUnorderedList")} />
            <Outil icone={ListOrdered} label="Liste numérotée" onClick={() => exec("insertOrderedList")} />
            <Outil icone={Outdent} label="Diminuer le retrait" onClick={() => exec("outdent")} />
            <Outil icone={Indent} label="Augmenter le retrait" onClick={() => exec("indent")} />
          </>
        )}

        <Separateur />

        <Outil
          icone={Link2}
          label="Insérer un lien"
          onClick={() => {
            memoriser();
            setDialogue("lien");
          }}
        />

        {!singleLine && (
          <>
            <Outil
              icone={ImageIcon}
              label="Insérer une image"
              onClick={() => {
                memoriser();
                setDialogue("image");
              }}
            />

            <PanelButton
              icone={TableIcon}
              label="Insérer un tableau"
              open={openPanel === "table"}
              onToggle={() => {
                memoriser();
                setOpenPanel(openPanel === "table" ? null : "table");
              }}
            >
              <GrilleTableau
                onPick={(l, c) => {
                  setOpenPanel(null);
                  insererTableau(l, c);
                }}
              />
            </PanelButton>

            <Outil
              icone={Minus}
              label="Ligne de séparation"
              onClick={() => exec("insertHorizontalRule")}
            />
          </>
        )}

        <PanelButton
          icone={Smile}
          label="Émoticônes"
          open={openPanel === "emoji"}
          onToggle={() => {
            memoriser();
            setOpenPanel(openPanel === "emoji" ? null : "emoji");
          }}
        >
          <div className="max-h-[min(22rem,60vh)] w-72 overflow-y-auto p-2">
            {EMOJIS.map((groupe) => (
              <div key={groupe.titre} className="mb-2 last:mb-0">
                <p className="px-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {groupe.titre}
                </p>
                <div className="grid grid-cols-6 gap-0.5">
                  {groupe.liste.map((e) => (
                    <button
                      key={e}
                      type="button"
                      onClick={() => {
                        setOpenPanel(null);
                        restaurer();
                        exec("insertText", e);
                      }}
                      className="rounded p-1 text-lg leading-none hover:bg-secondary"
                    >
                      {e}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </PanelButton>

        <Separateur />

        {/* ── À partir d'ici : commandes qui exigent une sélection ── */}

        <PanelButton
          icone={Type}
          label="Police"
          open={openPanel === "font"}
          disabled={sansSelection}
          onToggle={() => setOpenPanel(openPanel === "font" ? null : "font")}
        >
          <div className="max-h-[min(22rem,60vh)] w-56 overflow-y-auto p-1">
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

        <PanelButton
          label="Taille"
          texte="Aa"
          open={openPanel === "size"}
          disabled={sansSelection}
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

        <PanelButton
          icone={Palette}
          label="Couleur du texte"
          open={openPanel === "color"}
          disabled={sansSelection}
          onToggle={() => setOpenPanel(openPanel === "color" ? null : "color")}
        >
          <ColorGrid
            onPick={(c) => {
              styleSelection({ color: c });
              setOpenPanel(null);
            }}
          />
        </PanelButton>

        <PanelButton
          icone={Highlighter}
          label="Surlignage"
          open={openPanel === "highlight"}
          disabled={sansSelection}
          onToggle={() => setOpenPanel(openPanel === "highlight" ? null : "highlight")}
        >
          <ColorGrid
            onPick={(c) => {
              styleSelection({ "background-color": c });
              setOpenPanel(null);
            }}
          />
        </PanelButton>

        <Outil
          icone={RemoveFormatting}
          label="Effacer la mise en forme de la sélection"
          disabled={sansSelection}
          onClick={clearFormatting}
        />

        <span className="ml-auto flex items-center gap-0.5">
          {sansSelection && (
            <span className="hidden pr-1 text-[11px] text-muted-foreground sm:inline">
              Sélectionnez du texte pour l&apos;habiller
            </span>
          )}
          <Outil
            icone={pleinEcran ? Minimize2 : Maximize2}
            label={pleinEcran ? "Quitter le plein écran" : "Plein écran"}
            onClick={() => setPleinEcran((v) => !v)}
          />
        </span>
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
        onPaste={async (e) => {
          // Une image copiée depuis un document ou une capture d'écran arrive
          // dans le presse-papier comme fichier : la coller en texte brut la
          // faisait disparaître sans un mot.
          const fichier = Array.from(e.clipboardData.files).find((f) =>
            f.type.startsWith("image/")
          );
          if (fichier) {
            e.preventDefault();
            memoriser();
            try {
              const importe = await uploadFile(fichier);
              inserer(
                `<img src="${escapeAttr(importe.url)}" alt="" style="max-width: 100%; height: auto" />`
              );
            } catch (err) {
              alert(err instanceof Error ? err.message : "Cette image n'a pas pu être importée.");
            }
            return;
          }
          // Texte : collé sans mise en forme, pour ne pas importer les styles
          // du site d'origine.
          e.preventDefault();
          document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
        }}
        className={cn(
          "rich-editor w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm leading-relaxed",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background",
          "empty:before:text-muted-foreground empty:before:content-[attr(data-placeholder)]",
          pleinEcran && "flex-1 overflow-y-auto"
        )}
        style={{ minHeight: pleinEcran ? undefined : minHeight }}
      />

      {dialogue === "lien" && (
        <DialogueLien
          onFermer={() => setDialogue(null)}
          onValider={(url, texte, nouvelOnglet) => {
            setDialogue(null);
            const cible = nouvelOnglet ? ` target="_blank" rel="noopener noreferrer"` : "";
            const libelle = texte || memoire.current?.toString() || url;
            inserer(`<a href="${escapeAttr(url)}"${cible}>${escapeHtml(libelle)}</a>`);
          }}
          texteInitial={memoire.current?.toString() ?? ""}
        />
      )}

      {dialogue === "image" && (
        <DialogueImage
          onFermer={() => setDialogue(null)}
          onValider={(url, alt, largeur) => {
            setDialogue(null);
            const style = `max-width: 100%; height: auto${largeur ? `; width: ${largeur}px` : ""}`;
            inserer(`<img src="${escapeAttr(url)}" alt="${escapeAttr(alt)}" style="${style}" />`);
          }}
        />
      )}
    </div>
  );

  return editeur;
}

// ─── Petits éléments de la barre ──────────────────────────────

function Outil({
  icone: Icone,
  label,
  disabled,
  onClick,
}: {
  icone: React.ElementType;
  label: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex h-7 w-7 items-center justify-center rounded hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
    >
      <Icone className="h-3.5 w-3.5" />
    </button>
  );
}

function Separateur() {
  return <span className="mx-1 h-5 w-px bg-border" />;
}

/**
 * Bouton ouvrant un panneau (émoticônes, tableau, couleurs, police…).
 *
 * Le panneau est déporté dans `document.body` et positionné en `fixed`.
 * Deux défauts le rendaient inutilisable autrement :
 *
 *   · il était ROGNÉ. Posé en `absolute` dans la barre d'outils, il se
 *     faisait couper par le cadre du bloc, qui masque ce qui déborde. La
 *     grille d'émojis sortait du carré et disparaissait au bord.
 *
 *   · il était TRANSPARENT. Son fond venait de `bg-popover`, une classe
 *     qui n'existe pas dans ce projet — ni la couleur dans la configuration
 *     Tailwind, ni la variable CSS. Elle ne produisait donc aucun fond, et
 *     le texte de la leçon se lisait au travers.
 *
 * Étant hors de la barre d'outils, le panneau doit empêcher lui-même la
 * perte du curseur au clic : sans quoi la sélection à habiller disparaît
 * avant que la couleur ne soit appliquée.
 */
function PanelButton({
  icone: Icone,
  texte,
  label,
  open,
  disabled,
  onToggle,
  children,
}: {
  icone?: React.ElementType;
  texte?: string;
  label: string;
  open: boolean;
  disabled?: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  const boutonRef = React.useRef<HTMLButtonElement>(null);
  const panneauRef = React.useRef<HTMLDivElement>(null);
  const [pos, setPos] = React.useState<{ top: number; left: number } | null>(null);

  // Placement : sous le bouton, puis rabattu s'il sort de l'écran.
  React.useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    const placer = () => {
      const b = boutonRef.current?.getBoundingClientRect();
      const p = panneauRef.current?.getBoundingClientRect();
      if (!b) return;
      const largeur = p?.width ?? 260;
      const hauteur = p?.height ?? 240;
      const marge = 8;
      let left = b.left;
      let top = b.bottom + 6;
      if (left + largeur > window.innerWidth - marge) {
        left = Math.max(marge, window.innerWidth - largeur - marge);
      }
      // Pas la place dessous : on passe au-dessus du bouton.
      if (top + hauteur > window.innerHeight - marge) {
        top = Math.max(marge, b.top - hauteur - 6);
      }
      setPos({ top, left });
    };
    placer();
    // Deux passes : la première sans connaître la taille réelle du panneau,
    // la seconde une fois qu'il est mesuré.
    const t = window.setTimeout(placer, 0);
    window.addEventListener("scroll", placer, true);
    window.addEventListener("resize", placer);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("scroll", placer, true);
      window.removeEventListener("resize", placer);
    };
  }, [open]);

  // Fermeture au clic à côté et à la touche Échap.
  React.useEffect(() => {
    if (!open) return;
    const dehors = (e: MouseEvent) => {
      const cible = e.target as Node;
      if (panneauRef.current?.contains(cible) || boutonRef.current?.contains(cible)) return;
      onToggle();
    };
    const echap = (e: KeyboardEvent) => {
      if (e.key === "Escape") onToggle();
    };
    document.addEventListener("mousedown", dehors);
    document.addEventListener("keydown", echap);
    return () => {
      document.removeEventListener("mousedown", dehors);
      document.removeEventListener("keydown", echap);
    };
  }, [open, onToggle]);

  return (
    <>
      <button
        ref={boutonRef}
        type="button"
        title={label}
        aria-label={label}
        aria-expanded={open}
        disabled={disabled}
        onClick={onToggle}
        className={cn(
          "flex h-7 min-w-7 items-center justify-center rounded px-1.5 text-xs font-semibold hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40",
          open && "bg-secondary"
        )}
      >
        {Icone ? <Icone className="h-3.5 w-3.5" /> : texte}
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={panneauRef}
            role="dialog"
            aria-label={label}
            // `onMouseDown` empêché ici même : le panneau ne vit plus dans la
            // barre d'outils, il ne bénéficie donc plus de sa protection.
            onMouseDown={(e) => e.preventDefault()}
            style={{
              top: pos?.top ?? -9999,
              left: pos?.left ?? -9999,
              // Invisible tant que la position n'est pas calculée : sinon le
              // panneau clignote une image dans le coin de l'écran.
              visibility: pos ? "visible" : "hidden",
            }}
            className="fixed z-[90] w-max max-w-[calc(100vw-1rem)] rounded-lg border border-border bg-card text-card-foreground shadow-2xl"
          >
            {children}
          </div>,
          document.body
        )}
    </>
  );
}

/** Grille de choix des dimensions du tableau, façon traitement de texte. */
function GrilleTableau({ onPick }: { onPick: (lignes: number, colonnes: number) => void }) {
  const [survol, setSurvol] = React.useState({ l: 0, c: 0 });
  const MAX_L = 8;
  const MAX_C = 8;
  return (
    <div className="p-2">
      <div className="grid grid-cols-8 gap-0.5">
        {Array.from({ length: MAX_L * MAX_C }, (_, i) => {
          const l = Math.floor(i / MAX_C) + 1;
          const c = (i % MAX_C) + 1;
          const actif = l <= survol.l && c <= survol.c;
          return (
            <button
              key={i}
              type="button"
              onMouseEnter={() => setSurvol({ l, c })}
              onClick={() => onPick(l, c)}
              className={cn(
                "h-4 w-4 rounded-[2px] border",
                actif ? "border-primary bg-primary/30" : "bg-background"
              )}
            />
          );
        })}
      </div>
      <p className="pt-2 text-center text-[11px] text-muted-foreground">
        {survol.l > 0 ? `${survol.l} × ${survol.c}` : "Choisissez la taille"}
      </p>
      <p className="pt-0.5 text-center text-[10px] text-muted-foreground">
        La première ligne sert d&apos;en-tête.
      </p>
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

// ─── Fenêtres d'insertion ─────────────────────────────────────

function Cadre({
  titre,
  onFermer,
  children,
}: {
  titre: string;
  onFermer: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onFermer();
      }}
    >
      <div className="w-full max-w-md rounded-xl border bg-card p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-semibold">{titre}</h3>
          <button
            type="button"
            onClick={onFermer}
            aria-label="Fermer"
            className="rounded p-1 hover:bg-secondary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

const CHAMP =
  "w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function DialogueLien({
  texteInitial,
  onFermer,
  onValider,
}: {
  texteInitial: string;
  onFermer: () => void;
  onValider: (url: string, texte: string, nouvelOnglet: boolean) => void;
}) {
  const [url, setUrl] = React.useState("");
  const [texte, setTexte] = React.useState(texteInitial);
  const [nouvelOnglet, setNouvelOnglet] = React.useState(true);

  function valider() {
    const propre = url.trim();
    if (!propre) return;
    // Une adresse saisie sans protocole devient un lien relatif au site :
    // « aidarasa.com » menait à « /cours/aidarasa.com ».
    const complete = /^(https?:|mailto:|tel:|\/)/i.test(propre) ? propre : `https://${propre}`;
    onValider(complete, texte.trim(), nouvelOnglet);
  }

  return (
    <Cadre titre="Insérer un lien" onFermer={onFermer}>
      <div className="space-y-3">
        <label className="block space-y-1">
          <span className="text-xs font-medium text-muted-foreground">Adresse</span>
          <input
            autoFocus
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && valider()}
            placeholder="https://exemple.fr/page"
            className={CHAMP}
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-medium text-muted-foreground">Texte affiché</span>
          <input
            value={texte}
            onChange={(e) => setTexte(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && valider()}
            placeholder="Laissez vide pour afficher l'adresse"
            className={CHAMP}
          />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={nouvelOnglet}
            onChange={(e) => setNouvelOnglet(e.target.checked)}
            className="h-4 w-4"
          />
          Ouvrir dans un nouvel onglet
        </label>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onFermer} className="rounded-md border px-3 py-1.5 text-sm">
            Annuler
          </button>
          <button
            type="button"
            onClick={valider}
            disabled={!url.trim()}
            className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            Insérer
          </button>
        </div>
      </div>
    </Cadre>
  );
}

function DialogueImage({
  onFermer,
  onValider,
}: {
  onFermer: () => void;
  onValider: (url: string, alt: string, largeur: number | null) => void;
}) {
  const [url, setUrl] = React.useState("");
  const [alt, setAlt] = React.useState("");
  const [largeur, setLargeur] = React.useState("");
  const [envoi, setEnvoi] = React.useState(false);
  const fichierRef = React.useRef<HTMLInputElement>(null);

  async function importer(fichier: File) {
    setEnvoi(true);
    try {
      const importe = await uploadFile(fichier);
      setUrl(importe.url);
      if (!alt) setAlt(fichier.name.replace(/\.[^.]+$/, ""));
    } catch (err) {
      alert(err instanceof Error ? err.message : "Cette image n'a pas pu être importée.");
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <Cadre titre="Insérer une image" onFermer={onFermer}>
      <div className="space-y-3">
        <div className="flex gap-2">
          <input
            autoFocus
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="Adresse de l'image, ou importez un fichier"
            className={CHAMP}
          />
          <button
            type="button"
            disabled={envoi}
            onClick={() => fichierRef.current?.click()}
            className="flex shrink-0 items-center gap-1.5 rounded-md border px-3 text-sm disabled:opacity-50"
          >
            {envoi ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImageIcon className="h-3.5 w-3.5" />}
            {envoi ? "Envoi…" : "Importer"}
          </button>
          <input
            ref={fichierRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) importer(f);
            }}
          />
        </div>

        {url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" className="max-h-40 w-full rounded border object-contain" />
        )}

        <label className="block space-y-1">
          <span className="text-xs font-medium text-muted-foreground">
            Description (lue par les lecteurs d&apos;écran)
          </span>
          <input
            value={alt}
            onChange={(e) => setAlt(e.target.value)}
            placeholder="Ce que montre l'image"
            className={CHAMP}
          />
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-muted-foreground">
            Largeur en pixels — vide = toute la largeur disponible
          </span>
          <input
            value={largeur}
            onChange={(e) => setLargeur(e.target.value.replace(/\D/g, ""))}
            placeholder="ex. 400"
            inputMode="numeric"
            className={CHAMP}
          />
        </label>

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onFermer} className="rounded-md border px-3 py-1.5 text-sm">
            Annuler
          </button>
          <button
            type="button"
            onClick={() => onValider(url.trim(), alt.trim(), largeur ? Number(largeur) : null)}
            disabled={!url.trim()}
            className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            Insérer
          </button>
        </div>
      </div>
    </Cadre>
  );
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeAttr(s: string): string {
  return escapeHtml(s).replace(/"/g, "&quot;");
}
