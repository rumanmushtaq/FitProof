"use client";
import { AlertTriangle, CheckCircle2, ChevronDown, Info, XCircle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/feedback";
import { scoreTone } from "@/components/ui/score";
import type { CheckStatus, QualityReport } from "@/lib/resume/quality";
import { cn } from "@/lib/utils";

const STATUS: Record<CheckStatus, { icon: typeof CheckCircle2; cls: string; label: string }> = {
  pass: { icon: CheckCircle2, cls: "text-success", label: "Passed" },
  warn: { icon: AlertTriangle, cls: "text-warning-ink", label: "Needs work" },
  fail: { icon: XCircle, cls: "text-danger", label: "Problem" },
};

/** Live Resume Quality (ATS) Score for the content shown in the editor. */
export function QualityPanel({ report }: { report: QualityReport }) {
  const order: CheckStatus[] = ["fail", "warn", "pass"];
  const checks = [...report.checks].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || b.weight - a.weight);
  const open = checks.filter((c) => c.status !== "pass").length;
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardContent className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-sm font-medium">Resume quality</p>
            <p className="text-2xl font-semibold tabular-nums">{report.score}<span className="text-sm font-normal text-muted-foreground">/100</span></p>
          </div>
          <Progress label="Resume quality score" value={report.score} tone={scoreTone(report.score)} className="h-2" />
          <p className="text-[13px] text-muted-foreground">
            {open === 0 ? "Every check passes." : `${open} of ${checks.length} checks need attention.`} Updates as you edit. Checks only what will be exported.
          </p>
        </CardContent>
      </Card>

      <ul className="flex flex-col gap-2">
        {checks.map((c) => {
          const s = STATUS[c.status];
          return (
            <li key={c.id}>
              <details className="group rounded-lg border border-border bg-surface" open={c.status === "fail"}>
                <summary className="flex cursor-pointer list-none items-start gap-2.5 px-3.5 py-3 [&::-webkit-details-marker]:hidden">
                  <s.icon className={cn("mt-0.5 size-4 shrink-0", s.cls)} aria-label={s.label} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{c.label}</span>
                    <span className="block text-[13px] text-muted-foreground">{c.summary}</span>
                  </span>
                  {c.issues.length > 0 && <ChevronDown className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />}
                </summary>
                {c.issues.length > 0 && (
                  <ul className="flex flex-col gap-2 border-t border-border px-3.5 py-3">
                    {c.issues.map((i, n) => (
                      <li key={n} className="text-[13px]">
                        <span className="font-medium">{i.where}</span>
                        {i.text && <span className="mt-0.5 block text-muted-foreground">“{i.text}”</span>}
                        <span className="mt-0.5 block">{i.fix}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </details>
            </li>
          );
        })}
      </ul>

      <p className="flex items-start gap-2 text-xs text-muted-foreground">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        Resume quality is about format and writing. It is separate from the job match score and never changes it.
      </p>
    </div>
  );
}
