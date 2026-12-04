import { ChevronLeft, Info, MessagesSquare } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GenerateSetButton } from "@/components/interviews/generate-set-button";
import { QuestionCard } from "@/components/interviews/question-card";
import { EmptyState, Progress } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { AppError } from "@/lib/result";
import { requireUserPage } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { getInterviewSet } from "@/server/services/interviews";

export const metadata: Metadata = { title: "Interview practice" };

const CATEGORY = { technical: "Skills", project: "Project", system_design: "System design", coding: "Coding", behavioral: "Behavioral" } as const;

export default async function InterviewSetPage({ params }: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(jobId)) notFound();
  const user = await requireUserPage();
  let data: Awaited<ReturnType<typeof getInterviewSet>>;
  try {
    data = await getInterviewSet(await getDb(), user.id, jobId);
  } catch (e) {
    if (e instanceof AppError && e.code === "NOT_FOUND") notFound();
    throw e;
  }
  const { job, questions } = data;
  const practiced = questions.filter((q) => q.practiced).length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        className="mb-2"
        eyebrow={
          <Link href="/dashboard/interviews" className="inline-flex items-center gap-1 hover:text-foreground">
            <ChevronLeft className="size-3.5" aria-hidden /> Interview prep
          </Link>
        }
        title={`Practice: ${job.title}`}
        description={job.company ? `${job.company} · open a question to see what to cover and write your notes.` : "Open a question to see what to cover and write your notes."}
        actions={questions.length ? <GenerateSetButton jobId={job.id} rebuild /> : undefined}
      />

      {questions.length === 0 ? (
        <EmptyState
          icon={MessagesSquare}
          title="No questions yet"
          description="Build about 15 practice questions from this job and your profile."
          action={<GenerateSetButton jobId={job.id} size="md" variant="primary" />}
        />
      ) : (
        <>
          <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface px-4 py-3">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-medium">Progress</span>
              <span className="tabular-nums text-muted-foreground">{practiced} of {questions.length} practiced</span>
            </div>
            <Progress label="Practice progress" value={(practiced / questions.length) * 100} tone={practiced === questions.length ? "success" : "primary"} />
          </div>

          <ol className="flex flex-col gap-2" aria-label="Questions in interview order">
            {questions.map((q, i) => (
              <li key={q.id}>
                <QuestionCard index={i + 1} category={CATEGORY[q.category]} item={{ id: q.id, question: q.question, groundedIn: q.groundedIn, talkingPoints: q.talkingPoints, notes: q.notes, practiced: q.practiced }} />
              </li>
            ))}
          </ol>

          <p className="flex items-start gap-2 text-xs text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Talking points quote your own profile. If something is missing, add it to your profile and rebuild the questions.
          </p>
        </>
      )}
    </div>
  );
}
