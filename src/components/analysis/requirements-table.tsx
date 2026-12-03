"use client";
import { Award, Briefcase, FolderGit2, GraduationCap, ListChecks, UserRound, type LucideIcon } from "lucide-react";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { Evidence, MatchStatus } from "@/server/matching/engine";
import { KIND_LABEL, STATUS_META, STATUS_ORDER, toneSoft } from "./meta";

export interface ResultRow {
  id: string;
  text: string;
  kind: keyof typeof KIND_LABEL;
  importance: "required" | "preferred";
  status: MatchStatus;
  credit: number;
  explanation: string;
  evidence: Evidence[];
}

const SOURCE: Record<Evidence["source"], { icon: LucideIcon; label: string }> = {
  employment: { icon: Briefcase, label: "Role" },
  project: { icon: FolderGit2, label: "Project" },
  skill_list: { icon: ListChecks, label: "Skills list" },
  education: { icon: GraduationCap, label: "Education" },
  certification: { icon: Award, label: "Certification" },
  profile: { icon: UserRound, label: "Profile" },
};

type Filter = MatchStatus | "all";

export function RequirementsTable({ rows }: { rows: ResultRow[] }) {
  const [filter, setFilter] = React.useState<Filter>("all");
  const [onlyRequired, setOnlyRequired] = React.useState(false);
  const counts = Object.fromEntries(STATUS_ORDER.map((s) => [s, 0])) as Record<MatchStatus, number>;
  for (const r of rows) counts[r.status]++;

  const sorted = [...rows].sort(
    (a, b) =>
      (a.importance === b.importance ? 0 : a.importance === "required" ? -1 : 1) ||
      STATUS_ORDER.indexOf(b.status) - STATUS_ORDER.indexOf(a.status) ||
      a.credit - b.credit,
  );
  const visible = sorted.filter((r) => (filter === "all" || r.status === filter) && (!onlyRequired || r.importance === "required"));

  const chip = (value: Filter, label: string, count: number, tone?: keyof typeof toneSoft) => {
    const active = filter === value;
    return (
      <button
        key={value}
        type="button"
        aria-pressed={active}
        onClick={() => setFilter(value)}
        disabled={value !== "all" && count === 0}
        className={cn(
          "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45",
          active ? "border-foreground bg-foreground text-background" : "border-border bg-surface text-foreground hover:border-border-strong",
        )}
      >
        {tone && <span className={cn("size-2 rounded-full", active ? "bg-background" : toneDot[tone])} aria-hidden />}
        {label}
        <span className={cn("tabular-nums", active ? "text-background/70" : "text-muted-foreground")}>{count}</span>
      </button>
    );
  };

  return (
    <div>
      <div className="flex flex-col gap-3 border-b border-border px-5 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-1.5">
          {chip("all", "All", rows.length)}
          {STATUS_ORDER.map((s) => chip(s, STATUS_META[s].label, counts[s], STATUS_META[s].tone))}
        </div>
        <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 text-[13px] text-muted-foreground">
          <input type="checkbox" checked={onlyRequired} onChange={(e) => setOnlyRequired(e.target.checked)} className="size-4 accent-[var(--primary)]" />
          Required only
        </label>
      </div>

      <p className="sr-only" aria-live="polite">
        Showing {visible.length} of {rows.length} requirements
      </p>

      <div className="hidden grid-cols-[170px_minmax(0,1fr)_96px_64px] gap-4 border-b border-border bg-surface-2 px-5 py-2 text-xs font-medium text-muted-foreground md:grid" aria-hidden>
        <span>Status</span>
        <span>Requirement & evidence</span>
        <span>Importance</span>
        <span className="text-right">Credit</span>
      </div>

      {visible.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-muted-foreground">No requirements match this filter.</p>
      ) : (
        <ul className="divide-y divide-border">
          {visible.map((r) => {
            const m = STATUS_META[r.status];
            const Icon = m.icon;
            return (
              <li key={r.id} className="grid gap-x-4 gap-y-2 px-5 py-4 md:grid-cols-[170px_minmax(0,1fr)_96px_64px]">
                <div className="flex items-center justify-between gap-2 md:block">
                  <span className={cn("inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium", toneSoft[m.tone])}>
                    <Icon className="size-3.5" aria-hidden />
                    {m.label}
                  </span>
                  <span className="flex items-center gap-2 md:hidden">
                    <ImportanceBadge importance={r.importance} />
                    <span className="text-xs font-medium tabular-nums">{Math.round(r.credit * 100)}% credit</span>
                  </span>
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium">
                    {r.text}
                    <span className="ml-2 align-middle text-xs font-normal text-muted-foreground">{KIND_LABEL[r.kind]}</span>
                  </p>
                  <p className="mt-1 text-[13px] text-muted-foreground">{r.explanation}</p>
                  {r.evidence.length > 0 && (
                    <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Evidence">
                      {r.evidence.map((e, i) => {
                        const S = SOURCE[e.source] ?? SOURCE.profile;
                        const SIcon = S.icon;
                        return (
                          <li key={i} className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-border bg-surface-2 px-2 py-1 text-xs">
                            <SIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                            <span className="sr-only">{S.label}: </span>
                            <span className="truncate">{e.label}</span>
                            {e.years != null && e.years > 0 && <span className="shrink-0 tabular-nums text-muted-foreground">· {e.years} yrs</span>}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
                <div className="hidden md:block">
                  <ImportanceBadge importance={r.importance} />
                </div>
                <div className="hidden text-right md:block">
                  <span className="text-sm font-semibold tabular-nums">{Math.round(r.credit * 100)}%</span>
                  <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
                    <div className="h-full rounded-full bg-foreground/60" style={{ width: `${Math.round(r.credit * 100)}%` }} />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

const toneDot: Record<keyof typeof toneSoft, string> = {
  success: "bg-success",
  primary: "bg-primary",
  warning: "bg-warning",
  danger: "bg-danger",
  info: "bg-info",
  neutral: "bg-muted-foreground",
};

function ImportanceBadge({ importance }: { importance: "required" | "preferred" }) {
  return importance === "required" ? <Badge tone="outline">Required</Badge> : <Badge tone="neutral">Preferred</Badge>;
}
