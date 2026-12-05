import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronRight,
  Circle,
  FileSearch,
  Plus,
  Target,
  UserRound,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ScoreChip } from "@/components/analysis/score-chip";
import { stepHint, stepHref } from "@/components/dashboard/profile-steps";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState, Progress } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { ScoreRing } from "@/components/ui/score";
import { cn, formatDate, relativeTime } from "@/lib/utils";
import { requireUserPage } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { listAnalyses } from "@/server/services/analysis";
import { listJobs } from "@/server/services/jobs";
import { getFullProfile, profileCompleteness } from "@/server/services/profile";

export const metadata: Metadata = { title: "Overview" };

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUserPage();
  const db = await getDb();
  const [sp, profile, jobs, analyses] = await Promise.all([
    searchParams,
    getFullProfile(db, user.id),
    listJobs(db, user.id),
    listAnalyses(db, user.id, 50),
  ]);
  const welcome = sp.welcome === "1";
  const completeness = profileCompleteness(profile);
  const firstName = (profile.profile?.fullName || user.name).split(" ")[0];
  const recent = analyses.slice(0, 6);
  const bestA = analyses.reduce<(typeof analyses)[number] | null>(
    (m, a) => (m === null || a.overallScore > m.overallScore ? a : m),
    null,
  );
  const best = bestA?.overallScore ?? null;

  const checklist = [
    {
      done: user.emailVerified,
      label: "Verify your email",
      hint: "Use the banner above to resend the link.",
      href: null,
    },
    {
      done: completeness.score >= 70,
      label: "Build your profile",
      hint: "Skills, roles and projects are the evidence we match against.",
      href: "/dashboard/profile",
    },
    {
      done: jobs.length > 0,
      label: "Add a job description",
      hint: "Paste or upload a JD you're interested in.",
      href: "/dashboard/jobs/new",
    },
    {
      done: analyses.length > 0,
      label: "Run your first match analysis",
      hint: "See exactly what's proven, weak or missing.",
      href: jobs[0] ? `/dashboard/jobs/${jobs[0].id}` : "/dashboard/jobs/new",
    },
  ];
  const checklistDone = checklist.filter((c) => c.done).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="dark aurora relative overflow-hidden rounded-2xl px-5 py-7 text-foreground sm:px-8 sm:py-9">
        <PageHeader
          eyebrow={formatDate(new Date(), {
            weekday: "long",
            month: "long",
            day: "numeric",
          })}
          title={
            welcome
              ? `Welcome to Fitproof, ${firstName}`
              : `Welcome back, ${firstName}`
          }
          description="Your evidence-based view of how your profile matches the roles you want."
          actions={
            <>
              <Button variant="secondary" asChild>
                <Link href="/dashboard/profile">
                  <UserRound /> Complete profile
                </Link>
              </Button>
              <Button asChild>
                <Link href="/dashboard/jobs/new">
                  <Plus /> Analyze a job
                </Link>
              </Button>
            </>
          }
        />
      </div>

      {welcome && (
        <Card className="overflow-hidden border-primary/25 bg-[linear-gradient(135deg,var(--primary-soft),var(--surface)_60%)]">
          <CardHeader>
            <div>
              <CardTitle>Get set up in four steps</CardTitle>
              <CardDescription>
                <span className="tabular-nums">{checklistDone}</span> of{" "}
                <span className="tabular-nums">{checklist.length}</span> done.
                Matching works best once your profile has real evidence.
              </CardDescription>
            </div>
            <Badge tone="primary">First run</Badge>
          </CardHeader>
          <CardContent>
            <ol className="grid gap-2 sm:grid-cols-2">
              {checklist.map((c, i) => {
                const body = (
                  <>
                    {c.done ? (
                      <CheckCircle2
                        className="mt-0.5 size-4 shrink-0 text-success"
                        aria-hidden
                      />
                    ) : (
                      <Circle
                        className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                        aria-hidden
                      />
                    )}
                    <span className="min-w-0 flex-1">
                      <span
                        className={cn(
                          "block text-sm font-medium",
                          c.done && "text-muted-foreground line-through",
                        )}
                      >
                        {i + 1}. {c.label}
                        <span className="sr-only">
                          {c.done ? " (done)" : " (to do)"}
                        </span>
                      </span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {c.hint}
                      </span>
                    </span>
                    {c.href && !c.done && (
                      <ChevronRight
                        className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                        aria-hidden
                      />
                    )}
                  </>
                );
                return (
                  <li key={c.label}>
                    {c.href && !c.done ? (
                      <Link
                        href={c.href}
                        className="flex items-start gap-3 rounded-lg border border-border bg-surface px-3.5 py-3 shadow-xs transition-colors hover:border-border-strong"
                      >
                        {body}
                      </Link>
                    ) : (
                      <div className="flex items-start gap-3 rounded-lg border border-border bg-surface/60 px-3.5 py-3">
                        {body}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Profile completeness"
          value={`${completeness.score}%`}
          href="/dashboard/profile"
          hint={
            completeness.missing.length
              ? `${completeness.missing.length} item${completeness.missing.length > 1 ? "s" : ""} to add`
              : "All set"
          }
        >
          <Progress label="Profile completeness"
            value={completeness.score}
            tone={
              completeness.score >= 75
                ? "success"
                : completeness.score >= 50
                  ? "warning"
                  : "danger"
            }
            className="mt-3"
          />
        </StatCard>
        <StatCard
          label="Saved jobs"
          value={String(jobs.length)}
          href="/dashboard/jobs"
          hint={
            jobs.length
              ? "View and edit requirements"
              : "Add your first job description"
          }
        />
        <StatCard
          label="Best match score"
          value={best === null ? "—" : String(Math.round(best))}
          href={bestA ? `/dashboard/analysis/${bestA.id}` : "/dashboard/jobs"}
          hint={
            bestA
              ? `${bestA.jobTitle} · ${analyses.length} analys${analyses.length > 1 ? "es" : "is"} run`
              : "No analyses yet"
          }
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] 2xl:grid-cols-[minmax(0,1fr)_400px]">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Recent analyses</CardTitle>
              <CardDescription>
                Job match scores are deterministic and evidence-based.
              </CardDescription>
            </div>
            {analyses.length > 0 && (
              <Button variant="ghost" size="sm" asChild>
                <Link href="/dashboard/jobs">
                  All jobs <ArrowRight />
                </Link>
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {recent.length === 0 ? (
              <EmptyState
                icon={jobs.length ? BarChart3 : FileSearch}
                title={
                  jobs.length
                    ? "Run your first match analysis"
                    : "No analyses yet"
                }
                description={
                  jobs.length
                    ? "You have saved jobs. Open one and run a match analysis to see what's proven, weak and missing."
                    : "Add a job description and we'll compare every requirement against the evidence in your profile."
                }
                action={
                  <Button asChild>
                    <Link
                      href={
                        jobs[0]
                          ? `/dashboard/jobs/${jobs[0].id}`
                          : "/dashboard/jobs/new"
                      }
                    >
                      {jobs[0] ? (
                        <>
                          <Target /> Open {jobs[0].title}
                        </>
                      ) : (
                        <>
                          <Plus /> Analyze a job
                        </>
                      )}
                    </Link>
                  </Button>
                }
                className="py-10"
              />
            ) : (
              <ul className="-mx-2 flex flex-col">
                {recent.map((a) => (
                  <li key={a.id}>
                    <Link
                      href={`/dashboard/analysis/${a.id}`}
                      className="group flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-surface-2"
                    >
                      <ScoreChip value={a.overallScore} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">
                          {a.jobTitle}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {a.company ? `${a.company} · ` : ""}
                          <time dateTime={new Date(a.createdAt).toISOString()}>
                            {relativeTime(a.createdAt)}
                          </time>
                        </span>
                      </span>
                      <span className="hidden text-xs tabular-nums text-muted-foreground sm:block">
                        Keywords {Math.round(a.keywordCoverage)}%
                      </span>
                      <ChevronRight
                        className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                        aria-hidden
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="self-start">
          <CardHeader className="items-center">
            <div>
              <CardTitle>Profile strength</CardTitle>
              <CardDescription>
                {completeness.missing.length
                  ? "Next steps to improve matching"
                  : "Your profile covers the essentials"}
              </CardDescription>
            </div>
            <ScoreRing value={completeness.score} size={56} stroke={6} />
          </CardHeader>
          <CardContent>
            {completeness.missing.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Keep linking technologies to roles and projects as you grow —
                that&apos;s what turns listed skills into proven ones.
              </p>
            ) : (
              <ul className="flex flex-col gap-1">
                {completeness.missing.slice(0, 5).map((m) => (
                  <li key={m}>
                    <Link
                      href={stepHref(m)}
                      className="group -mx-2 flex items-start gap-2.5 rounded-md px-2 py-2 transition-colors hover:bg-surface-2"
                    >
                      <Circle
                        className="mt-0.5 size-3.5 shrink-0 text-muted-foreground"
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium">{m}</span>
                        <span className="block text-xs text-muted-foreground">
                          {stepHint(m)}
                        </span>
                      </span>
                      <ChevronRight
                        className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                        aria-hidden
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  hint,
  href,
  children,
}: {
  label: string;
  value: string;
  hint: string;
  href: string;
  children?: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="group rounded-xl border border-border bg-surface p-5 transition-[border-color,box-shadow] hover:border-primary/40 hover:shadow-[0_12px_32px_-16px_var(--primary)]"
    >
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-2 font-display text-4xl font-semibold tabular-nums tracking-tight">
        {value}
      </p>
      {children}
      <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
        {hint}
        <ArrowRight
          className="size-3 opacity-0 transition-opacity group-hover:opacity-100"
          aria-hidden
        />
      </p>
    </Link>
  );
}
