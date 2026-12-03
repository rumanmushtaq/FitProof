import { cn } from "@/lib/utils";

export const scoreTone = (s: number) => (s >= 75 ? "success" : s >= 50 ? "warning" : "danger") as "success" | "warning" | "danger";

/** Circular score gauge. Pure SVG, no client JS. */
export function ScoreRing({ value, size = 120, stroke = 10, label, className }: { value: number; size?: number; stroke?: number; label?: string; className?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const tone = scoreTone(value);
  const color = { success: "var(--success)", warning: "var(--warning)", danger: "var(--danger)" }[tone];
  return (
    <div className={cn("relative inline-grid place-items-center", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--muted)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} style={{ transition: "stroke-dashoffset 700ms cubic-bezier(.16,1,.3,1)" }} />
      </svg>
      <div className="absolute text-center">
        <div className="font-semibold tabular-nums tracking-tight" style={{ fontSize: size * 0.24 }}>{Math.round(value)}</div>
        {label && <div className="text-[11px] text-muted-foreground">{label}</div>}
      </div>
      <span className="sr-only">{label ?? "Score"}: {Math.round(value)} out of 100</span>
    </div>
  );
}
