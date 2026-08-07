"use client";

import * as React from "react";
import { Languages, Pause, Play, Volume2 } from "lucide-react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// ============================================================
// Lecteur de voix off avec sous-titres WebVTT synchronisés FR/EN
// ============================================================

interface VttCue {
  start: number;
  end: number;
  text: string;
}

function parseVtt(vtt: string): VttCue[] {
  const cues: VttCue[] = [];
  const blocks = vtt.split(/\n\n+/);
  for (const block of blocks) {
    const lines = block.trim().split("\n");
    const timing = lines.find((l) => l.includes("-->"));
    if (!timing) continue;
    const [startStr, endStr] = timing.split("-->").map((s) => s.trim());
    const text = lines.slice(lines.indexOf(timing) + 1).join(" ");
    cues.push({ start: toSeconds(startStr), end: toSeconds(endStr), text });
  }
  return cues;
}

function toSeconds(t: string): number {
  const parts = t.replace(",", ".").split(":").map(parseFloat);
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] ?? 0;
}

export function AudioPlayer({
  src,
  vttFr,
  vttEn,
}: {
  src: string;
  vttFr?: string | null;
  vttEn?: string | null;
}) {
  const audioRef = React.useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = React.useState(false);
  const [time, setTime] = React.useState(0);
  const [duration, setDuration] = React.useState(0);
  const [lang, setLang] = React.useState<"fr" | "en">("fr");

  const cues = React.useMemo(() => {
    const vtt = lang === "fr" ? vttFr : vttEn;
    return vtt ? parseVtt(vtt) : [];
  }, [lang, vttFr, vttEn]);

  const activeCue = cues.find((c) => time >= c.start && time <= c.end);

  function toggle() {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) audio.pause();
    else audio.play();
  }

  return (
    <div className="glass space-y-3 rounded-xl border p-4">
      <audio
        ref={audioRef}
        src={src}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onEnded={() => setPlaying(false)}
      />
      <div className="flex items-center gap-3">
        <Button variant="gradient" size="icon" onClick={toggle} aria-label={playing ? "Pause" : "Lecture"}>
          {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </Button>
        <Volume2 className="h-4 w-4 text-muted-foreground" />
        <div
          className="relative h-1.5 flex-1 cursor-pointer rounded-full bg-secondary"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = (e.clientX - rect.left) / rect.width;
            if (audioRef.current) audioRef.current.currentTime = ratio * duration;
          }}
        >
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-[hsl(var(--brand-primary))] to-[hsl(var(--brand-secondary))]"
            style={{ width: duration ? `${(time / duration) * 100}%` : 0 }}
          />
        </div>
        <span className="font-mono text-xs text-muted-foreground">
          {format(time)} / {format(duration)}
        </span>
        {(vttFr || vttEn) && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setLang(lang === "fr" ? "en" : "fr")}
            aria-label="Changer la langue des sous-titres"
          >
            <Languages className="h-3.5 w-3.5" />
            {lang.toUpperCase()}
          </Button>
        )}
      </div>

      {/* Sous-titres synchronisés */}
      {cues.length > 0 && (
        <motion.p
          key={activeCue?.text ?? "idle"}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className={cn(
            "min-h-[2.5rem] rounded-lg bg-black/70 px-4 py-2 text-center text-sm text-white",
            !activeCue && "text-white/40"
          )}
        >
          {activeCue?.text ?? (playing ? "…" : "Sous-titres " + lang.toUpperCase())}
        </motion.p>
      )}
    </div>
  );
}

function format(seconds: number): string {
  if (!isFinite(seconds)) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}
