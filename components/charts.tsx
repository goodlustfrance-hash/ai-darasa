"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

// ============================================================
// Graphiques SVG légers (aucune dépendance externe).
// Couleurs pilotées par les variables de marque blanche.
// ============================================================

export interface Point {
  label: string;
  value: number;
}

/** Courbe avec aire dégradée et points interactifs. */
export function AreaChart({
  data,
  height = 200,
  suffix = "",
  className,
}: {
  data: Point[];
  height?: number;
  suffix?: string;
  className?: string;
}) {
  const [hover, setHover] = React.useState<number | null>(null);
  const id = React.useId();

  if (data.length === 0) return null;

  const W = 600;
  const H = height;
  const padY = 16;
  const max = Math.max(...data.map((d) => d.value), 1);
  const stepX = data.length > 1 ? W / (data.length - 1) : W;

  const pts = data.map((d, i) => ({
    x: i * stepX,
    y: H - padY - (d.value / max) * (H - padY * 2),
    ...d,
  }));

  const line = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ");
  const area = `${line} L${W},${H} L0,${H} Z`;

  return (
    <div className={cn("relative w-full", className)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height }} preserveAspectRatio="none">
        <defs>
          <linearGradient id={`grad-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="hsl(var(--brand-primary))" stopOpacity="0.35" />
            <stop offset="100%" stopColor="hsl(var(--brand-primary))" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Lignes de repère */}
        {[0.25, 0.5, 0.75].map((r) => (
          <line
            key={r}
            x1={0}
            x2={W}
            y1={padY + r * (H - padY * 2)}
            y2={padY + r * (H - padY * 2)}
            stroke="hsl(var(--border))"
            strokeDasharray="4 6"
            strokeWidth={1}
          />
        ))}

        <motion.path
          d={area}
          fill={`url(#grad-${id})`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8 }}
        />
        <motion.path
          d={line}
          fill="none"
          stroke="hsl(var(--brand-primary))"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
          vectorEffect="non-scaling-stroke"
        />

        {pts.map((p, i) => (
          <g key={i}>
            <circle
              cx={p.x}
              cy={p.y}
              r={hover === i ? 6 : 3.5}
              fill="hsl(var(--brand-primary))"
              stroke="hsl(var(--background))"
              strokeWidth={2}
              className="transition-all"
            />
            <rect
              x={p.x - stepX / 2}
              y={0}
              width={stepX}
              height={H}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            />
          </g>
        ))}
      </svg>

      {/* Étiquettes de l'axe X */}
      <div className="mt-1 flex justify-between text-[10px] text-muted-foreground">
        {data.map((d, i) => (
          <span
            key={i}
            className={cn(
              "flex-1 text-center",
              data.length > 8 && i % 2 !== 0 && "invisible sm:visible"
            )}
          >
            {d.label}
          </span>
        ))}
      </div>

      {hover !== null && (
        <div
          className="glass-strong pointer-events-none absolute -translate-x-1/2 -translate-y-full rounded-lg px-2.5 py-1.5 text-xs shadow-lg"
          style={{ left: `${(pts[hover].x / W) * 100}%`, top: `${(pts[hover].y / H) * height}px` }}
        >
          <span className="font-semibold text-primary">
            {data[hover].value}
            {suffix}
          </span>
          <span className="ml-1.5 text-muted-foreground">{data[hover].label}</span>
        </div>
      )}
    </div>
  );
}

/** Histogramme horizontal ou vertical avec valeurs. */
export function BarChart({
  data,
  height = 200,
  suffix = "",
  horizontal = false,
}: {
  data: Point[];
  height?: number;
  suffix?: string;
  horizontal?: boolean;
}) {
  const max = Math.max(...data.map((d) => d.value), 1);

  if (horizontal) {
    return (
      <div className="space-y-2.5">
        {data.map((d, i) => (
          <div key={d.label} className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">{d.label}</span>
              <span className="font-medium tabular-nums text-primary">
                {d.value}
                {suffix}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-secondary">
              <motion.div
                className="h-full rounded-full bg-gradient-to-r from-[hsl(var(--brand-primary))] to-[hsl(var(--brand-secondary))]"
                initial={{ width: 0 }}
                animate={{ width: `${(d.value / max) * 100}%` }}
                transition={{ duration: 0.7, delay: i * 0.06, ease: [0.22, 1, 0.36, 1] }}
              />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="flex items-end justify-between gap-2" style={{ height }}>
      {data.map((d, i) => (
        <div key={d.label} className="group flex flex-1 flex-col items-center gap-1.5">
          <span className="text-[10px] font-medium tabular-nums text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100">
            {d.value}
            {suffix}
          </span>
          <motion.div
            className="w-full rounded-t-md bg-gradient-to-t from-[hsl(var(--brand-primary))] to-[hsl(var(--brand-secondary))] opacity-80 transition-opacity group-hover:opacity-100"
            initial={{ height: 0 }}
            animate={{ height: `${(d.value / max) * 100}%` }}
            transition={{ duration: 0.7, delay: i * 0.05, ease: [0.22, 1, 0.36, 1] }}
          />
          <span className="text-[10px] text-muted-foreground">{d.label}</span>
        </div>
      ))}
    </div>
  );
}

/** Anneau de répartition avec légende. */
export function DonutChart({
  data,
  size = 160,
}: {
  data: (Point & { color?: string })[];
  size?: number;
}) {
  const total = data.reduce((a, d) => a + d.value, 0) || 1;
  const R = 60;
  const C = 2 * Math.PI * R;
  const COLORS = ["#8b5cf6", "#06b6d4", "#10b981", "#f59e0b", "#ef4444", "#ec4899"];

  let offset = 0;

  return (
    <div className="flex flex-wrap items-center gap-6">
      <svg width={size} height={size} viewBox="0 0 160 160" className="shrink-0 -rotate-90">
        <circle cx="80" cy="80" r={R} fill="none" stroke="hsl(var(--secondary))" strokeWidth="20" />
        {data.map((d, i) => {
          const len = (d.value / total) * C;
          const el = (
            <motion.circle
              key={d.label}
              cx="80"
              cy="80"
              r={R}
              fill="none"
              stroke={d.color ?? COLORS[i % COLORS.length]}
              strokeWidth="20"
              strokeDasharray={`${len} ${C - len}`}
              strokeDashoffset={-offset}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5, delay: i * 0.1 }}
            />
          );
          offset += len;
          return el;
        })}
      </svg>
      <div className="space-y-1.5">
        {data.map((d, i) => (
          <div key={d.label} className="flex items-center gap-2 text-sm">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ background: d.color ?? COLORS[i % COLORS.length] }}
            />
            <span className="text-muted-foreground">{d.label}</span>
            <span className="ml-auto font-medium tabular-nums">{d.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
