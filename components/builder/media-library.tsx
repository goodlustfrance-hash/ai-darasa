"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Image as ImageIcon, Link2, Plus, Trash2, Upload, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { uploadFile } from "@/lib/media-upload";
import type { UserMedia } from "@/lib/types";
import { cn } from "@/lib/utils";

// ============================================================
// Bibliothèque de médias du formateur — fournis AVANT génération.
// L'IA reçoit la liste (id + description) et répartit chaque média
// dans la leçon la plus pertinente : elle assemble au lieu d'inventer.
// ============================================================

export function MediaLibrary({
  media,
  onChange,
}: {
  media: UserMedia[];
  onChange: (media: UserMedia[]) => void;
}) {
  const [videoUrl, setVideoUrl] = React.useState("");
  const [videoLabel, setVideoLabel] = React.useState("");
  const [imageUrl, setImageUrl] = React.useState("");
  const fileRef = React.useRef<HTMLInputElement>(null);

  function add(item: Omit<UserMedia, "id">) {
    const prefix = item.kind === "image" ? "img" : "vid";
    const count = media.filter((m) => m.kind === item.kind).length + 1;
    onChange([...media, { ...item, id: `${prefix}-${count}-${Date.now().toString(36)}` }]);
  }

  // Les images partent vers /api/media et seule leur URL est conservée :
  // encodées en base64 dans le cours, quelques visuels suffisaient à le
  // rendre trop lourd pour être enregistré.
  async function addImageFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    for (const file of files) {
      try {
        const importe = await uploadFile(file);
        add({
          kind: "image",
          label: file.name.replace(/\.[^.]+$/, ""),
          url: importe.url,
        });
      } catch (err) {
        alert(
          `« ${file.name} » n'a pas pu être importé.\n${err instanceof Error ? err.message : ""}`
        );
      }
    }
  }

  const images = media.filter((m) => m.kind === "image");
  const videos = media.filter((m) => m.kind === "video");

  return (
    <div className="space-y-5">
      {/* Ajout d'images */}
      <div className="space-y-2">
        <p className="flex items-center gap-1.5 text-sm font-medium">
          <ImageIcon className="h-4 w-4 text-primary" /> Vos images
          {images.length > 0 && (
            <span className="text-xs text-muted-foreground">({images.length})</span>
          )}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
            <Upload className="h-3.5 w-3.5" /> Importer des images
          </Button>
          <span className="text-xs text-muted-foreground">ou</span>
          <Input
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="Coller une URL d'image"
            className="h-8 max-w-[260px] text-xs"
            onKeyDown={(e) => {
              if (e.key === "Enter" && imageUrl.trim()) {
                add({ kind: "image", label: "Image", url: imageUrl.trim() });
                setImageUrl("");
              }
            }}
          />
          <Button
            variant="outline"
            size="sm"
            disabled={!imageUrl.trim()}
            onClick={() => {
              add({ kind: "image", label: "Image", url: imageUrl.trim() });
              setImageUrl("");
            }}
          >
            <Plus className="h-3.5 w-3.5" />
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={addImageFiles}
          />
        </div>

        {images.length > 0 && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            <AnimatePresence>
              {images.map((m) => (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  className="group relative overflow-hidden rounded-lg border"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={m.url} alt={m.label} className="h-24 w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => onChange(media.filter((x) => x.id !== m.id))}
                    className="absolute right-1 top-1 rounded-md bg-black/60 p-1 opacity-0 transition-opacity group-hover:opacity-100"
                    aria-label="Retirer"
                  >
                    <Trash2 className="h-3 w-3 text-white" />
                  </button>
                  <Input
                    value={m.label}
                    onChange={(e) =>
                      onChange(
                        media.map((x) => (x.id === m.id ? { ...x, label: e.target.value } : x))
                      )
                    }
                    placeholder="Décrivez cette image…"
                    className="h-7 rounded-none border-0 border-t text-[11px]"
                  />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* Ajout de vidéos */}
      <div className="space-y-2">
        <p className="flex items-center gap-1.5 text-sm font-medium">
          <Video className="h-4 w-4 text-primary" /> Vos vidéos
          {videos.length > 0 && (
            <span className="text-xs text-muted-foreground">({videos.length})</span>
          )}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={videoLabel}
            onChange={(e) => setVideoLabel(e.target.value)}
            placeholder="Titre / sujet de la vidéo"
            className="h-8 max-w-[220px] text-xs"
          />
          <Input
            value={videoUrl}
            onChange={(e) => setVideoUrl(e.target.value)}
            placeholder="Lien YouTube, Vimeo ou .mp4"
            className="h-8 max-w-[280px] text-xs"
            onKeyDown={(e) => {
              if (e.key === "Enter" && videoUrl.trim()) {
                add({ kind: "video", label: videoLabel.trim() || "Vidéo", url: videoUrl.trim() });
                setVideoUrl("");
                setVideoLabel("");
              }
            }}
          />
          <Button
            variant="outline"
            size="sm"
            disabled={!videoUrl.trim()}
            onClick={() => {
              add({ kind: "video", label: videoLabel.trim() || "Vidéo", url: videoUrl.trim() });
              setVideoUrl("");
              setVideoLabel("");
            }}
          >
            <Link2 className="h-3.5 w-3.5" /> Ajouter
          </Button>
        </div>

        {videos.length > 0 && (
          <ul className="space-y-1.5">
            {videos.map((m) => (
              <li key={m.id} className="group flex items-center gap-2 rounded-lg border p-2">
                <Video className="h-4 w-4 shrink-0 text-primary" />
                <Input
                  value={m.label}
                  onChange={(e) =>
                    onChange(media.map((x) => (x.id === m.id ? { ...x, label: e.target.value } : x)))
                  }
                  className="h-7 max-w-[220px] text-xs"
                  placeholder="Sujet de la vidéo"
                />
                <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                  {m.url}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 shrink-0 opacity-0 transition-opacity group-hover:opacity-100"
                  onClick={() => onChange(media.filter((x) => x.id !== m.id))}
                  aria-label="Retirer"
                >
                  <Trash2 className="h-3 w-3 text-destructive" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {media.length > 0 && (
        <p
          className={cn(
            "rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs",
            "text-emerald-700 dark:text-emerald-400"
          )}
        >
          ✓ {media.length} média{media.length > 1 ? "s" : ""} fourni
          {media.length > 1 ? "s" : ""} — l&apos;IA les répartira dans les leçons les plus
          pertinentes au lieu d&apos;en générer. Décrivez chaque média pour l&apos;aider à
          bien le placer.
        </p>
      )}
    </div>
  );
}
