"use client";

import * as React from "react";
import type { PageBlock } from "@/lib/site-pages";

function getYouTubeId(url: string): string | null {
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([^&\s?]+)/);
  return m ? m[1] : null;
}

function getVimeoId(url: string): string | null {
  const m = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  return m ? m[1] : null;
}

// ============================================================
// Largeur des blocs.
//
// Chaque bloc porte désormais sa propre largeur, au lieu d'hériter d'une
// colonne imposée par la page. C'est ce qui manquait pour composer une
// bande pleine largeur — un bandeau coloré, une grande image — au milieu
// d'un texte qui, lui, doit rester lisible.
//
// La colonne de lecture reste le défaut : un paragraphe étiré sur 1 600
// pixels est illisible, et personne ne choisit une largeur pour du texte
// courant. Un bloc déjà publié, qui n'a pas cette clé, ne bouge donc pas.
//
// Le fond et les espacements enveloppent la largeur, jamais l'inverse :
// en « pleine page », la couleur va d'un bord de l'écran à l'autre tandis
// que le contenu garde une petite marge — sans elle, le texte se colle à
// l'arête du téléphone.
// ============================================================

const LARGEURS: Record<NonNullable<PageBlock["blockWidth"]>, string> = {
  contenu: "mx-auto w-full max-w-3xl px-4 sm:px-6",
  large:   "mx-auto w-full max-w-7xl px-4 sm:px-6",
  pleine:  "w-full px-4 sm:px-8",
};

/**
 * `sombre` : la page hôte est-elle sur fond noir ?
 *
 * Les blocs étaient composés pour un fond clair — titres bleu nuit, texte
 * gris foncé. Posés sur le noir, ils devenaient illisibles, et une simple
 * classe `prose-invert` sur le parent n'y changeait rien : les couleurs
 * sont écrites ici même, sur chaque bloc, et rien ne les surchargeait.
 *
 * Les blocs qui portent DÉJÀ leurs propres couleurs — bandeau, FAQ,
 * bandeau de section — ne sont pas touchés : ce sont des choix du
 * rédacteur, pas des valeurs par défaut à corriger.
 */
export function BlockRenderer({
  blocks,
  sombre = false,
}: {
  blocks: PageBlock[];
  sombre?: boolean;
}) {
  if (!blocks.length) return null;
  return (
    <div className="space-y-8">
      {blocks.map((block) => (
        <BlockItem key={block.id} block={block} sombre={sombre} />
      ))}
    </div>
  );
}

function BlockItem({ block, sombre }: { block: PageBlock; sombre: boolean }) {
  // ── Styles communs ──────────────────────────────────────────────────────────
  const wrapStyle: React.CSSProperties = {};
  if (block.blockFont)     wrapStyle.fontFamily = block.blockFont;
  if (block.blockFontSize) wrapStyle.fontSize   = `${block.blockFontSize}px`;
  if (block.blockBgType === "color" && block.blockBg) {
    wrapStyle.backgroundColor = block.blockBg;
  } else if (block.blockBgType === "gradient" && (block.blockBgFrom || block.blockBgTo)) {
    wrapStyle.background = `linear-gradient(${block.blockBgAngle ?? 135}deg, ${block.blockBgFrom ?? "#667eea"}, ${block.blockBgTo ?? "#764ba2"})`;
  }
  const pyMap: Record<string, string> = { none: "", sm: "py-4", md: "py-10", lg: "py-20" };
  const pxMap: Record<string, string> = { none: "", sm: "px-4", md: "px-8",  lg: "px-16" };
  const py = pyMap[block.blockPaddingY ?? "none"] ?? "";
  const px = pxMap[block.blockPaddingX ?? "none"] ?? "";

  const largeur = block.blockWidth ?? "contenu";
  const hasBg = Boolean(block.blockBgType && block.blockBgType !== "none");
  const habille = Object.keys(wrapStyle).length > 0 || py || px;
  const contenu = renderBlockContent(block, sombre);

  // ── Pleine page : le fond déborde, le contenu garde une marge ───────────
  //
  // C'est le seul cas où l'habillage enveloppe la largeur. Ailleurs il est
  // à l'intérieur — un bloc « contenu » à fond coloré doit rester une carte
  // dans la colonne de lecture, exactement comme avant.
  if (largeur === "pleine") {
    if (!habille) return <div className={LARGEURS.pleine}>{contenu}</div>;
    return (
      <div style={wrapStyle} className={[py, px].filter(Boolean).join(" ")}>
        <div className={LARGEURS.pleine}>{contenu}</div>
      </div>
    );
  }

  if (!habille) return <div className={LARGEURS[largeur]}>{contenu}</div>;

  return (
    <div className={LARGEURS[largeur]}>
      <div
        style={wrapStyle}
        className={[hasBg && "rounded-2xl overflow-hidden", py, px].filter(Boolean).join(" ")}
      >
        {contenu}
      </div>
    </div>
  );
}

