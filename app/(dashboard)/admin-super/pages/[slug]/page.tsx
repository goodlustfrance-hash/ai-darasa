"use client";

import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft, Check, ChevronDown, ChevronUp, Code2, Eye,
  FileText, Heading1, Image as ImageIcon, LayoutTemplate, Megaphone,
  MessageCircleQuestion, Minus, MonitorPlay, Plus, Save, Trash2, Type, Upload, Video,
} from "lucide-react";
import { PageTransition } from "@/components/animations";
import { Button }   from "@/components/ui/button";
import { Input }    from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge }    from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  loadPage, savePage, publishPage, fetchPage, newBlock, PREDEFINED_PAGES, CODE_LANGUAGES,
  type FaqItem, type PageBlock, type PageBlockType, type SitePage,
} from "@/lib/site-pages";
import { FONTS } from "@/lib/fonts";
import { RichTextEditor } from "@/components/rich-text-editor";
import { cn } from "@/lib/utils";

const FONT_OPTIONS = FONTS.map(f => ({ label: f.label, value: f.value }));

const BLOCK_TYPES: { type: PageBlockType; label: string; icon: React.ElementType; color: string }[] = [
  { type: "section-header", label: "Entête",     icon: LayoutTemplate,        color: "bg-indigo-100 text-indigo-700" },
  { type: "heading",        label: "Titre",      icon: Heading1,              color: "bg-purple-100 text-purple-700" },
  { type: "text",           label: "Texte",      icon: Type,                  color: "bg-blue-100 text-blue-700" },
  { type: "banner",         label: "Bannière",   icon: Megaphone,             color: "bg-orange-100 text-orange-700" },
  { type: "faq",            label: "FAQ",        icon: MessageCircleQuestion, color: "bg-teal-100 text-teal-700" },
  { type: "image",          label: "Image",      icon: ImageIcon,             color: "bg-green-100 text-green-700" },
  { type: "video",          label: "Vidéo",      icon: Video,                 color: "bg-red-100 text-red-600" },
  { type: "iframe",         label: "Iframe",     icon: MonitorPlay,           color: "bg-cyan-100 text-cyan-700" },
  { type: "code",           label: "Code",       icon: Code2,                 color: "bg-gray-100 text-gray-700" },
  { type: "divider",        label: "Séparateur", icon: Minus,                 color: "bg-gray-100 text-gray-500" },
];

function BlockEditor({ block, onChange }: { block: PageBlock; onChange: (b: PageBlock) => void }) {
  const update = (field: Partial<PageBlock>) => onChange({ ...block, ...field });
  return (
    <div className="space-y-4">
      <BlockSpecificEditor block={block} onChange={onChange} />
      <CommonBlockStyle block={block} update={update} />
    </div>
  );
}

