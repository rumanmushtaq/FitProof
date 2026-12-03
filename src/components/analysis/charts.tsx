"use client";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatDate } from "@/lib/utils";


const tooltipStyle = {
  contentStyle: {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: 8,
    boxShadow: "var(--shadow-md)",
    fontSize: 12,
    color: "var(--foreground)",
  },
  labelStyle: { color: "var(--muted-foreground)", marginBottom: 2 },
  itemStyle: { color: "var(--foreground)" },
  cursor: { fill: "var(--muted)", opacity: 0.6 },
} as const;

export function ScoreHistoryChart({ points, currentId }: { points: { id: string; score: number; createdAt: string }[]; currentId: string }) {
  const data = points.map((p, i) => ({ ...p, idx: i + 1, label: formatDate(p.createdAt, { month: "short", day: "numeric" }) }));
  return (
    <div className="h-44 w-full" aria-hidden inert>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart accessibilityLayer={false} data={data} margin={{ top: 10, right: 12, bottom: 0, left: -24 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
          <XAxis dataKey="idx" tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickFormatter={(v: number) => `#${v}`} />
          <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
          <Tooltip
            {...tooltipStyle}
            cursor={{ stroke: "var(--border-strong)" }}
            labelFormatter={(_l, payload) => {
              const p = payload?.[0]?.payload as (typeof data)[number] | undefined;
              return p ? `Run #${p.idx} · ${formatDate(p.createdAt, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}` : "";
            }}
            formatter={(v) => [`${Math.round(Number(v))} / 100`, "Match score"]}
          />
          <Line
            type="monotone"
            dataKey="score"
            stroke="var(--primary)"
            strokeWidth={2}
            isAnimationActive={false}
            dot={(props: { cx?: number; cy?: number; payload?: (typeof data)[number]; index?: number }) => {
              const current = props.payload?.id === currentId;
              return (
                <circle
                  key={props.index}
                  cx={props.cx}
                  cy={props.cy}
                  r={current ? 5 : 3}
                  fill={current ? "var(--primary)" : "var(--surface)"}
                  stroke="var(--primary)"
                  strokeWidth={2}
                />
              );
            }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
