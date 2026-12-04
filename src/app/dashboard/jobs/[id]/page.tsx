import { BarChart3, Building2, ChevronLeft, ChevronRight, FileText, MessagesSquare } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ScoreChip } from "@/components/analysis/score-chip";
import { JobActions } from "@/components/jobs/job-actions";
import { JobEditorProvider } from "@/components/jobs/job-context";
import { ExtractionBadge, fmtYears, seniorityLabel } from "@/components/jobs/labels";
import { RequirementsEditor } from "@/components/jobs/requirements-editor";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { AppError } from "@/lib/result";
import { formatDate } from "@/lib/utils";
import { aiAvailable } from "@/server/ai/provider";
import { requireUserPage } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { listAnalyses } from "@/server/services/analysis";
import { getJob } from "@/server/services/jobs";
import { getFullProfile } from "@/server/services/profile";
import { listResumes } from "@/server/services/resumes";
import { JobResumeCard } from "@/components/resumes/job-resume-card";

export const metadata: Metadata = { title: "Job description" };

const SOURCE_LABEL = { paste: "Pasted text", pdf: "PDF upload", docx: "DOCX upload" } as const;

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const user = await requireUserPage();
  const db = await getDb();
  let data: Awaited<ReturnType<typeof getJob>>;
  try {
    data = await getJob(db, user.id, id);
  } catch (e) {
    if (e instanceof AppError && e.code === "NOT_FOUND") notFound();
    throw e;
  }
  const { job, requirements } = data;
  const [allAnalyses, allResumes, profile] = await Promise.all([listAnalyses(db, user.id, 500), listResumes(db, user.id), getFullProfile(db, user.id)]);
  const analyses = allAnalyses.filter((a) => a.jobId === id);
  const jobResumes = allResumes.filter((r) => r.jobId === id);
  const profileEmpty = !profile.experiences.length && !profile.projects.length;
  const sen = seniorityLabel(job.seniority);
  const yrs = fmtYears(job.minYears);
  const ai = aiAvailable("jd_extraction");
  const editorKey = `${job.extractedAt?.getTime() ?? 0}-${job.updatedAt?.getTime() ?? 0}-${requirements.length}`;

  return (
    <JobEditorProvider>
      <PageHeader
        eyebrow={
          <Link href="/dashboard/jobs" className="inline-flex items-center gap-1 hover:text-foreground">
            <ChevronLeft className="size-3.5" aria-hidden /> Jobs & matching
          </Link>
        }
        title={job.title}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            {job.company && (
              <span className="inline-flex items-center gap-1"><Building2 className="size-3.5" aria-hidden /> {job.company}</span>
            )}
            {sen && <Badge tone="outline">{sen}</Badge>}
            {yrs && <span className="tabular-nums">{yrs} experience</span>}
            <ExtractionBadge mode={job.extractionMode} />
          </span>
        }
        actions={<JobActions jobId={job.id} title={job.title} requirementCount={requirements.length} aiEnabled={ai} />}
      />

      {job.extractionMode === "heuristic" && (
        <Alert tone="info" className="mb-6" title="Extracted with rule-based parsing">
          {ai
            ? "An AI provider is now configured — use Re-extract for a more accurate extraction, or review the requirements below."
            : "Review the requirements below: rule-based parsing can miss or mis-classify items. Fix them before running an analysis."}
        </Alert>
      )}
      {requirements.length === 0 && (
        <Alert tone="warning" className="mb-6" title="No requirements found">
          Add requirements below (or re-extract) before running a match analysis.
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col gap-6">
          <RequirementsEditor
            key={editorKey}
            jobId={job.id}
            job={{
              title: job.title,
              company: job.company,
              seniority: job.seniority,
              minYears: job.minYears,
              requirements: requirements.map((r) => ({ kind: r.kind, importance: r.importance, text: r.text, minYears: r.minYears })),
            }}
          />

          <details className="group rounded-xl border border-border bg-surface shadow-xs">
            <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl px-5 py-4 text-[15px] font-semibold [&::-webkit-details-marker]:hidden">
              <FileText className="size-4 text-muted-foreground" aria-hidden />
              Original job description
              <span className="ml-1 text-xs font-normal text-muted-foreground">{SOURCE_LABEL[job.source]} · {job.rawText.length.toLocaleString()} characters</span>
              <ChevronRight className="ml-auto size-4 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden />
            </summary>
            <div className="border-t border-border px-5 py-4">
              <pre className="max-h-[480px] overflow-auto whitespace-pre-wrap break-words font-sans text-[13px] leading-relaxed text-foreground/85">{job.rawText}</pre>
            </div>
          </details>
        </div>

        <aside className="flex flex-col gap-6 lg:sticky lg:top-6 lg:self-start">
          <JobResumeCard jobId={job.id} requirementCount={requirements.length} profileEmpty={profileEmpty} resumes={jobResumes.map((r) => ({ id: r.id, name: r.name, currentVersion: r.currentVersion }))} />
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Match analyses</CardTitle>
                <CardDescription>{analyses.length ? "Every run is kept so you can track progress." : "Run an analysis to see your score."}</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="pt-3">
              {analyses.length === 0 ? (
                <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border px-4 py-6 text-center">
                  <BarChart3 className="size-5 text-muted-foreground" aria-hidden />
                  <p className="text-xs text-muted-foreground">No analyses yet. Use <span className="font-medium text-foreground">Run match analysis</span> above.</p>
                </div>
              ) : (
                <ul className="-mx-2 flex flex-col">
                  {analyses.slice(0, 10).map((a, i) => (
                    <li key={a.id}>
                      <Link href={`/dashboard/analysis/${a.id}`} className="flex items-center gap-3 rounded-md px-2 py-2 transition-colors hover:bg-surface-2">
                        <ScoreChip value={a.overallScore} size="sm" />
                        <span className="min-w-0 flex-1 text-[13px]">
                          <time dateTime={new Date(a.createdAt).toISOString()}>{formatDate(a.createdAt, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</time>
                          {i === 0 && <span className="ml-1.5 text-xs text-muted-foreground">Latest</span>}
                        </span>
                        <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Interview practice</CardTitle>
                <CardDescription>Questions for this job with talking points from your own roles and projects.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="pt-3">
              <Link href={`/dashboard/interviews/${job.id}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                <MessagesSquare /> Practice for this job
              </Link>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="text-xs leading-relaxed text-muted-foreground">
              <p className="mb-1.5 text-[13px] font-medium text-foreground">How scoring works</p>
              Each requirement is matched against evidence in your profile: roles, verified projects, skills, education and certifications. The score is deterministic — no AI decides it. Adjust component weights with <span className="font-medium text-foreground">Scoring weights</span>.
            </CardContent>
          </Card>
        </aside>
      </div>
    </JobEditorProvider>
  );
}
