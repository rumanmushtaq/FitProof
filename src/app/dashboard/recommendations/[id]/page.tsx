import { CheckCircle2, ChevronLeft, Clock, FolderGit2, Target } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DIFFICULTY_LABEL, REC_STATUS, REC_STEPS, weeksLabel } from "@/components/recommendations/meta";
import { DeleteIdeaButton, StatusControl } from "@/components/recommendations/status-control";
import { VerifyForm } from "@/components/recommendations/verify-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { AppError } from "@/lib/result";
import { cn, formatDate } from "@/lib/utils";
import { requireUserPage } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { getRecommendation } from "@/server/services/recommendations";

export const metadata: Metadata = { title: "Project idea" };

export default async function RecommendationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const user = await requireUserPage();
  let data: Awaited<ReturnType<typeof getRecommendation>>;
  try {
    data = await getRecommendation(await getDb(), user.id, id);
  } catch (e) {
    if (e instanceof AppError && e.code === "NOT_FOUND") notFound();
    throw e;
  }
  const { rec, progress, job, project } = data;
  const plan = rec.plan;
  const stepIndex = REC_STEPS.indexOf(rec.status);
  const jobAlive = job && !job.deletedAt;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        className="mb-2"
        eyebrow={
          <Link href="/dashboard/recommendations" className="inline-flex items-center gap-1 hover:text-foreground">
            <ChevronLeft className="size-3.5" aria-hidden /> Project ideas
          </Link>
        }
        title={rec.title}
        description={rec.overview}
        actions={
          <>
            <DeleteIdeaButton id={rec.id} title={rec.title} />
            {rec.status !== "verified" && <StatusControl id={rec.id} status={rec.status} />}
          </>
        }
      />

      <ol aria-label="Progress" className="grid grid-cols-5 gap-1.5">
        {REC_STEPS.map((s, i) => (
          <li key={s} aria-current={i === stepIndex ? "step" : undefined} className="flex min-w-0 flex-col gap-1.5">
            <span className={cn("h-1.5 rounded-full", i <= stepIndex ? (rec.status === "verified" ? "bg-success" : "bg-primary") : "bg-muted")} />
            <span className={cn("truncate text-xs", i === stepIndex ? "font-medium text-foreground" : "text-muted-foreground")}>{REC_STATUS[s].label}</span>
          </li>
        ))}
      </ol>

      {rec.status === "verified" && (
        <Alert
          tone="success"
          title="Verified and added to your profile"
          action={jobAlive ? <Button size="sm" variant="secondary" asChild><Link href={`/dashboard/jobs/${job.id}`}>Re-run match</Link></Button> : undefined}
        >
          {project ? <>It now appears in <Link href="/dashboard/projects" className="underline">Projects</Link> as “{project.title}” and counts as evidence for the skills you confirmed.</> : "It counts as evidence for the skills you confirmed."}
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Why this project</CardTitle>
                <CardDescription>{plan.problem}</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              <div>
                <h3 className="mb-2 text-sm font-medium text-muted-foreground">What to build</h3>
                <ul className="flex flex-col gap-1.5 text-sm">
                  {plan.features.map((f) => (
                    <li key={f} className="flex gap-2"><span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" /> {f}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="mb-2 text-sm font-medium text-muted-foreground">Steps</h3>
                <ol className="flex flex-col gap-3">
                  {plan.phases.map((p, i) => (
                    <li key={p.name} className="rounded-lg border border-border px-3.5 py-3">
                      <p className="text-sm font-medium"><span className="mr-1.5 text-muted-foreground tabular-nums">{i + 1}.</span>{p.name}</p>
                      <ul className="mt-1.5 flex flex-col gap-1 text-[13px] text-muted-foreground">
                        {p.tasks.map((t) => <li key={t}>– {t}</li>)}
                      </ul>
                    </li>
                  ))}
                </ol>
              </div>
            </CardContent>
          </Card>

          {rec.status === "completed" && (
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Verify your finished project</CardTitle>
                  <CardDescription>Your repo, your description and the skills you used become a verified project in your profile. Nothing from this plan is copied over.</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <VerifyForm id={rec.id} suggestedSkills={[...plan.gapSkills, ...plan.knownSkills].map((s) => s.name)} />
              </CardContent>
            </Card>
          )}
        </div>

        <aside className="flex flex-col gap-6">
          <Card>
            <CardContent className="flex flex-col gap-4">
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div><dt className="text-xs text-muted-foreground">Level</dt><dd className="font-medium">{DIFFICULTY_LABEL[rec.difficulty]}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Time</dt><dd className="inline-flex items-center gap-1 font-medium"><Clock className="size-3.5" aria-hidden /> {weeksLabel(rec.estimatedWeeks) ?? "—"}</dd></div>
              </dl>
              {plan.gapSkills.length > 0 && (
                <div>
                  <h3 className="mb-1.5 text-xs text-muted-foreground">Closes these gaps</h3>
                  <ul className="flex flex-wrap gap-1.5">
                    {plan.gapSkills.map((s) => <li key={s.slug} className="rounded-sm border border-dashed border-danger/50 px-1.5 py-0.5 text-[13px] text-danger">{s.name}</li>)}
                  </ul>
                </div>
              )}
              {plan.knownSkills.length > 0 && (
                <div>
                  <h3 className="mb-1.5 text-xs text-muted-foreground">Built with what you know</h3>
                  <ul className="flex flex-wrap gap-1.5">
                    {plan.knownSkills.map((s) => <li key={s.slug} className="rounded-sm bg-highlight-soft px-1.5 py-0.5 text-[13px]">{s.name}</li>)}
                  </ul>
                </div>
              )}
              {job && (
                <p className="flex items-start gap-1.5 text-[13px] text-muted-foreground">
                  <Target className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  <span>For {jobAlive ? <Link href={`/dashboard/jobs/${job.id}`} className="text-foreground hover:underline">{job.title}</Link> : job.title}{job.company ? ` at ${job.company}` : ""}</span>
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><FolderGit2 className="size-4 text-muted-foreground" aria-hidden /> What to show</CardTitle></CardHeader>
            <CardContent>
              <ul className="flex flex-col gap-2 text-[13px]">
                {plan.evidence.map((e) => <li key={e} className="flex gap-2"><CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden /> {e}</li>)}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>History</CardTitle></CardHeader>
            <CardContent>
              <ol className="flex flex-col gap-2 text-[13px]">
                {progress.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2">
                    <Badge tone={REC_STATUS[p.toStatus].tone}>{REC_STATUS[p.toStatus].label}</Badge>
                    <time className="text-muted-foreground" dateTime={p.createdAt.toISOString()}>{formatDate(p.createdAt, { month: "short", day: "numeric" })}</time>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}
