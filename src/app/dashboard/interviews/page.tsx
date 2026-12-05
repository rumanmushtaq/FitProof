import { ChevronRight, MessagesSquare } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { GenerateSetButton } from "@/components/interviews/generate-set-button";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, Progress } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { requireUserPage } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { listInterviewSets } from "@/server/services/interviews";

export const metadata: Metadata = { title: "Interview prep" };

export default async function InterviewsPage() {
  const user = await requireUserPage();
  const sets = await listInterviewSets(await getDb(), user.id);
  const started = sets.filter((s) => s.total > 0);
  const notStarted = sets.filter((s) => s.total === 0);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        className="mb-2"
        title="Interview prep"
        description="Practice questions for each job, built from what the job asks for and what your profile can prove. Talking points come from your own roles and projects."
      />

      {sets.length === 0 ? (
        <EmptyState
          icon={MessagesSquare}
          title="Add a job to practice for"
          description="Questions are built from a job's requirements. Add a job description first."
          action={<Link href="/dashboard/jobs/new" className={buttonVariants()}>Add a job description</Link>}
        />
      ) : (
        <>
          {started.length > 0 && (
            <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
              {started.map((s) => {
                const pct = Math.round((s.practiced / s.total) * 100);
                return (
                  <li key={s.id}>
                    <Link href={`/dashboard/interviews/${s.id}`} className="group flex h-full flex-col gap-3 rounded-lg border border-border bg-surface p-4 transition-colors hover:border-foreground/40 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30">
                      <div className="flex items-start justify-between gap-3">
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{s.title}</span>
                          {s.company && <span className="block truncate text-[13px] text-muted-foreground">{s.company}</span>}
                        </span>
                        <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
                      </div>
                      <Progress label={`${s.title} practice progress`} value={pct} tone={pct === 100 ? "success" : "primary"} />
                      <p className="text-xs tabular-nums text-muted-foreground">{s.practiced} of {s.total} questions practiced</p>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}

          {notStarted.length > 0 && (
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Start practice for a job</CardTitle>
                  <CardDescription>About 15 questions per job: your background, the skills you&apos;ve proven, honest answers for gaps, and common behavioral questions.</CardDescription>
                </div>
              </CardHeader>
              <CardContent className="pt-3">
                <ul className="divide-y divide-border">
                  {notStarted.map((s) => (
                    <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                      <div className="min-w-0 flex-1 basis-60">
                        <Link href={`/dashboard/jobs/${s.id}`} className="font-medium hover:underline">{s.title}</Link>
                        {s.company && <p className="text-[13px] text-muted-foreground">{s.company}</p>}
                      </div>
                      <GenerateSetButton jobId={s.id} />
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
