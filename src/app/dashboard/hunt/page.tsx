import { Building2, Globe2, Mail, MapPin, Radar, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ScoreChip } from "@/components/analysis/score-chip";
import { AddCompanyForm } from "@/components/hunt/add-company-form";
import { ListingActions } from "@/components/hunt/listing-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { Input, NativeSelect } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { SOURCE_LABEL, type HuntSource } from "@/lib/job-hunt";
import { cn, relativeTime } from "@/lib/utils";
import { requireUserPage } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { getFeed, lastRun, listCompanies, markFeedSeen, type FeedFilter } from "@/server/services/job-hunt";

export const metadata: Metadata = { title: "Job feed" };

type Params = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

const VIEWS = [
  ["new", "Feed"],
  ["saved", "Saved"],
  ["applied", "Applied"],
  ["hidden", "Hidden"],
] as const;

export default async function HuntPage({ searchParams }: { searchParams: Params }) {
  const user = await requireUserPage();
  const sp = await searchParams;
  const filter: FeedFilter = {
    view: (VIEWS.map((v) => v[0]) as string[]).includes(one(sp.view) ?? "") ? (one(sp.view) as FeedFilter["view"]) : "new",
    scope: one(sp.scope) === "all" ? "all" : "open",
    q: one(sp.q)?.trim().slice(0, 80) || undefined,
    minScore: Math.min(100, Math.max(0, Number(one(sp.min)) || 0)),
    sort: one(sp.sort) === "fit" ? "fit" : "newest",
    page: Math.max(1, Number(one(sp.page)) || 1),
  };
  const db = await getDb();
  const [feed, run, companies] = await Promise.all([getFeed(db, user.id, filter), lastRun(db), listCompanies(db)]);
  // "New" counts against the previous visit; this visit becomes the new mark.
  if (filter.view === "new") await markFeedSeen(db, user.id);

  const href = (patch: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    const merged = { view: filter.view, scope: filter.scope, q: filter.q, min: filter.minScore || undefined, sort: filter.sort, page: undefined, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v !== undefined && v !== "" && !(k === "view" && v === "new") && !(k === "scope" && v === "open") && !(k === "sort" && v === "newest")) p.set(k, String(v));
    const s = p.toString();
    return `/dashboard/hunt${s ? `?${s}` : ""}`;
  };
  const sources = (run?.sources ?? {}) as Record<string, number | string>;
  const emailState = sources["alert-emails"];

  return (
    <div>
      <PageHeader
        title="Job feed"
        description="Remote developer jobs from job boards, company career pages and your LinkedIn alert emails, checked every 30 minutes and scored against your profile."
      />

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-4">
          <nav aria-label="Feed views" className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-surface p-1 shadow-xs">
            {VIEWS.map(([v, label]) => (
              <Link
                key={v}
                href={href({ view: v })}
                aria-current={filter.view === v ? "page" : undefined}
                className={cn("rounded-md px-3 py-1.5 text-sm transition-colors", filter.view === v ? "bg-primary-soft font-medium text-primary-soft-foreground" : "text-muted-foreground hover:bg-surface-2 hover:text-foreground")}
              >
                {label}
              </Link>
            ))}
            <span className="ml-auto px-2 text-[13px] text-muted-foreground tabular-nums">
              {feed.total} job{feed.total === 1 ? "" : "s"}
              {filter.view === "new" && feed.newCount > 0 && <> · <b className="text-foreground">{feed.newCount} new</b> since your last visit</>}
            </span>
          </nav>

          {/* A plain GET form: filters live in the address, so a filtered feed can be bookmarked. */}
          <form action="/dashboard/hunt" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_200px_150px_150px_auto]">
            {filter.view !== "new" && <input type="hidden" name="view" value={filter.view} />}
            <label className="relative">
              <span className="sr-only">Search jobs</span>
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input name="q" defaultValue={filter.q} placeholder="Search title, company or text" className="pl-9" />
            </label>
            <NativeSelect name="scope" defaultValue={filter.scope} aria-label="Where the job is open">
              <option value="open">Open to Pakistan</option>
              <option value="all">All remote jobs</option>
            </NativeSelect>
            <NativeSelect name="min" defaultValue={String(filter.minScore ?? 0)} aria-label="Minimum fit">
              <option value="0">Any fit</option>
              <option value="40">Fit 40+</option>
              <option value="60">Fit 60+</option>
              <option value="80">Fit 80+</option>
            </NativeSelect>
            <NativeSelect name="sort" defaultValue={filter.sort} aria-label="Sort">
              <option value="newest">Newest first</option>
              <option value="fit">Best fit first</option>
            </NativeSelect>
            <Button type="submit" variant="secondary" className="h-10">Apply</Button>
          </form>

          {feed.items.length === 0 ? (
            <EmptyState
              icon={Radar}
              title={run ? "No jobs match these filters" : "The first job hunt hasn't run yet"}
              description={run ? "Try All remote jobs, a lower fit, or another search." : "Jobs appear here after the job-hunt workflow runs on GitHub. It runs every 30 minutes."}
            />
          ) : (
            <ul className="grid gap-3 2xl:grid-cols-2">
              {feed.items.map((j) => (
                <li key={j.id}>
                  <Card className={cn("flex h-full flex-col gap-3 p-5", j.isNew && filter.view === "new" && "ring-1 ring-primary/40")}>
                    <div className="flex items-start gap-3">
                      <ScoreChip value={j.score} />
                      <div className="min-w-0 flex-1">
                        <a href={j.url} target="_blank" rel="noopener noreferrer" className="font-display text-[15px] leading-snug font-semibold hover:underline">
                          {j.title}
                        </a>
                        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
                          {j.company && <span className="inline-flex items-center gap-1"><Building2 className="size-3.5" aria-hidden />{j.company}</span>}
                          <span className="inline-flex items-center gap-1">
                            {j.region === "Worldwide" ? <Globe2 className="size-3.5" aria-hidden /> : <MapPin className="size-3.5" aria-hidden />}
                            {j.region || "Remote"}
                          </span>
                          {j.salary && <span>{j.salary}</span>}
                          <span>{relativeTime(j.postedAt ?? j.firstSeenAt)}</span>
                        </p>
                      </div>
                      {j.isNew && filter.view === "new" && <Badge tone="primary">New</Badge>}
                    </div>

                    {j.snippet && <p className="line-clamp-2 text-[13px] text-muted-foreground">{j.snippet}</p>}

                    {(j.matched.length > 0 || j.missing.length > 0) && (
                      <div className="flex flex-wrap gap-1">
                        {j.matched.slice(0, 10).map((s) => <Badge key={s} tone="success">{s}</Badge>)}
                        {j.missing.slice(0, 6).map((s) => <Badge key={s} tone="neutral">{s}</Badge>)}
                      </div>
                    )}

                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                      <ListingActions id={j.id} url={j.url} state={j.state} jobId={j.jobId} />
                      <span className="flex flex-wrap gap-1">
                        {[...new Set(j.sources.map((s) => SOURCE_LABEL[s as HuntSource] ?? s))].map((s) => <Badge key={s} tone="outline">{s}</Badge>)}
                      </span>
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          )}

          {feed.pages > 1 && (
            <nav aria-label="Pages" className="flex items-center justify-center gap-2">
              {feed.page > 1 && <Button asChild variant="secondary" size="sm"><Link href={href({ page: feed.page - 1 })}>Previous</Link></Button>}
              <span className="text-[13px] text-muted-foreground tabular-nums">Page {feed.page} of {feed.pages}</span>
              {feed.page < feed.pages && <Button asChild variant="secondary" size="sm"><Link href={href({ page: feed.page + 1 })}>Next</Link></Button>}
            </nav>
          )}
        </div>

        <aside className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Sources</CardTitle>
                <CardDescription>{run ? `Last checked ${relativeTime(run.startedAt)}: ${run.added} new, ${run.seen} already known.` : "Not checked yet."}</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <ul className="flex flex-col gap-1.5 text-[13px]">
                {Object.entries(sources).map(([name, v]) => (
                  <li key={name} className="flex items-center justify-between gap-2">
                    <span className="truncate">{name === "alert-emails" ? "Alert emails" : (SOURCE_LABEL[name as HuntSource] ?? name.replace(/^(greenhouse|ashby|lever):/, ""))}</span>
                    {typeof v === "number" ? <span className="tabular-nums text-muted-foreground">{v}</span> : <Badge tone={v.startsWith("error") ? "danger" : "neutral"} title={v}>{v.startsWith("error") ? "Error" : v}</Badge>}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2"><Mail className="size-4" aria-hidden /> LinkedIn & Indeed</CardTitle>
                <CardDescription>
                  {typeof emailState === "number" ? `Reading your job alert emails: ${emailState} jobs last run.` : "LinkedIn has no public jobs API, so its job alert emails bring its jobs in."}
                </CardDescription>
              </div>
            </CardHeader>
            {typeof emailState !== "number" && (
              <CardContent>
                <ol className="flex list-decimal flex-col gap-1.5 pl-4 text-[13px] text-muted-foreground">
                  <li>On LinkedIn, Indeed or Rozee, create job alerts (e.g. Full Stack Developer, Remote) sent to your Gmail, daily.</li>
                  <li>In your Google account, create an app password (2-Step Verification must be on).</li>
                  <li>In the FitProof repository on GitHub, add the secrets <code className="font-mono text-foreground">GMAIL_USER</code> and <code className="font-mono text-foreground">GMAIL_APP_PASSWORD</code>.</li>
                </ol>
              </CardContent>
            )}
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Company career pages</CardTitle>
                <CardDescription>{companies.length} companies checked directly. Add any company that uses Greenhouse, Ashby or Lever.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <p className="text-[13px] text-muted-foreground">{companies.map((c) => c.name).sort().join(", ")}</p>
              <AddCompanyForm />
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}
