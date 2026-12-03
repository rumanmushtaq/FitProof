import { Briefcase, FileText, FolderGit2, Info } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ScoreRing } from "@/components/ui/score";
import { cn } from "@/lib/utils";
import type { EvidenceTone } from "./evidence";

/**
 * Static, illustrative match report used as marketing art. The structure mirrors the
 * real analysis output (overall score, component scores, per-requirement evidence),
 * but every value here is sample data.
 */
const COMPONENTS: { label: string; value: number }[] = [
  { label: "Technical skills", value: 78 },
  { label: "Experience", value: 74 },
  { label: "Projects", value: 62 },
  { label: "Responsibilities", value: 70 },
];

const REQUIREMENTS: {
  name: string;
  importance: "Required" | "Preferred";
  status: string;
  tone: EvidenceTone;
  evidence?: { icon: "employment" | "project" | "skills"; text: string };
}[] = [
  { name: "PostgreSQL, 4+ years", importance: "Required", status: "Demonstrated in employment", tone: "success", evidence: { icon: "employment", text: "Backend Engineer · 5 yrs" } },
  { name: "Go", importance: "Required", status: "Demonstrated in a project", tone: "primary", evidence: { icon: "project", text: "Rate-limiter service (verified)" } },
  { name: "Kubernetes", importance: "Required", status: "Listed only", tone: "warning", evidence: { icon: "skills", text: "Skills list, no supporting evidence" } },
  { name: "Event-driven architecture", importance: "Preferred", status: "Needs verification", tone: "info", evidence: { icon: "skills", text: "Related: message queues" } },
  { name: "GraphQL", importance: "Preferred", status: "Missing", tone: "danger" },
];

const barTone: Record<"success" | "warning" | "danger", string> = { success: "bg-success", warning: "bg-warning", danger: "bg-danger" };
const toneFor = (v: number) => (v >= 75 ? "success" : v >= 50 ? "warning" : "danger");

const EvidenceIcon = ({ kind }: { kind: "employment" | "project" | "skills" }) => {
  const Icon = kind === "employment" ? Briefcase : kind === "project" ? FolderGit2 : FileText;
  return <Icon className="size-3.5 shrink-0" aria-hidden />;
};

export function MatchReportMock({ className }: { className?: string }) {
  return (
    <figure className={cn("relative", className)}>
      <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-lg">
        {/* window bar */}
        <div className="flex items-center justify-between gap-3 border-b border-border bg-surface-2 px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <p className="truncate text-[13px] font-medium">Senior Backend Engineer</p>
            <span className="hidden text-[13px] text-muted-foreground sm:inline">· sample job description</span>
          </div>
          <Badge tone="neutral">Match report</Badge>
        </div>

        <div className="grid gap-6 p-5 sm:grid-cols-[auto_1fr] sm:items-center">
          <div className="flex items-center gap-4 sm:flex-col sm:gap-2">
            <ScoreRing value={72} size={112} stroke={9} label="Job match" />
            <p className="max-w-[10rem] text-xs text-muted-foreground sm:text-center">Deterministic score, computed from your evidence</p>
          </div>
          <dl className="grid gap-3">
            {COMPONENTS.map((c) => (
              <div key={c.label} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1.5">
                <dt className="text-[13px] text-muted-foreground">{c.label}</dt>
                <dd className="text-[13px] font-medium tabular-nums">{c.value}</dd>
                <dd className="col-span-2 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                  <div className={cn("h-full rounded-full", barTone[toneFor(c.value)])} style={{ width: `${c.value}%` }} />
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="border-t border-border">
          <div className="flex items-center justify-between px-5 pb-2 pt-4">
            <p className="text-[13px] font-medium">Requirements</p>
            <p className="text-xs text-muted-foreground">5 of 14 shown</p>
          </div>
          <ul className="divide-y divide-border">
            {REQUIREMENTS.map((r) => (
              <li key={r.name} className="flex flex-col gap-1.5 px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-[13px] font-medium">
                    <span className="truncate">{r.name}</span>
                    <span className="shrink-0 text-[11px] font-normal text-muted-foreground">{r.importance}</span>
                  </p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                    {r.evidence ? (
                      <>
                        <EvidenceIcon kind={r.evidence.icon} />
                        <span className="truncate">{r.evidence.text}</span>
                      </>
                    ) : (
                      <>
                        <Info className="size-3.5 shrink-0" aria-hidden />
                        <span>No evidence in profile</span>
                      </>
                    )}
                  </p>
                </div>
                <Badge tone={r.tone} className="self-start sm:self-auto">{r.status}</Badge>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <figcaption className="mt-3 text-center text-xs text-muted-foreground">Illustrative example with sample data.</figcaption>
    </figure>
  );
}
