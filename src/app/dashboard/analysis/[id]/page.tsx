import { ArrowRight, CheckCircle2, ChevronLeft, CircleSlash, Info, PencilLine, Search, TrendingUp, UserRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ScoreHistoryChart } from "@/components/analysis/charts";
import { COMPONENT_KEYS, COMPONENT_META, STATUS_META, toneSoft } from "@/components/analysis/meta";
import { RequirementsTable, type ResultRow } from "@/components/analysis/requirements-table";
import { RerunButton } from "@/components/analysis/rerun-button";
import { GenerateIdeasButton } from "@/components/recommendations/generate-ideas-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, Progress } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { ScoreRing, scoreTone } from "@/components/ui/score";
import { AppError } from "@/lib/result";
import { cn, formatDate } from "@/lib/utils";
import { requireUserPage } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { DEFAULT_WEIGHTS, scoreMatch, type ComponentScore, type Evidence, type MatchStatus, type Weights } from "@/server/matching/engine";
import { getAnalysis, toEvidence } from "@/server/services/analysis";
import { getFullProfile } from "@/server/services/profile";

export const metadata: Metadata = { title: "Match report" };

const VERDICT = {
  success: { title: "Strong match", body: "Your evidence covers most of what this role asks for." },
  warning: { title: "Partial match", body: "You cover a good part of this role. Closing the gaps below would make you a strong candidate." },
  danger: { title: "Early match", body: "Several key requirements aren't backed by evidence yet. The gaps below show where to focus." },
} as const;

function parseWeights(v: unknown): Weights {
  const o = (v && typeof v === "object" ? v : {}) as Partial<Record<keyof Weights, unknown>>;
  return Object.fromEntries(COMPONENT_KEYS.map((k) => [k, typeof o[k] === "number" ? o[k] : DEFAULT_WEIGHTS[k]])) as unknown as Weights;
}
function parseComponents(v: unknown): Record<keyof Weights, ComponentScore> {
  const o = (v && typeof v === "object" ? v : {}) as Partial<Record<keyof Weights, Partial<ComponentScore>>>;
  return Object.fromEntries(
    COMPONENT_KEYS.map((k) => {
      const c = o[k] ?? {};
      return [k, { score: Number(c.score ?? 0), applicable: c.applicable ?? (c.total ?? 0) > 0, matched: Number(c.matched ?? 0), total: Number(c.total ?? 0) }];
    }),
  ) as Record<keyof Weights, ComponentScore>;
}
const asEvidence = (v: unknown): Evidence[] => (Array.isArray(v) ? (v.filter((e) => e && typeof e === "object" && "label" in e) as Evidence[]) : []);