function BlockSpecificEditor({ block, onChange }: { block: PageBlock; onChange: (b: PageBlock) => void }) {
  const update = (field: Partial<PageBlock>) => onChange({ ...block, ...field });

  if (block.type === "heading") return (
    <div className="space-y-3">
      <div className="flex gap-2">
        {([1, 2, 3] as const).map(lvl => (
          <button key={lvl} type="button" onClick={() => update({ level: lvl })}
            className={cn("h-8 w-10 rounded-lg border text-sm font-bold transition-colors",
              block.level === lvl ? "border-[#0f1f3d] bg-[#0f1f3d] text-white" : "border-gray-200 hover:border-gray-300"
            )}>H{lvl}</button>
        ))}
      </div>
      <RichTextEditor
        key={block.id}
        initialValue={block.html ?? block.text ?? ""}
        onChange={html => update({ html, text: undefined })}
      />
    </div>
  );

  if (block.type === "text") return (
    <RichTextEditor
      key={block.id}
      initialValue={block.html ?? block.text ?? ""}
      onChange={html => update({ html, text: undefined })}
    />
  );

  if (block.type === "image") return (
    <div className="space-y-3">
      {/* URL ou fichier */}
      <div className="flex gap-2">
        <Input value={block.src?.startsWith("data:") ? "" : (block.src ?? "")}
          onChange={e => update({ src: e.target.value })}
          placeholder="URL de l'image (https://…)" type="url" className="flex-1" />
        <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs text-gray-600 hover:border-gray-300 hover:bg-gray-50 transition-colors">
          <Upload className="h-3.5 w-3.5" />
          Fichier
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={e => {
              const file = e.target.files?.[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = ev => update({ src: ev.target?.result as string });
              reader.readAsDataURL(file);
            }}
          />
        </label>
      </div>

      {/* Aperçu */}
      {block.src && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={block.src} alt={block.alt} className="max-h-48 rounded-lg border object-cover" />
      )}

      <Input value={block.alt ?? ""} onChange={e => update({ alt: e.target.value })}
        placeholder="Texte alternatif (accessibilité)" />
      <Input value={block.caption ?? ""} onChange={e => update({ caption: e.target.value })}
        placeholder="Légende (optionnel)" />

      {/* Alignement */}
      <div className="flex items-center gap-2">
        <span className="text-xs text-gray-500 w-20 shrink-0">Alignement :</span>
        {(["left", "center", "right"] as const).map(a => (
          <button key={a} type="button" onClick={() => update({ align: a })}
            className={cn("h-7 px-2 rounded text-xs transition-colors",
              (block.align ?? "center") === a
                ? "bg-[#0f1f3d] text-white"
                : "border border-gray-200 text-gray-600 hover:bg-gray-50"
            )}>
            {a === "left" ? "← Gauche" : a === "center" ? "↔ Centre" : "→ Droite"}
          </button>
        ))}
      </div>

      {/* Largeur */}
      <div className="flex items-center gap-2">
        <span className="text-xs text-gray-500 w-20 shrink-0">Largeur :</span>
        {(["25%", "50%", "75%", "100%"] as const).map(w => (
          <button key={w} type="button" onClick={() => update({ imageWidth: w })}
            className={cn("h-7 px-2 rounded text-xs transition-colors",
              (block.imageWidth ?? "100%") === w
                ? "bg-[#0f1f3d] text-white"
                : "border border-gray-200 text-gray-600 hover:bg-gray-50"
            )}>
            {w}
          </button>
        ))}
      </div>

      {/* Disposition */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-500 w-20 shrink-0">Disposition :</span>
          {(["single", "side-by-side"] as const).map(l => (
            <button key={l} type="button" onClick={() => update({ imageLayout: l })}
              className={cn("h-7 px-2 rounded text-xs transition-colors",
                (block.imageLayout ?? "single") === l
                  ? "bg-[#0f1f3d] text-white"
                  : "border border-gray-200 text-gray-600 hover:bg-gray-50"
              )}>
              {l === "single" ? "⬜ Seule" : "⬜⬜ Côte à côte"}
            </button>
          ))}
        </div>
        {(block.imageLayout === "side-by-side") && (
          <div className="space-y-2 rounded-lg border border-gray-100 bg-gray-50 p-3">
            <p className="text-xs font-medium text-gray-500">Deuxième image</p>
            <div className="flex gap-2">
              <Input value={block.imageSrc2?.startsWith("data:") ? "" : (block.imageSrc2 ?? "")}
                onChange={e => update({ imageSrc2: e.target.value })}
                placeholder="URL de la 2ᵉ image" type="url" className="flex-1" />
              <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs text-gray-600 hover:bg-gray-50">
                <Upload className="h-3.5 w-3.5" />
                Fichier
                <input type="file" accept="image/*" className="sr-only"
                  onChange={e => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = ev => update({ imageSrc2: ev.target?.result as string });
                    reader.readAsDataURL(file);
                  }} />
              </label>
            </div>
            {block.imageSrc2 && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={block.imageSrc2} alt="" className="max-h-32 rounded-lg border object-cover" />
            )}
            <Input value={block.imageAlt2 ?? ""} onChange={e => update({ imageAlt2: e.target.value })}
              placeholder="Texte alternatif 2ᵉ image" />
          </div>
        )}
      </div>
    </div>
  );

  if (block.type === "video") return (
    <div className="space-y-3">
      <Input value={block.url ?? ""} onChange={e => update({ url: e.target.value })}
        placeholder="URL YouTube, Vimeo ou directe (https://…)" type="url" />
      <Input value={block.videoTitle ?? ""} onChange={e => update({ videoTitle: e.target.value })}
        placeholder="Titre de la vidéo (optionnel)" />
      {block.url && <p className="text-xs text-gray-500">✓ URL configurée — la vidéo sera embarquée sur la page publique.</p>}
    </div>
  );

  if (block.type === "code") return (
    <div className="space-y-3">
      <select value={block.language ?? "javascript"} onChange={e => update({ language: e.target.value })}
        className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0f1f3d]/20">
        {CODE_LANGUAGES.map(l => <option key={l} value={l}>{l}</option>)}
      </select>
      <Textarea value={block.code ?? ""} onChange={e => update({ code: e.target.value })}
        placeholder="// votre code ici" rows={8}
        className="resize-y font-mono text-sm bg-gray-900 text-green-400 rounded-xl border-gray-700" />
    </div>
  );

  if (block.type === "iframe") return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-gray-600">URL de la page à intégrer</label>
        <Input
          value={block.iframeUrl ?? ""}
          onChange={e => update({ iframeUrl: e.target.value })}
          placeholder="https://example.com ou URL YouTube, Google Maps, Calendly…"
          type="url"
        />
        <p className="text-[11px] text-gray-400">Copiez n&apos;importe quelle URL : site web, carte, formulaire, vidéo, outil…</p>
      </div>
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-gray-600">Titre (pour accessibilité)</label>
        <Input
          value={block.iframeTitle ?? ""}
          onChange={e => update({ iframeTitle: e.target.value })}
          placeholder="Contenu intégré"
        />
      </div>
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-gray-600">
          Hauteur : <strong>{block.iframeHeight ?? 480} px</strong>
        </label>
        <input
          type="range" min={200} max={1200} step={40}
          value={block.iframeHeight ?? 480}
          onChange={e => update({ iframeHeight: Number(e.target.value) })}
          className="w-full"
        />
        <div className="flex justify-between text-[10px] text-gray-400">
          <span>200 px</span>
          <span>1 200 px</span>
        </div>
      </div>
      <div className="space-y-1.5">
        <label className="flex items-center gap-2 text-xs font-medium text-gray-600 cursor-pointer">
          <input type="checkbox" checked={block.iframeFullWidth ?? false}
            onChange={e => update({ iframeFullWidth: e.target.checked })}
            className="rounded" />
          Pleine largeur
        </label>
        {!block.iframeFullWidth && (
          <div className="space-y-1">
            <span className="text-xs text-gray-500">Largeur : <strong>{block.iframeWidth ?? 100}%</strong></span>
            <input type="range" min={20} max={100} step={5}
              value={block.iframeWidth ?? 100}
              onChange={e => update({ iframeWidth: Number(e.target.value) })}
              className="w-full" />
          </div>
        )}
      </div>
      {block.iframeUrl && (
        <div className="overflow-hidden rounded-xl border" style={{ height: Math.min(block.iframeHeight ?? 480, 320) }}>
          <iframe
            src={block.iframeUrl}
            title={block.iframeTitle ?? "Aperçu"}
            className="h-full w-full border-0"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
          />
        </div>
      )}
    </div>
  );

  if (block.type === "section-header") return (
    <div className="space-y-4">
      {/* Titre et sous-titre */}
      <div className="space-y-2">
        <Input
          value={block.sectionTitle ?? ""}
          onChange={e => update({ sectionTitle: e.target.value })}
          placeholder="Titre de la section"
          className="text-base font-semibold"
        />
        <Input
          value={block.sectionSubtitle ?? ""}
          onChange={e => update({ sectionSubtitle: e.target.value })}
          placeholder="Sous-titre ou description (optionnel)"
        />
      </div>

      {/* Couleurs */}
      <div className="grid grid-cols-2 gap-3 rounded-xl border border-gray-100 bg-gray-50 p-4">
        <label className="flex flex-col gap-1 text-xs text-gray-600">
          <span>Fond</span>
          <div className="flex items-center gap-2">
            <input type="color" value={block.sectionBg ?? "#0f1f3d"}
              onChange={e => update({ sectionBg: e.target.value })}
              className="h-7 w-10 cursor-pointer rounded border border-gray-200" />
            <span className="font-mono text-[10px] text-gray-400">{block.sectionBg ?? "#0f1f3d"}</span>
          </div>
        </label>
        <label className="flex flex-col gap-1 text-xs text-gray-600">
          <span>Couleur titre</span>
          <div className="flex items-center gap-2">
            <input type="color" value={block.sectionTextColor ?? "#ffffff"}
              onChange={e => update({ sectionTextColor: e.target.value })}
              className="h-7 w-10 cursor-pointer rounded border border-gray-200" />
            <span className="font-mono text-[10px] text-gray-400">{block.sectionTextColor ?? "#ffffff"}</span>
          </div>
        </label>
        <label className="flex flex-col gap-1 text-xs text-gray-600">
          <span>Couleur sous-titre</span>
          <div className="flex items-center gap-2">
            <input type="color" value={block.sectionSubColor ?? "#93c5fd"}
              onChange={e => update({ sectionSubColor: e.target.value })}
              className="h-7 w-10 cursor-pointer rounded border border-gray-200" />
            <span className="font-mono text-[10px] text-gray-400">{block.sectionSubColor ?? "#93c5fd"}</span>
          </div>
        </label>
      </div>

      {/* Police + Alignement + Taille */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-500 w-20 shrink-0">Alignement :</span>
          {(["left", "center", "right"] as const).map(a => (
            <button key={a} type="button" onClick={() => update({ sectionAlign: a })}
              className={cn("h-7 px-2 rounded text-xs transition-colors",
                (block.sectionAlign ?? "center") === a
                  ? "bg-[#0f1f3d] text-white"
                  : "border border-gray-200 text-gray-600 hover:bg-gray-50"
              )}>
              {a === "left" ? "← Gauche" : a === "center" ? "↔ Centre" : "→ Droite"}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-500 w-20 shrink-0">Espacement :</span>
          {(["sm", "md", "lg"] as const).map(p => (
            <button key={p} type="button" onClick={() => update({ sectionPadding: p })}
              className={cn("h-7 px-2 rounded text-xs transition-colors",
                (block.sectionPadding ?? "md") === p
                  ? "bg-[#0f1f3d] text-white"
                  : "border border-gray-200 text-gray-600 hover:bg-gray-50"
              )}>
              {p === "sm" ? "Compact" : p === "md" ? "Normal" : "Spacieux"}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-500 w-20 shrink-0">Police :</span>
          <select value={block.sectionFont ?? ""}
            onChange={e => update({ sectionFont: e.target.value })}
            className="rounded-lg border border-gray-200 bg-white px-2 py-1 text-sm focus:outline-none">
            {FONT_OPTIONS.map(f => (
              <option key={f.value} value={f.value} style={{ fontFamily: f.value || undefined }}>
                {f.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-500 w-20 shrink-0">Taille titre :</span>
          <input type="range" min={16} max={72} step={2}
            value={block.sectionTitleSize ?? 30}
            onChange={e => update({ sectionTitleSize: Number(e.target.value) })}
            className="w-28" />
          <span className="text-xs text-gray-400 w-8">{block.sectionTitleSize ?? 30}px</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-500 w-20 shrink-0">Taille s.-titre :</span>
          <input type="range" min={12} max={32} step={1}
            value={block.sectionSubSize ?? 16}
            onChange={e => update({ sectionSubSize: Number(e.target.value) })}
            className="w-28" />
          <span className="text-xs text-gray-400 w-8">{block.sectionSubSize ?? 16}px</span>
        </div>
      </div>

      {/* Aperçu */}
      <div
        style={{ background: block.sectionBg ?? "#0f1f3d" }}
        className="rounded-xl px-6 py-8 text-center"
      >
        <p style={{
            color: block.sectionTextColor ?? "#ffffff",
            fontFamily: block.sectionFont || "inherit",
            fontSize: block.sectionTitleSize ? `${block.sectionTitleSize}px` : "1.25rem"
          }}
          className="font-extrabold">
          {block.sectionTitle || "Titre de section"}
        </p>
        {block.sectionSubtitle && (
          <p style={{
              color: block.sectionSubColor ?? "#93c5fd",
              fontSize: block.sectionSubSize ? `${block.sectionSubSize}px` : undefined
            }} className="mt-1 text-sm">
            {block.sectionSubtitle}
          </p>
        )}
      </div>
    </div>
  );

  if (block.type === "banner") return (
    <div className="space-y-3">
      <RichTextEditor
        key={block.id}
        initialValue={block.bannerHtml ?? "<p>Votre texte ici…</p>"}
        onChange={html => update({ bannerHtml: html })}
      />
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-xs text-gray-600">
          <span className="w-28 shrink-0">Fond :</span>
          <input type="color" value={block.bannerBg ?? "#fff7ed"}
            onChange={e => update({ bannerBg: e.target.value })}
            className="h-7 w-10 cursor-pointer rounded border border-gray-200" />
          <span className="font-mono text-[10px] text-gray-400">{block.bannerBg ?? "#fff7ed"}</span>
        </label>
        <label className="flex items-center gap-2 text-xs text-gray-600">
          <span className="w-28 shrink-0">Bordure gauche :</span>
          <input type="color" value={block.bannerAccent ?? "#f97316"}
            onChange={e => update({ bannerAccent: e.target.value })}
            className="h-7 w-10 cursor-pointer rounded border border-gray-200" />
          <span className="font-mono text-[10px] text-gray-400">{block.bannerAccent ?? "#f97316"}</span>
        </label>
      </div>
      <div className="flex items-center gap-2">
        <span className="text-xs text-gray-500 w-28 shrink-0">Alignement :</span>
        {(["left", "center", "right"] as const).map(a => (
          <button key={a} type="button" onClick={() => update({ bannerAlign: a })}
            className={cn("h-7 px-2 rounded text-xs transition-colors",
              (block.bannerAlign ?? "left") === a
                ? "bg-[#0f1f3d] text-white"
                : "border border-gray-200 text-gray-600 hover:bg-gray-50"
            )}>
            {a === "left" ? "← Gauche" : a === "center" ? "↔ Centre" : "→ Droite"}
          </button>
        ))}
      </div>
      <div className="rounded-lg border p-3" style={{ background: block.bannerBg ?? "#fff7ed", borderLeftColor: block.bannerAccent ?? "#f97316", borderLeftWidth: 4 }}>
        <p className="text-xs text-gray-400 italic">Aperçu de la bannière</p>
        <div className="mt-1 text-sm prose prose-sm max-w-none" dangerouslySetInnerHTML={{ __html: block.bannerHtml ?? "" }} />
      </div>
    </div>
  );

  if (block.type === "faq") return (
    <FaqEditor block={block} update={update} />
  );

  if (block.type === "divider") return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-xs text-gray-600">
          <span>Couleur</span>
          <div className="flex items-center gap-2">
            <input type="color" value={block.dividerColor ?? "#e5e7eb"}
              onChange={e => update({ dividerColor: e.target.value })}
              className="h-7 w-10 cursor-pointer rounded border border-gray-200" />
            <span className="font-mono text-[10px] text-gray-400">{block.dividerColor ?? "#e5e7eb"}</span>
          </div>
        </label>
        <label className="flex flex-col gap-1 text-xs text-gray-600">
          <span>Épaisseur : <strong>{block.dividerThickness ?? 1}px</strong></span>
          <input type="range" min={1} max={10} step={1}
            value={block.dividerThickness ?? 1}
            onChange={e => update({ dividerThickness: Number(e.target.value) })}
            className="w-full" />
        </label>
        <label className="flex flex-col gap-1 text-xs text-gray-600 col-span-2">
          <span>Longueur : <strong>{block.dividerWidth ?? 100}%</strong></span>
          <input type="range" min={10} max={100} step={5}
            value={block.dividerWidth ?? 100}
            onChange={e => update({ dividerWidth: Number(e.target.value) })}
            className="w-full" />
        </label>
      </div>
      <div className="flex justify-center py-2">
        <hr style={{
          borderColor: block.dividerColor ?? "#e5e7eb",
          borderTopWidth: block.dividerThickness ?? 1,
          width: `${block.dividerWidth ?? 100}%`
        }} />
      </div>
    </div>
  );

  return null;
}

// ── Panneau de style commun à tous les blocs ──────────────────────────────────
function CommonBlockStyle({ block, update }: { block: PageBlock; update: (f: Partial<PageBlock>) => void }) {
  const [open, setOpen] = React.useState(false);
  return (
    <div className="rounded-xl border border-gray-100 bg-gray-50 overflow-hidden">
      <button type="button" onClick={() => setOpen(v => !v)}
        className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase tracking-wide hover:bg-gray-100">
        <span>🎨 Style du bloc</span>
        {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
      </button>
      {open && (
        <div className="space-y-4 border-t border-gray-100 p-4">
          {/* Largeur du bloc.
              En tête du panneau parce que c'est la décision qui change le
              plus la page : un bandeau pleine largeur et un paragraphe de
              texte ne se composent pas du tout pareil. */}
          <div className="space-y-2">
            <label className="text-xs font-medium text-gray-600">Largeur du bloc</label>
            <div className="flex flex-wrap gap-1.5">
              {([
                { v: "contenu", label: "Colonne de lecture", aide: "Largeur d'un texte confortable à lire" },
                { v: "large",   label: "Large",              aide: "Toute la largeur du site" },
                { v: "pleine",  label: "Pleine page",        aide: "D'un bord de l'écran à l'autre, fond compris" },
              ] as const).map(o => (
                <button key={o.v} type="button" title={o.aide}
                  onClick={() => update({ blockWidth: o.v })}
                  className={cn("h-7 px-2.5 rounded text-xs transition-colors",
                    (block.blockWidth ?? "contenu") === o.v
                      ? "bg-[#0f1f3d] text-white"
                      : "border border-gray-200 text-gray-600 hover:bg-gray-50"
                  )}>
                  {o.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-gray-400">
              {(block.blockWidth ?? "contenu") === "pleine"
                ? "Le fond du bloc ira d'un bord de l'écran à l'autre ; le contenu garde une petite marge."
                : (block.blockWidth ?? "contenu") === "large"
                  ? "Utile pour une grande image ou un tableau."
                  : "Recommandé pour tout ce qui se lit."}
            </p>
          </div>

          {/* Police + taille */}
          <div className="space-y-2">
            <label className="text-xs font-medium text-gray-600">Police</label>
            <select value={block.blockFont ?? ""}
              onChange={e => update({ blockFont: e.target.value || undefined })}
              className="w-full rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-sm focus:outline-none">
              {FONT_OPTIONS.map(f => (
                <option key={f.value} value={f.value}>{f.label}</option>
              ))}
            </select>
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-500 w-16 shrink-0">Taille :</span>
              <input type="range" min={10} max={72} step={1}
                value={block.blockFontSize ?? 16}
                onChange={e => update({ blockFontSize: Number(e.target.value) })}
                className="flex-1" />
              <span className="text-xs text-gray-400 w-8 shrink-0">{block.blockFontSize ?? 16}px</span>
              {block.blockFontSize && (
                <button type="button" onClick={() => update({ blockFontSize: undefined })}
                  className="text-xs text-gray-400 hover:text-gray-700" title="Réinitialiser">↺</button>
              )}
            </div>
          </div>

          {/* Fond */}
          <div className="space-y-2">
            <label className="text-xs font-medium text-gray-600">Fond du bloc</label>
            <div className="flex gap-1.5">
              {(["none", "color", "gradient"] as const).map(t => (
                <button key={t} type="button"
                  onClick={() => update({ blockBgType: t })}
                  className={cn("h-7 px-2.5 rounded text-xs transition-colors",
                    (block.blockBgType ?? "none") === t
                      ? "bg-[#0f1f3d] text-white"
                      : "border border-gray-200 text-gray-600 hover:bg-gray-50"
                  )}>
                  {t === "none" ? "Aucun" : t === "color" ? "Couleur" : "Dégradé"}
                </button>
              ))}
            </div>

            {block.blockBgType === "color" && (
              <div className="flex items-center gap-2">
                <input type="color" value={block.blockBg ?? "#f0f4ff"}
                  onChange={e => update({ blockBg: e.target.value })}
                  className="h-7 w-10 cursor-pointer rounded border border-gray-200" />
                <span className="font-mono text-[10px] text-gray-400">{block.blockBg ?? "#f0f4ff"}</span>
                <div className="ml-2 h-6 w-16 rounded border" style={{ background: block.blockBg ?? "#f0f4ff" }} />
              </div>
            )}

            {block.blockBgType === "gradient" && (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-4 items-center">
                  <label className="flex items-center gap-2 text-xs text-gray-600">
                    <span className="w-12">Début</span>
                    <input type="color" value={block.blockBgFrom ?? "#667eea"}
                      onChange={e => update({ blockBgFrom: e.target.value })}
                      className="h-7 w-10 cursor-pointer rounded border border-gray-200" />
                    <span className="font-mono text-[10px] text-gray-400">{block.blockBgFrom ?? "#667eea"}</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-gray-600">
                    <span className="w-12">Fin</span>
                    <input type="color" value={block.blockBgTo ?? "#764ba2"}
                      onChange={e => update({ blockBgTo: e.target.value })}
                      className="h-7 w-10 cursor-pointer rounded border border-gray-200" />
                    <span className="font-mono text-[10px] text-gray-400">{block.blockBgTo ?? "#764ba2"}</span>
                  </label>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-gray-500 w-12 shrink-0">Angle :</span>
                  <input type="range" min={0} max={360} step={15}
                    value={block.blockBgAngle ?? 135}
                    onChange={e => update({ blockBgAngle: Number(e.target.value) })}
                    className="flex-1" />
                  <span className="text-xs text-gray-400 w-8">{block.blockBgAngle ?? 135}°</span>
                </div>
                <div className="h-10 rounded-lg border"
                  style={{ background: `linear-gradient(${block.blockBgAngle ?? 135}deg, ${block.blockBgFrom ?? "#667eea"}, ${block.blockBgTo ?? "#764ba2"})` }} />
              </div>
            )}
          </div>

          {/* Espacements */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-gray-600">Espace vertical</label>
              <div className="flex gap-1">
                {(["none", "sm", "md", "lg"] as const).map(p => (
                  <button key={p} type="button" onClick={() => update({ blockPaddingY: p })}
                    className={cn("h-6 px-2 rounded text-[10px] transition-colors",
                      (block.blockPaddingY ?? "none") === p
                        ? "bg-[#0f1f3d] text-white"
                        : "border border-gray-200 text-gray-600 hover:bg-gray-50"
                    )}>
                    {p === "none" ? "—" : p.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-gray-600">Espace horizontal</label>
              <div className="flex gap-1">
                {(["none", "sm", "md", "lg"] as const).map(p => (
                  <button key={p} type="button" onClick={() => update({ blockPaddingX: p })}
                    className={cn("h-6 px-2 rounded text-[10px] transition-colors",
                      (block.blockPaddingX ?? "none") === p
                        ? "bg-[#0f1f3d] text-white"
                        : "border border-gray-200 text-gray-600 hover:bg-gray-50"
                    )}>
                    {p === "none" ? "—" : p.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Éditeur FAQ ───────────────────────────────────────────────────────────────

const FAQ_FONTS = [
  { value: "inherit",             label: "Par défaut" },
  { value: "Arial, sans-serif",   label: "Arial" },
  { value: "'Georgia', serif",    label: "Georgia" },
  { value: "'Trebuchet MS', sans-serif", label: "Trebuchet" },
  { value: "Verdana, sans-serif", label: "Verdana" },
  { value: "'Courier New', monospace", label: "Courier" },
  { value: "Impact, sans-serif",  label: "Impact" },
];

function FaqEditor({
  block,
  update,
}: {
  block: PageBlock;
  update: (f: Partial<PageBlock>) => void;
}) {
  const items = block.faqItems ?? [];

  function updateItem(id: string, patch: Partial<FaqItem>) {
    update({ faqItems: items.map(it => it.id === id ? { ...it, ...patch } : it) });
  }

  function addItem() {
    update({ faqItems: [...items, { id: crypto.randomUUID().slice(0, 8), question: "Nouvelle question ?", answer: "Réponse…" }] });
  }

  function removeItem(id: string) {
    update({ faqItems: items.filter(it => it.id !== id) });
  }

  function moveItem(idx: number, dir: -1 | 1) {
    const arr = [...items];
    const tgt = idx + dir;
    if (tgt < 0 || tgt >= arr.length) return;
    [arr[idx], arr[tgt]] = [arr[tgt], arr[idx]];
    update({ faqItems: arr });
  }

  return (
    <div className="space-y-4">
      {/* Options de style */}
      <div className="rounded-xl border border-gray-100 bg-gray-50 p-4 space-y-3">
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Style</p>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-xs text-gray-600">
            <span>Couleur accent / bordure</span>
            <div className="flex items-center gap-2">
              <input type="color" value={block.faqAccentColor ?? "#f97316"}
                onChange={e => update({ faqAccentColor: e.target.value })}
                className="h-7 w-10 cursor-pointer rounded border border-gray-200" />
              <span className="font-mono text-[10px] text-gray-400">{block.faqAccentColor ?? "#f97316"}</span>
            </div>
          </label>
          <label className="flex flex-col gap-1 text-xs text-gray-600">
            <span>Fond des blocs</span>
            <div className="flex items-center gap-2">
              <input type="color" value={block.faqBgColor ?? "#f8fafc"}
                onChange={e => update({ faqBgColor: e.target.value })}
                className="h-7 w-10 cursor-pointer rounded border border-gray-200" />
              <span className="font-mono text-[10px] text-gray-400">{block.faqBgColor ?? "#f8fafc"}</span>
            </div>
          </label>
          <label className="flex flex-col gap-1 text-xs text-gray-600">
            <span>Couleur question</span>
            <div className="flex items-center gap-2">
              <input type="color" value={block.faqQuestionColor ?? "#0f1f3d"}
                onChange={e => update({ faqQuestionColor: e.target.value })}
                className="h-7 w-10 cursor-pointer rounded border border-gray-200" />
              <span className="font-mono text-[10px] text-gray-400">{block.faqQuestionColor ?? "#0f1f3d"}</span>
            </div>
          </label>
          <label className="flex flex-col gap-1 text-xs text-gray-600">
            <span>Couleur réponse</span>
            <div className="flex items-center gap-2">
              <input type="color" value={block.faqAnswerColor ?? "#374151"}
                onChange={e => update({ faqAnswerColor: e.target.value })}
                className="h-7 w-10 cursor-pointer rounded border border-gray-200" />
              <span className="font-mono text-[10px] text-gray-400">{block.faqAnswerColor ?? "#374151"}</span>
            </div>
          </label>
        </div>
        <label className="flex flex-col gap-1 text-xs text-gray-600">
          <span>Police des questions</span>
          <select value={block.faqQuestionFont ?? "inherit"}
            onChange={e => update({ faqQuestionFont: e.target.value })}
            className="rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-sm focus:outline-none">
            {FAQ_FONTS.map(f => (
              <option key={f.value} value={f.value} style={{ fontFamily: f.value }}>{f.label}</option>
            ))}
          </select>
        </label>
      </div>

      {/* Liste des Q&A */}
      <div className="space-y-3">
        {items.map((item, idx) => (
          <div key={item.id} className="rounded-xl border border-gray-200 bg-white p-4 space-y-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-gray-400">#{idx + 1}</span>
              <div className="flex-1" />
              <button type="button" onClick={() => moveItem(idx, -1)} disabled={idx === 0}
                className="flex h-6 w-6 items-center justify-center rounded text-gray-400 hover:bg-gray-100 disabled:opacity-30">
                <ChevronUp className="h-3.5 w-3.5" />
              </button>
              <button type="button" onClick={() => moveItem(idx, 1)} disabled={idx === items.length - 1}
                className="flex h-6 w-6 items-center justify-center rounded text-gray-400 hover:bg-gray-100 disabled:opacity-30">
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
              <button type="button" onClick={() => removeItem(item.id)}
                className="flex h-6 w-6 items-center justify-center rounded text-gray-400 hover:bg-red-50 hover:text-red-500">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
            <Input
              value={item.question}
              onChange={e => updateItem(item.id, { question: e.target.value })}
              placeholder="Question…"
              className="font-semibold"
            />
            <Textarea
              value={item.answer}
              onChange={e => updateItem(item.id, { answer: e.target.value })}
              placeholder="Réponse…"
              rows={3}
              className="resize-y text-sm"
            />
          </div>
        ))}
      </div>

      <button type="button" onClick={addItem}
        className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-teal-300 py-3 text-sm font-medium text-teal-600 hover:border-teal-400 hover:bg-teal-50 transition-colors">
        <Plus className="h-4 w-4" /> Ajouter une question
      </button>
    </div>
  );
}

// ── Picker de type de bloc ──────────────────────────────────────────────────────
function BlockPicker({ onPick, onClose, insertLabel }: {
  onPick: (type: PageBlockType) => void;
  onClose: () => void;
  insertLabel: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 4 }}
      className="rounded-2xl border-2 border-dashed border-[#0f1f3d]/30 bg-[#0f1f3d]/5 p-4"
    >
      <p className="mb-3 text-sm font-semibold text-[#0f1f3d]">{insertLabel}</p>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
        {BLOCK_TYPES.map(({ type, label, icon: Icon, color }) => (
          <button key={type} type="button" onClick={() => onPick(type)}
            className="flex flex-col items-center gap-1.5 rounded-xl border border-gray-200 bg-white p-3 text-center hover:border-[#0f1f3d]/30 hover:shadow-sm transition-all">
            <span className={cn("flex h-8 w-8 items-center justify-center rounded-lg", color)}>
              <Icon className="h-4 w-4" />
            </span>
            <span className="text-[11px] font-medium text-gray-600">{label}</span>
          </button>
        ))}
      </div>
      <button type="button" onClick={onClose} className="mt-3 text-xs text-gray-400 hover:text-gray-600">
        Annuler
      </button>
    </motion.div>
  );
}

// ── Page principale ───────────────────────────────────────────────────────────
export default function PageEditorPage() {
  const { slug }  = useParams<{ slug: string }>();
  const router    = useRouter();
  const [page, setPage]         = React.useState<SitePage | null>(null);
  const [saved, setSaved]       = React.useState(false);
  const [pubErreur, setPubErreur] = React.useState<string | null>(null);
  const [pickerAt, setPickerAt] = React.useState<number | null | undefined>(undefined); // undefined=hidden, null=append, number=insert after index

  React.useEffect(() => {
    // Le brouillon local s'affiche tout de suite ; la version publiée, qui
    // fait autorité, le remplace dès qu'elle arrive.
    setPage(loadPage(slug));
    fetchPage(slug).then(setPage).catch(() => {});
  }, [slug]);

  if (!page) return null;

  function updateBlock(id: string, updated: PageBlock) {
    setPage(prev => prev ? { ...prev, blocks: prev.blocks.map(b => b.id === id ? updated : b) } : prev);
  }

  function deleteBlock(id: string) {
    setPage(prev => prev ? { ...prev, blocks: prev.blocks.filter(b => b.id !== id) } : prev);
  }

  function moveBlock(index: number, dir: -1 | 1) {
    setPage(prev => {
      if (!prev) return prev;
      const blocks = [...prev.blocks];
      const target = index + dir;
      if (target < 0 || target >= blocks.length) return prev;
      [blocks[index], blocks[target]] = [blocks[target], blocks[index]];
      return { ...prev, blocks };
    });
  }

  function addBlock(type: PageBlockType) {
    const nb = newBlock(type);
    setPage(prev => {
      if (!prev) return prev;
      const blocks = [...prev.blocks];
      if (typeof pickerAt === "number") {
        blocks.splice(pickerAt + 1, 0, nb); // insérer après l'index
      } else {
        blocks.push(nb); // ajouter à la fin
      }
      return { ...prev, blocks };
    });
    setPickerAt(undefined);
  }

  async function handleSave() {
    if (!page) return;
    // Le brouillon local d'abord : si le réseau tombe, la saisie est
    // conservée et l'auteur ne perd pas son travail.
    savePage(page);
    setPubErreur(null);
    try {
      // Puis la publication, sans laquelle personne d'autre ne verrait rien.
      await publishPage(page);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      setPubErreur(e instanceof Error ? e.message : "Publication impossible.");
    }
  }

  const info       = PREDEFINED_PAGES.find(p => p.slug === slug);
  const pageTitle  = info?.title ?? slug;

  // Slugs des zones de la homepage → l'URL publique est toujours "/"
  const HOMEPAGE_SLUGS = ["homepage", "homepage-before-hero", "homepage-top", "homepage-after-courses", "homepage-after-builder"];
  const publicHref = HOMEPAGE_SLUGS.includes(slug) ? "/" : `/${slug}`;
  const pickerLabel = typeof pickerAt === "number"
    ? `Insérer un bloc après la position ${pickerAt + 1}`
    : "Ajouter un bloc à la fin";

  return (
    <PageTransition>
      <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">

        {/* En-tête */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={() => router.back()} className="h-9 w-9 shrink-0">
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-extrabold text-[#0f1f3d]">{pageTitle}</h1>
                <Badge className="bg-gray-100 text-gray-600 text-[10px]">
                  {page.blocks.length} bloc{page.blocks.length !== 1 ? "s" : ""}
                </Badge>
              </div>
              <p className="text-sm text-gray-500">{info?.description}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <a href={publicHref} target="_blank" className="gap-1.5">
                <Eye className="h-3.5 w-3.5" /> Voir la page
              </a>
            </Button>
            <Button size="sm" onClick={handleSave} className="gap-1.5 bg-[#0f1f3d] text-white hover:bg-[#1a3060]">
              {saved ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
              {saved ? "Publié !" : "Enregistrer et publier"}
            </Button>
          </div>
        </div>

        {/* Un échec de publication doit se voir : sans ce message, le
            brouillon local était enregistré, le bouton affichait « Publié »,
            et personne d'autre ne voyait jamais le contenu. */}
        {pubErreur && (
          <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-600">
            Enregistré sur cet ordinateur, mais NON publié : {pubErreur}
          </p>
        )}

        {/* Liste des blocs */}
        <div className="space-y-0">
          <AnimatePresence>
            {page.blocks.map((block, i) => {
              const typeInfo = BLOCK_TYPES.find(t => t.type === block.type);
              const Icon = typeInfo?.icon ?? FileText;
              const showPickerHere = pickerAt === i;

              return (
                <React.Fragment key={block.id}>
                  {/* Bloc */}
                  <motion.div
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2 }}
                    className="mb-2"
                  >
                    <Card className="group border border-gray-200">
                      <CardContent className="p-4">
                        <div className="mb-3 flex items-center gap-2">
                          <span className={cn("flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-semibold", typeInfo?.color ?? "bg-gray-100 text-gray-500")}>
                            <Icon className="h-3 w-3" />
                            {typeInfo?.label ?? block.type}
                          </span>
                          <span className="text-[10px] text-gray-300">#{i + 1}</span>
                          <div className="flex-1" />
                          <button type="button" onClick={() => moveBlock(i, -1)} disabled={i === 0}
                            title="Monter"
                            className="flex h-7 w-7 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 disabled:opacity-30">
                            <ChevronUp className="h-4 w-4" />
                          </button>
                          <button type="button" onClick={() => moveBlock(i, 1)} disabled={i === page.blocks.length - 1}
                            title="Descendre"
                            className="flex h-7 w-7 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 disabled:opacity-30">
                            <ChevronDown className="h-4 w-4" />
                          </button>
                          <button type="button" onClick={() => deleteBlock(block.id)}
                            title="Supprimer"
                            className="flex h-7 w-7 items-center justify-center rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        <BlockEditor block={block} onChange={updated => updateBlock(block.id, updated)} />
                      </CardContent>
                    </Card>
                  </motion.div>

                  {/* Picker inséré après ce bloc */}
                  <AnimatePresence>
                    {showPickerHere && pickerAt !== undefined && (
                      <motion.div key={`picker-${i}`} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mb-2 overflow-hidden">
                        <BlockPicker onPick={addBlock} onClose={() => setPickerAt(undefined)} insertLabel={pickerLabel} />
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Ligne + entre blocs */}
                  {i < page.blocks.length - 1 && pickerAt !== i && (
                    <div className="group/ins relative mb-2 flex h-7 items-center justify-center">
                      <div className="absolute h-px w-full bg-gray-100 transition-colors group-hover/ins:bg-blue-200" />
                      <button
                        type="button"
                        title="Insérer un bloc ici"
                        onClick={() => setPickerAt(i)}
                        className="relative z-10 flex h-6 w-6 items-center justify-center rounded-full border-2 border-gray-200 bg-white text-gray-300 shadow-sm transition-all hover:border-blue-400 hover:text-blue-500 hover:shadow-md opacity-0 group-hover/ins:opacity-100"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </AnimatePresence>

          {/* Placeholder si vide */}
          {page.blocks.length === 0 && pickerAt === undefined && (
            <div className="rounded-2xl border-2 border-dashed border-gray-200 py-12 text-center">
              <FileText className="mx-auto mb-3 h-10 w-10 text-gray-300" />
              <p className="text-sm font-medium text-gray-400">Page vide</p>
              <p className="text-xs text-gray-300">Ajoutez votre premier bloc ci-dessous</p>
            </div>
          )}
        </div>

        {/* Picker "Ajouter à la fin" */}
        <AnimatePresence>
          {pickerAt === null && (
            <BlockPicker onPick={addBlock} onClose={() => setPickerAt(undefined)} insertLabel="Ajouter un bloc à la fin" />
          )}
        </AnimatePresence>

        {pickerAt === undefined && (
          <Button
            onClick={() => setPickerAt(null)}
            variant="outline"
            className="w-full gap-2 border-dashed border-[#0f1f3d]/30 hover:border-[#0f1f3d]/60 hover:bg-[#0f1f3d]/5"
          >
            <Plus className="h-4 w-4" />
            Ajouter un bloc
          </Button>
        )}

      </div>
    </PageTransition>
  );
}
