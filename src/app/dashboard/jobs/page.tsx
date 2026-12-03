import { Building2, FileSearch, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ScoreChip } from "@/components/analysis/score-chip";
import { DeleteJobButton } from "@/components/jobs/delete-job-button";
import { ExtractionBadge, fmtYears, seniorityLabel } from "@/components/jobs/labels";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { formatDate } from "@/lib/utils";
import { requireUserPage } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { listAnalyses } from "@/server/services/analysis";
import { listJobs } from "@/server/services/jobs";

export const metadata: Metadata = { title: "Jobs & matching" };

export default async function JobsPage() {
  const user = await requireUserPage();
  const db = await getDb();
  const [jobs, analyses] = await Promise.all([listJobs(db, user.id), listAnalyses(db, user.id, 500)]);
  // analyses are newest-first, so the first one seen per job is the latest
  const latest = new Map<string, { id: string; score: number }>();
  for (const a of analyses) if (!latest.has(a.jobId)) latest.set(a.jobId, { id: a.id, score: a.overallScore });

  return (
    <div>
      <PageHeader
        title="Jobs & matching"
        description="Saved job descriptions and their extracted requirements. Open one to review requirements and run a match analysis."
        actions={
          jobs.length > 0 && (
            <Button asChild>
              <Link href="/dashboard/jobs/new"><Plus /> Add job description</Link>
            </Button>
          )
        }
      />

      {jobs.length === 0 ? (
        <EmptyState
          icon={FileSearch}
          title="No saved job descriptions yet"
          description="Paste a job posting or upload a PDF/DOCX. We'll extract its requirements so you can review them and see how your evidence stacks up."
          action={
            <Button asChild>
              <Link href="/dashboard/jobs/new"><Plus /> Add your first job</Link>
            </Button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-xs">
          <div className="hidden grid-cols-[minmax(0,1fr)_120px_110px_90px_40px] gap-4 border-b border-border bg-surface-2 px-5 py-2.5 text-xs font-medium text-muted-foreground md:grid" aria-hidden>
            <span>Job</span>
            <span>Extraction</span>
            <span>Added</span>
            <span className="text-right">Latest match</span>
            <span />
          </div>
          <ul className="divide-y divide-border">
            {jobs.map((j) => {
              const l = latest.get(j.id);
              const sen = seniorityLabel(j.seniority);
              const yrs = fmtYears(j.minYears);
              return (
                <li key={j.id} className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-5 py-4 transition-colors hover:bg-surface-2 md:grid-cols-[minmax(0,1fr)_120px_110px_90px_40px]">
                  <div className="min-w-0">
                    <Link href={`/dashboard/jobs/${j.id}`} className="block truncate text-sm font-medium after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:rounded-md focus-visible:after:ring-2 focus-visible:after:ring-ring">
                      {j.title}
                    </Link>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                      {j.company && (
                        <span className="inline-flex items-center gap-1"><Building2 className="size-3" aria-hidden />{j.company}</span>
                      )}
                      {sen && <Badge tone="outline">{sen}</Badge>}
                      {yrs && <span className="tabular-nums">{yrs}</span>}
                    </p>
                  </div>
                  <div className="col-start-1 row-start-2 flex items-center gap-2 md:col-start-auto md:row-start-auto">
                    <ExtractionBadge mode={j.extractionMode} />
                    <span className="text-xs text-muted-foreground md:hidden">· Added {formatDate(j.createdAt, { month: "short", day: "numeric", year: "numeric" })}</span>
                  </div>
                  <span className="hidden text-[13px] tabular-nums text-muted-foreground md:block">{formatDate(j.createdAt, { month: "short", day: "numeric", year: "numeric" })}</span>
                  <div className="flex items-center justify-end">
                    {l ? (
                      <Link href={`/dashboard/analysis/${l.id}`} className="relative z-10 rounded-md" aria-label={`Latest match analysis for ${j.title}: ${Math.round(l.score)} out of 100`}>
                        <ScoreChip value={l.score} />
                      </Link>
                    ) : (
                      <span className="text-xs text-muted-foreground">Not analyzed</span>
                    )}
                  </div>
                  <div className="relative z-10 flex justify-end">
                    <DeleteJobButton id={j.id} title={j.title} />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