export default async function AnalysisPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const user = await requireUserPage();
  const db = await getDb();
  let data: Awaited<ReturnType<typeof getAnalysis>>;
  try {
    data = await getAnalysis(db, user.id, id);
  } catch (e) {
    if (e instanceof AppError && e.code === "NOT_FOUND") notFound();
    throw e;
  }
  const { analysis, results, gaps, job, history } = data;
  const weights = parseWeights(analysis.weights);
  const components = parseComponents(analysis.components);
  const tone = scoreTone(analysis.overallScore);
  const jobDeleted = !job || !!job.deletedAt;
  const isDefault = COMPONENT_KEYS.every((k) => weights[k] === DEFAULT_WEIGHTS[k]);
  const latestId = history[history.length - 1]?.id;
  const isLatest = latestId === analysis.id;

  // Effective share of each weight after skipping non-applicable components (mirrors the engine).
  const activeSum = COMPONENT_KEYS.reduce((a, k) => a + (components[k].applicable ? weights[k] : 0), 0);

  // Keyword lists are stored with each run. Analyses created before that column existed
  // fall back to recomputing against the current profile.
  const keywords = ((job?.extracted as { keywords?: string[] } | null)?.keywords ?? []).filter(Boolean);
  let kw: { found: string[]; missing: string[] } | null = analysis.keywordDetails ?? null;
  if (!kw && !analysis.resumeId && keywords.length) {
    const profile = await getFullProfile(db, user.id);
    kw = scoreMatch([], toEvidence(profile), DEFAULT_WEIGHTS, { keywords }).keywordCoverage;
  }

  const rows: ResultRow[] = results.map((r) => ({
    id: r.id,
    text: r.requirementText,
    kind: r.kind,
    importance: r.importance,
    status: r.status,
    credit: r.credit,
    explanation: r.explanation,
    evidence: asEvidence(r.evidence),
  }));
  const required = rows.filter((r) => r.importance === "required");
  const requiredMet = required.filter((r) => r.credit >= 0.5).length;
  const proven = rows.filter((r) => r.status === "demonstrated_employment" || r.status === "demonstrated_project").length;

  const statusByLabel = new Map(rows.filter((r) => r.kind === "skill").map((r) => [r.text, r.status]));
  const sortedGaps = [...gaps]
    .map((g) => ({ ...g, status: (statusByLabel.get(g.label) ?? (g.severity === "missing" ? "missing" : "listed_only")) as MatchStatus }))
    .sort((a, b) => (a.importance === b.importance ? 0 : a.importance === "required" ? -1 : 1) || (a.severity === b.severity ? 0 : a.severity === "missing" ? -1 : 1));
  const missingGaps = sortedGaps.filter((g) => g.severity === "missing");
  const weakGaps = sortedGaps.filter((g) => g.severity !== "missing");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        className="mb-2"
        eyebrow={
          jobDeleted ? (
            <span className="inline-flex items-center gap-1"><ChevronLeft className="size-3.5" aria-hidden /> <Link href="/dashboard/jobs" className="hover:text-foreground">Jobs & matching</Link></span>
          ) : (
            <Link href={`/dashboard/jobs/${analysis.jobId}`} className="inline-flex items-center gap-1 hover:text-foreground">
              <ChevronLeft className="size-3.5" aria-hidden /> {job.title}
            </Link>
          )
        }
        title="Match report"
        description={
          <>
            {job?.title ?? "Deleted job"}
            {job?.company ? ` at ${job.company}` : ""} · analyzed{" "}
            <time dateTime={analysis.createdAt.toISOString()}>{formatDate(analysis.createdAt, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })}</time>
          </>
        }
        actions={
          <>
            {!jobDeleted && (
              <Button variant="ghost" asChild>
                <Link href={`/dashboard/jobs/${analysis.jobId}`}><PencilLine /> Edit requirements</Link>
              </Button>
            )}
            <Button variant="secondary" asChild>
              <Link href="/dashboard/profile"><UserRound /> Improve profile</Link>
            </Button>
            <RerunButton jobId={analysis.jobId} weights={isDefault ? null : weights} disabled={jobDeleted} />
          </>
        }
      />

      {jobDeleted && <Alert tone="warning" title="This job description was deleted">The report is kept for reference, but it can&apos;t be re-run.</Alert>}
      {!isLatest && latestId && (
        <Alert tone="info" title="You're viewing an older run" action={<Button size="sm" variant="secondary" asChild><Link href={`/dashboard/analysis/${latestId}`}>Open latest</Link></Button>}>
          A newer analysis exists for this job.
        </Alert>
      )}

      {/* ---------------------------------------------------------------- summary */}
      <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <Card className="dark aurora flex flex-col border-0 text-foreground shadow-[0_24px_48px_-24px_oklch(0.3_0.2_290/0.6)]">
          <CardContent className="flex flex-1 flex-col items-center pt-7 text-center">
            <ScoreRing value={analysis.overallScore} size={168} stroke={12} label="Job match" />
            <p className={cn("mt-4 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[13px] font-medium", toneSoft[tone])}>{VERDICT[tone].title}</p>
            <p className="mt-2 max-w-64 text-[13px] text-muted-foreground">{VERDICT[tone].body}</p>
            <dl className="mt-6 grid w-full grid-cols-2 gap-3 text-left">
              <div className="rounded-lg bg-surface-2 px-3 py-2.5">
                <dt className="text-xs text-muted-foreground">Required met</dt>
                <dd className="mt-0.5 text-lg font-semibold tabular-nums">{requiredMet}<span className="text-sm font-normal text-muted-foreground"> / {required.length}</span></dd>
              </div>
              <div className="rounded-lg bg-surface-2 px-3 py-2.5">
                <dt className="text-xs text-muted-foreground">Proven by evidence</dt>
                <dd className="mt-0.5 text-lg font-semibold tabular-nums">{proven}<span className="text-sm font-normal text-muted-foreground"> / {rows.length}</span></dd>
              </div>
            </dl>
          </CardContent>
          <div className="border-t border-border px-5 py-3 text-xs text-muted-foreground">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-mono">{analysis.engineVersion}</span>
              <span aria-hidden>·</span>
              <span>{isDefault ? "Default weights" : "Custom weights"}</span>
            </p>
            <p className="mt-1 tabular-nums">{COMPONENT_KEYS.map((k) => `${COMPONENT_META[k].label.split(" ")[0]} ${weights[k]}`).join(" · ")}</p>
          </div>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Score breakdown</CardTitle>
              <CardDescription>Each component is an importance-weighted average of requirement credit. Required items count 2×.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-5">
              {COMPONENT_KEYS.map((k) => {
                const c = components[k];
                const share = c.applicable && activeSum > 0 ? Math.round((weights[k] / activeSum) * 100) : 0;
                return (
                  <li key={k}>
                    <div className="flex items-baseline justify-between gap-3">
                      <span className={cn("text-[13px] font-medium", !c.applicable && "text-muted-foreground")}>{COMPONENT_META[k].label}</span>
                      {c.applicable ? (
                        <span className="text-[13px] font-semibold tabular-nums">{Math.round(c.score)}<span className="font-normal text-muted-foreground">/100</span></span>
                      ) : (
                        <Badge tone="neutral">Not in this JD</Badge>
                      )}
                    </div>
                    {c.applicable ? (
                      <>
                        <Progress label={`${COMPONENT_META[k].label} score`} value={c.score} tone={scoreTone(c.score)} className="mt-1.5 h-2" />
                        <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                          {c.matched} of {c.total} matched · weight {weights[k]} ({share}% of score)
                        </p>
                      </>
                    ) : (
                      <p className="mt-1 text-xs text-muted-foreground">No requirements of this type — its weight is redistributed to the others.</p>
                    )}
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      </div>

      {/* --------------------------------------------------- gaps + keywords */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Skill gaps</CardTitle>
              <CardDescription>Required items first. Each comes with what would close it.</CardDescription>
            </div>
            {sortedGaps.length > 0 && <Badge tone={missingGaps.length ? "danger" : "warning"} className="tabular-nums">{sortedGaps.length} gap{sortedGaps.length > 1 ? "s" : ""}</Badge>}
          </CardHeader>
          {sortedGaps.length > 0 && (
            <div className="mx-5 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-primary-soft px-4 py-3">
              <p className="min-w-0 flex-1 basis-56 text-[13px]">Close these gaps with a project you build and verify. We suggest ones that use the skills you already have.</p>
              <GenerateIdeasButton analysisId={analysis.id} />
            </div>
          )}
          <CardContent>
            {sortedGaps.length === 0 ? (
              <div className="flex items-start gap-3 rounded-lg bg-success-soft px-4 py-3">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                <p className="text-sm">No skill gaps — every skill in this JD is backed by a role or verified project.</p>
              </div>
            ) : (
              <div className="flex flex-col gap-5">
                {[
                  { title: "Missing", items: missingGaps },
                  { title: "Weak evidence", items: weakGaps },
                ]
                  .filter((s) => s.items.length)
                  .map((s) => (
                    <section key={s.title} aria-label={s.title}>
                      <h4 className="mb-2 text-sm font-medium text-muted-foreground">
                        {s.title} <span className="tabular-nums">({s.items.length})</span>
                      </h4>
                      <ul className="flex flex-col gap-2">
                        {s.items.map((g) => {
                          const m = STATUS_META[g.status];
                          const Icon = m.icon;
                          const fix = g.status === "listed_only" ? { href: "/dashboard/experience", label: "Add to a role" } : g.status === "needs_verification" ? { href: "/dashboard/projects", label: "Review projects" } : null;
                          return (
                            <li key={g.id} className="rounded-lg border border-border px-3.5 py-3">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className={cn("inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] font-medium", toneSoft[m.tone])}>
                                  <Icon className="size-3" aria-hidden /> {m.label}
                                </span>
                                <span className="text-sm font-medium">{g.label}</span>
                                <Badge tone={g.importance === "required" ? "outline" : "neutral"} className="ml-auto">{g.importance === "required" ? "Required" : "Preferred"}</Badge>
                              </div>
                              <p className="mt-1.5 text-[13px] text-muted-foreground">{m.advice}</p>
                              {fix && (
                                <Link href={fix.href} className="mt-1.5 inline-flex items-center gap-1 text-[13px] font-medium text-primary-soft-foreground hover:underline">
                                  {fix.label} <ArrowRight className="size-3.5" aria-hidden />
                                </Link>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="self-start">
          <CardHeader>
            <div>
              <CardTitle>Keyword coverage</CardTitle>
              <CardDescription>JD terminology found in your {analysis.resumeId ? "resume" : "profile"}.</CardDescription>
            </div>
            <span className="text-2xl font-semibold tabular-nums">{Math.round(analysis.keywordCoverage)}%</span>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Alert tone="info">Keyword coverage is reported separately and does not affect the job match score. It helps you mirror the JD&apos;s wording.</Alert>
            {keywords.length === 0 ? (
              <p className="text-sm text-muted-foreground">No keywords were extracted from this job description.</p>
            ) : kw ? (
              <>
                <KeywordList icon="found" title="Found" items={kw.found} />
                <KeywordList icon="missing" title="Not found" items={kw.missing} />
                {!analysis.keywordDetails && (
                  <p className="text-xs text-muted-foreground">Lists reflect your current profile; the percentage is from this run.</p>
                )}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Keyword lists are only available for profile-based analyses.</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* -------------------------------------------------- requirement table */}
      <Card>
        <CardHeader className="pb-4">
          <div>
            <CardTitle>Requirement by requirement</CardTitle>
            <CardDescription>How each requirement was scored, and the evidence behind it.</CardDescription>
          </div>
        </CardHeader>
        <RequirementsTable rows={rows} />
      </Card>

      {/* ----------------------------------------------------------- history */}
      {history.length > 1 && (
        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2"><TrendingUp className="size-4 text-muted-foreground" aria-hidden /> Score history</CardTitle>
              <CardDescription>
                <span className="tabular-nums">{history.length}</span> runs for this job. First {Math.round(history[0].overallScore)} → latest {Math.round(history[history.length - 1].overallScore)}.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="grid gap-6 md:grid-cols-[minmax(0,1fr)_220px]">
            <ScoreHistoryChart points={history.map((h) => ({ id: h.id, score: h.overallScore, createdAt: h.createdAt.toISOString() }))} currentId={analysis.id} />
            <ol className="flex max-h-44 flex-col gap-0.5 overflow-y-auto text-[13px]" aria-label="Runs">
              {[...history].reverse().map((h, i) => (
                <li key={h.id}>
                  <Link
                    href={`/dashboard/analysis/${h.id}`}
                    aria-current={h.id === analysis.id ? "page" : undefined}
                    className={cn("flex items-center justify-between gap-2 rounded-md px-2 py-1.5 hover:bg-surface-2", h.id === analysis.id && "bg-primary-soft text-primary-soft-foreground hover:bg-primary-soft")}
                  >
                    <span>
                      Run #{history.length - i} · {formatDate(h.createdAt, { month: "short", day: "numeric" })}
                    </span>
                    <span className="font-semibold tabular-nums">{Math.round(h.overallScore)}</span>
                  </Link>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      )}

      <p className="flex items-start gap-2 text-xs text-muted-foreground">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        The job match score is computed deterministically from your profile evidence — no AI decides it. It is separate from any resume quality (ATS) score.
      </p>
    </div>
  );
}

function KeywordList({ icon, title, items }: { icon: "found" | "missing"; title: string; items: string[] }) {
  const Icon = icon === "found" ? CheckCircle2 : icon === "missing" ? CircleSlash : Search;
  return (
    <section aria-label={`${title} keywords`}>
      <h4 className="mb-2 flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
        <Icon className={cn("size-3.5", icon === "found" ? "text-success" : "text-danger")} aria-hidden />
        {title} <span className="tabular-nums">({items.length})</span>
      </h4>
      {items.length === 0 ? (
        <p className="text-[13px] text-muted-foreground">{icon === "found" ? "None yet." : "Nothing missing."}</p>
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          {items.map((k) => (
            <li key={k} className={cn("rounded-sm px-1.5 py-0.5 text-[13px]", icon === "found" ? "bg-highlight-soft text-foreground" : "border border-dashed border-danger/50 text-danger")}>
              {k}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
