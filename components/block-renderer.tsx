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

export function BlockRenderer({ blocks }: { blocks: PageBlock[] }) {
  if (!blocks.length) return null;
  return (
    <div className="space-y-8">
      {blocks.map((block) => (
        <BlockItem key={block.id} block={block} />
      ))}
    </div>
  );
}

function BlockItem({ block }: { block: PageBlock }) {
  switch (block.type) {

    case "heading": {
      const lvl   = block.level ?? 2;
      const sizes = { 1: "text-4xl font-extrabold tracking-tight", 2: "text-3xl font-bold", 3: "text-2xl font-semibold" };
      const cls   = `${sizes[lvl as 1|2|3] ?? sizes[2]} text-[#0f1f3d]`;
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
            className="leading-relaxed text-gray-700 prose prose-sm max-w-none"
            dangerouslySetInnerHTML={{ __html: block.html }}
          />
        );
      }
      return (
        <p className="whitespace-pre-wrap leading-relaxed text-gray-700">
          {block.text}
        </p>
      );

    case "image": {
      const align = block.align ?? "center";
      const width = block.imageWidth ?? "100%";
      const wrapCls =
        align === "left"   ? "flex justify-start" :
        align === "right"  ? "flex justify-end"   :
                             "flex justify-center";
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
              <figcaption className="mt-2 text-center text-sm text-gray-500">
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

    case "divider":
      return <hr className="border-gray-200" />;

    default:
      return null;
  }
}
