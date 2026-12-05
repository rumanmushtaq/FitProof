import { ChevronRight, Clock, Lightbulb, Target } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { DIFFICULTY_LABEL, REC_STATUS, weeksLabel } from "@/components/recommendations/meta";
import { GenerateIdeasButton } from "@/components/recommendations/generate-ideas-button";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { formatDate } from "@/lib/utils";
import type { RecommendationStatus } from "@/lib/validation/recommendations";
import { requireUserPage } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { gapSkillsFor, latestReportsWithGaps, listRecommendations } from "@/server/services/recommendations";

export const metadata: Metadata = { title: "Project ideas" };

const GROUPS: { title: string; hint: string; statuses: RecommendationStatus[] }[] = [
  { title: "Building", hint: "Projects you're working on now.", statuses: ["in_progress"] },
  { title: "Up next", hint: "Ideas and planned projects.", statuses: ["planned", "recommended"] },
  { title: "Finished", hint: "Add your repo link to verify these and count them as evidence.", statuses: ["completed"] },
  { title: "Verified", hint: "Now part of your profile and your match scores.", statuses: ["verified"] },
];

export default async function RecommendationsPage() {
  const user = await requireUserPage();
  const db = await getDb();
  const [recs, reports] = await Promise.all([listRecommendations(db, user.id), latestReportsWithGaps(db, user.id)]);
  const skills = await gapSkillsFor(db, recs.map((r) => r.id));
  const withGaps = reports.filter((r) => r.gaps > 0);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        className="mb-2"
        title="Project ideas"
        description="Projects picked to close the skill gaps in your match reports, built with the skills you already have. A finished project counts as evidence only after you verify it with your repo."
      />

      {recs.length === 0 ? (
        <EmptyState
          icon={Lightbulb}
          title="No project ideas yet"
          description={
            withGaps.length
              ? "Pick a match report below and we'll suggest up to three projects that close its gaps."
              : "Run a match analysis for a job first. Its skill gaps decide which projects we suggest."
          }
          action={withGaps.length ? undefined : <Link href="/dashboard/jobs" className={buttonVariants()}>Go to jobs</Link>}
        />
      ) : (
        GROUPS.map((g) => {
          const items = recs.filter((r) => g.statuses.includes(r.status));
          if (!items.length) return null;
          return (
            <section key={g.title} aria-labelledby={`grp-${g.title}`} className="flex flex-col gap-3">
              <div>
                <h2 id={`grp-${g.title}`} className="text-lg font-semibold">{g.title} <span className="font-normal text-muted-foreground tabular-nums">({items.length})</span></h2>
                <p className="text-sm text-muted-foreground">{g.hint}</p>
              </div>
              <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
                {items.map((r) => (
                  <li key={r.id}>
                    <Link href={`/dashboard/recommendations/${r.id}`} className="group flex h-full flex-col gap-2.5 rounded-lg border border-border bg-surface p-4 transition-colors hover:border-foreground/40 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30">
                      <div className="flex items-start justify-between gap-3">
                        <span className="font-medium leading-snug">{r.title}</span>
                        <Badge tone={REC_STATUS[r.status].tone}>{REC_STATUS[r.status].label}</Badge>
                      </div>
                      <p className="line-clamp-2 text-[13px] text-muted-foreground">{r.overview}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {(skills.get(r.id) ?? []).map((s) => (
                          <span key={s} className="rounded-sm border border-dashed border-danger/50 px-1.5 py-0.5 text-[12px] text-danger">{s}</span>
                        ))}
                      </div>
                      <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-muted-foreground">
                        <span>{DIFFICULTY_LABEL[r.difficulty]}</span>
                        {weeksLabel(r.estimatedWeeks) && <span className="inline-flex items-center gap-1"><Clock className="size-3" aria-hidden /> {weeksLabel(r.estimatedWeeks)}</span>}
                        {r.jobTitle && <span className="inline-flex min-w-0 items-center gap-1"><Target className="size-3 shrink-0" aria-hidden /> <span className="truncate">{r.jobTitle}</span></span>}
                        <ChevronRight className="ml-auto size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}

      {withGaps.length > 0 && (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Get ideas from a match report</CardTitle>
              <CardDescription>Latest report for each job. Ideas you already have are not suggested again.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="pt-3">
            <ul className="divide-y divide-border">
              {withGaps.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                  <div className="min-w-0 flex-1 basis-60">
                    <Link href={`/dashboard/analysis/${r.id}`} className="font-medium hover:underline">{r.jobTitle}</Link>
                    <p className="text-[13px] text-muted-foreground">
                      {r.company ? `${r.company} · ` : ""}score {Math.round(r.overallScore)} · <span className="tabular-nums">{r.gaps}</span> gap{r.gaps > 1 ? "s" : ""} · {formatDate(r.createdAt, { month: "short", day: "numeric" })}
                    </p>
                  </div>
                  <GenerateIdeasButton analysisId={r.id} />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