function renderBlockContent(block: PageBlock, sombre: boolean): React.ReactNode {
  switch (block.type) {

    case "heading": {
      const lvl   = block.level ?? 2;
      const sizes = { 1: "text-4xl font-extrabold tracking-tight", 2: "text-3xl font-bold", 3: "text-2xl font-semibold" };
      const cls   = `${sizes[lvl as 1|2|3] ?? sizes[2]} ${sombre ? "text-white" : "text-[#0f1f3d]"}`;
      const inner = block.html
        ? <span dangerouslySetInnerHTML={{ __html: block.html }} />
        : block.text;
      if (lvl === 1) return <h1 className={cls}>{inner}</h1>;
      if (lvl === 2) return <h2 className={cls}>{inner}</h2>;
      return <h3 className={cls}>{inner}</h3>;
    }

    case "text":
      if (block.html) {
        return (
          <div
            className={`leading-relaxed prose prose-sm max-w-none ${sombre ? "text-white/70 prose-invert" : "text-gray-700"}`}
            dangerouslySetInnerHTML={{ __html: block.html }}
          />
        );
      }
      return (
        <p className={`whitespace-pre-wrap leading-relaxed ${sombre ? "text-white/70" : "text-gray-700"}`}>
          {block.text}
        </p>
      );

    case "image": {
      const align  = block.align      ?? "center";
      const width  = block.imageWidth ?? "100%";
      const layout = block.imageLayout ?? "single";
      const wrapCls =
        align === "left"  ? "flex justify-start" :
        align === "right" ? "flex justify-end"   :
                            "flex justify-center";
      if (layout === "side-by-side" && block.imageSrc2) {
        return (
          <figure className="flex gap-3">
            <div className="flex-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={block.src ?? ""} alt={block.alt ?? ""} className="w-full rounded-2xl border object-cover" />
            </div>
            <div className="flex-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={block.imageSrc2} alt={block.imageAlt2 ?? ""} className="w-full rounded-2xl border object-cover" />
            </div>
            {block.caption && (
              <figcaption className={`mt-2 text-center text-sm col-span-2 w-full ${sombre ? "text-white/45" : "text-gray-500"}`}>
                {block.caption}
              </figcaption>
            )}
          </figure>
        );
      }
      return (
        <figure className={wrapCls}>
          <div style={{ width }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={block.src ?? ""}
              alt={block.alt ?? ""}
              className="w-full rounded-2xl border object-cover"
            />
            {block.caption && (
              <figcaption className={`mt-2 text-center text-sm ${sombre ? "text-white/45" : "text-gray-500"}`}>
                {block.caption}
              </figcaption>
            )}
          </div>
        </figure>
      );
    }

    case "video": {
      const url    = block.url ?? "";
      const ytId   = getYouTubeId(url);
      const vimoId = getVimeoId(url);
      if (ytId) {
        return (
          <div className="aspect-video overflow-hidden rounded-2xl shadow-lg">
            <iframe
              src={`https://www.youtube.com/embed/${ytId}`}
              title={block.videoTitle ?? "Vidéo"}
              className="h-full w-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        );
      }
      if (vimoId) {
        return (
          <div className="aspect-video overflow-hidden rounded-2xl shadow-lg">
            <iframe
              src={`https://player.vimeo.com/video/${vimoId}`}
              title={block.videoTitle ?? "Vidéo"}
              className="h-full w-full border-0"
              allowFullScreen
            />
          </div>
        );
      }
      if (url) {
        return (
          <video
            src={url}
            title={block.videoTitle}
            controls
            className="w-full rounded-2xl border shadow-lg"
          />
        );
      }
      return null;
    }

    case "code":
      return (
        <div className="overflow-x-auto rounded-2xl bg-gray-900 shadow-lg">
          <div className="flex items-center gap-1.5 border-b border-white/10 px-4 py-2.5">
            <div className="h-2.5 w-2.5 rounded-full bg-red-400/70" />
            <div className="h-2.5 w-2.5 rounded-full bg-yellow-400/70" />
            <div className="h-2.5 w-2.5 rounded-full bg-green-400/70" />
            {block.language && (
              <span className="ml-2 text-[10px] font-mono text-gray-500">{block.language}</span>
            )}
          </div>
          <pre className="overflow-x-auto p-5 text-sm leading-relaxed text-green-400">
            <code>{block.code}</code>
          </pre>
        </div>
      );

    case "divider": {
      const dColor = block.dividerColor ?? (sombre ? "rgba(255,255,255,0.14)" : "#e5e7eb");
      const dThick = block.dividerThickness ?? 1;
      const dWidth = block.dividerWidth ?? 100;
      return (
        <div className="flex justify-center">
          <hr style={{ borderColor: dColor, borderTopWidth: dThick, width: `${dWidth}%` }} />
        </div>
      );
    }

    case "banner": {
      const bg      = block.bannerBg     ?? "#fff7ed";
      const accent  = block.bannerAccent ?? "#f97316";
      const align   = block.bannerAlign  ?? "left";
      const textAlign = align === "center" ? "text-center" : align === "right" ? "text-right" : "text-left";
      return (
        <div
          style={{ background: bg, borderLeftColor: accent }}
          className="rounded-2xl border-l-4 px-6 py-5 shadow-sm"
        >
          {block.bannerHtml ? (
            <div
              className={`leading-relaxed prose prose-sm max-w-none ${textAlign}`}
              dangerouslySetInnerHTML={{ __html: block.bannerHtml }}
            />
          ) : null}
        </div>
      );
    }

    case "faq":
      return <FaqBlock block={block} sombre={sombre} />;

    case "iframe": {
      const url = block.iframeUrl ?? "";
      if (!url) return null;
      const iWidth = block.iframeFullWidth ? "100%" : `${block.iframeWidth ?? 100}%`;
      return (
        <div className="flex justify-center">
          <div className="overflow-hidden rounded-2xl border shadow-sm" style={{ height: block.iframeHeight ?? 480, width: iWidth }}>
            <iframe
              src={url}
              title={block.iframeTitle ?? "Contenu intégré"}
              className="h-full w-full border-0"
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
              loading="lazy"
            />
          </div>
        </div>
      );
    }

    case "section-header": {
      const bg         = block.sectionBg        ?? "#0f1f3d";
      const txtColor   = block.sectionTextColor ?? "#ffffff";
      const subColor   = block.sectionSubColor  ?? "#93c5fd";
      const font       = block.sectionFont      ?? "inherit";
      const align      = block.sectionAlign     ?? "center";
      const padding    = block.sectionPadding   ?? "md";
      const titleSize  = block.sectionTitleSize ? `${block.sectionTitleSize}px` : undefined;
      const subSize    = block.sectionSubSize   ? `${block.sectionSubSize}px`   : undefined;
      const py = padding === "sm" ? "py-8" : padding === "lg" ? "py-20" : "py-14";
      const textAlign = align === "left" ? "text-left" : align === "right" ? "text-right" : "text-center";
      return (
        <div style={{ background: bg }} className={`w-full rounded-2xl ${py} px-8`}>
          <div className={`mx-auto max-w-3xl ${textAlign}`}>
            {block.sectionTitle && (
              <h2
                style={{ color: txtColor, fontFamily: font, fontSize: titleSize }}
                className="font-extrabold tracking-tight leading-tight text-3xl"
              >
                {block.sectionTitle}
              </h2>
            )}
            {block.sectionSubtitle && (
              <p
                style={{ color: subColor, fontSize: subSize }}
                className="mt-3 leading-relaxed text-base"
              >
                {block.sectionSubtitle}
              </p>
            )}
          </div>
        </div>
      );
    }

    default:
      return null;
  }
}

// ── Bloc FAQ accordéon (interactif) ───────────────────────────────────────────
function FaqBlock({ block, sombre }: { block: PageBlock; sombre: boolean }) {
  const [openId, setOpenId] = React.useState<string | null>(null);
  const items = block.faqItems ?? [];
  if (!items.length) return null;

  const accentColor   = block.faqAccentColor   ?? "#f97316";
  const bgColor       = block.faqBgColor       ?? (sombre ? "rgba(255,255,255,0.03)" : "#f8fafc");
  const questionColor = block.faqQuestionColor ?? (sombre ? "#ffffff" : "#0f1f3d");
  const answerColor   = block.faqAnswerColor   ?? (sombre ? "rgba(255,255,255,0.62)" : "#374151");
  const questionFont  = block.faqQuestionFont  ?? "inherit";

  return (
    <div className="space-y-3">
      {items.map((item) => {
        const isOpen = openId === item.id;
        return (
          <div
            key={item.id}
            style={{ background: bgColor, borderColor: isOpen ? accentColor : "transparent" }}
            className="overflow-hidden rounded-xl border-2 shadow-sm transition-all"
          >
            <button
              type="button"
              onClick={() => setOpenId(isOpen ? null : item.id)}
              className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left"
            >
              <span
                style={{ color: questionColor, fontFamily: questionFont }}
                className="font-semibold text-base leading-snug"
              >
                {item.question}
              </span>
              <span
                style={{ color: accentColor }}
                className={`shrink-0 text-xl font-light transition-transform duration-200 ${isOpen ? "rotate-45" : ""}`}
              >
                +
              </span>
            </button>

            <div
              style={{ maxHeight: isOpen ? "600px" : "0", opacity: isOpen ? 1 : 0 }}
              className="overflow-hidden transition-all duration-300 ease-in-out"
            >
              <div
                style={{ color: answerColor, borderTopColor: accentColor + "33" }}
                className="border-t px-5 py-4 text-sm leading-relaxed"
                dangerouslySetInnerHTML={{ __html: item.answer }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
