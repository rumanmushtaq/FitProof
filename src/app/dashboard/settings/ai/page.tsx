import { CheckCircle2, ChevronLeft, CircleDashed, KeyRound, ShieldCheck, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { KEY_ENV } from "@/server/ai/models";
import { aiStatus } from "@/server/ai/provider";
import { requireUserPage } from "@/server/auth/session";

export const metadata: Metadata = { title: "AI status" };

const PROVIDER = { anthropic: "Anthropic", openai: "OpenAI" } as const;

const ALWAYS_FREE = [
  "Match scores and skill gaps",
  "Project ideas",
  "Resume quality check",
  "Interview practice questions",
  "Resume editor and PDF export",
];

const code = "rounded bg-muted px-1.5 py-0.5 font-mono text-[12.5px]";

export default async function AiStatusPage() {
  await requireUserPage();
  const { keys, helper, tasks, error } = aiStatus();
  const ready = tasks.filter((t) => t.ready || t.viaHelper).length;

  return (
    <div>
      <PageHeader
        eyebrow={
          <Link href="/dashboard/settings" className="inline-flex items-center gap-1 hover:text-foreground">
            <ChevronLeft className="size-3.5" aria-hidden /> Settings
          </Link>
        }
        title="AI status"
        description="Which parts of Fitproof use an AI model right now, and what runs without one."
      />
      <div className="grid items-start gap-6 xl:grid-cols-2">
        {error ? (
          <Alert tone="danger" title="AI settings have an error" className="xl:col-span-2">
            {error} Fix the variable in your hosting settings and redeploy.
          </Alert>
        ) : (
          <Alert tone={ready ? "success" : "info"} title={ready ? `AI is on for ${ready} of ${tasks.length} tasks` : "Running without AI"} className="xl:col-span-2">
            {ready === tasks.length
              ? "Reading job ads, reading resumes and rewording tailored resumes use the models below. Scores never come from AI."
              : ready
                ? "Tasks without a key use the rule-based method shown below. Scores never come from AI."
                : "Every feature works. Job ads and resumes are read by rule-based parsers, which can miss details in unusual layouts."}
          </Alert>
        )}

        {tasks.length > 0 && (
          <Card className="xl:col-span-2">
            <CardHeader>
              <div>
                <CardTitle>AI tasks</CardTitle>
                <CardDescription>Each task can use its own model. Without a key, the task falls back to rules.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <ul className="divide-y divide-border">
                {tasks.map((t) => (
                  <li key={t.task} className="flex flex-col gap-2 px-5 py-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium">{t.label}</span>
                      {t.ready ? (
                        <Badge tone="success"><CheckCircle2 aria-hidden /> Using AI</Badge>
                      ) : t.viaHelper ? (
                        <Badge tone="success"><CheckCircle2 aria-hidden /> Claude Code helper</Badge>
                      ) : (
                        <Badge tone="neutral"><CircleDashed aria-hidden /> Rule-based</Badge>
                      )}
                    </div>
                    <dl className="grid gap-x-4 gap-y-1 text-[13px] sm:grid-cols-[110px_minmax(0,1fr)]">
                      {t.viaHelper && (
                        <>
                          <dt className="text-muted-foreground">How</dt>
                          <dd>Claude Code on GitHub Actions rewords each new tailored resume, usually within 15 minutes. Changes are fact-checked like the API path.</dd>
                        </>
                      )}
                      <dt className="text-muted-foreground">{t.viaHelper ? "With a key" : "Model"}</dt>
                      <dd className="min-w-0 break-words">
                        <span className={code}>{t.model}</span> · {PROVIDER[t.provider]}
                        {t.provider === "anthropic" && <> · {t.effort} effort</>}
                      </dd>
                      <dt className="text-muted-foreground">Chosen by</dt>
                      <dd className="min-w-0 break-words">{t.modelSetBy ? <span className={code}>{t.modelSetBy}</span> : "Built-in default"}</dd>
                      {!t.ready && !t.viaHelper && (
                        <>
                          <dt className="text-muted-foreground">Without AI</dt>
                          <dd>
                            {t.fallback} Needs <span className={code}>{t.keyName}</span> to use AI.
                          </dd>
                        </>
                      )}
                    </dl>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <div>
              <CardTitle>API keys</CardTitle>
              <CardDescription>Only whether a key is set is shown here. Key values are never displayed or sent to the browser.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-3">
              {(Object.keys(keys) as (keyof typeof keys)[]).map((p) => (
                <li key={p} className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-sm">
                    <KeyRound className="size-4 text-muted-foreground" aria-hidden />
                    <span className={code}>{KEY_ENV[p]}</span>
                  </span>
                  {keys[p] ? <Badge tone="success">Set</Badge> : <Badge tone="neutral">Not set</Badge>}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Claude Code helper</CardTitle>
              <CardDescription>Rewords tailored resumes with a Claude plan through GitHub Actions, without an API key.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={code}>CLAUDE_HELPER_SECRET</span>
              {helper.problem ? <Badge tone="warning">Too short</Badge> : helper.enabled && !helper.githubOwner ? <Badge tone="success">On</Badge> : <Badge tone="neutral">{helper.githubOwner ? "Not needed" : "Off"}</Badge>}
            </div>
            {helper.githubOwner && (
              <p className="text-muted-foreground">
                On for GitHub workflows of <b>{helper.githubOwner}</b>: a <span className={code}>claude-fitproof.yml</span> workflow in one of those repositories signs in with GitHub&apos;s OIDC token and uses that repository&apos;s Claude login, so no shared secret is needed.
              </p>
            )}
            {helper.problem && <p className="text-warning-ink">{helper.problem}</p>}
            {helper.enabled && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={code}>{helper.githubOwner ? "CLAUDE_HELPER_WAKE_URL" : "GITHUB_ACTIONS_TOKEN"}</span>
                {helper.startsRightAway ? <Badge tone="success">Starts right away</Badge> : <Badge tone="warning">Waits for schedule</Badge>}
              </div>
            )}
            {helper.enabled && !helper.startsRightAway && (
              <p className="text-muted-foreground">
                Without this token, resumes wait for GitHub&apos;s schedule, which often runs hours late. Use a fine-grained GitHub token with only <b>Actions: read and write</b> on this repository. The same token can also serve your other projects.
              </p>
            )}
            {helper.enabled && tasks.some((t) => t.task === "resume_rewrite" && t.ready) && <p className="text-muted-foreground">An API key is set, so resumes are reworded right away and the helper is not used.</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Always without AI</CardTitle>
              <CardDescription>These are built from your own profile with fixed rules, so they cost nothing and give the same result every time.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-2 text-sm sm:grid-cols-2">
              {ALWAYS_FREE.map((f) => (
                <li key={f} className="flex items-center gap-2">
                  <ShieldCheck className="size-4 shrink-0 text-success" aria-hidden /> {f}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2"><Sparkles className="size-4" aria-hidden /> Turning on AI</CardTitle>
              <CardDescription>For whoever runs this Fitproof site. AI keys are set on the server, not in this screen.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm">
              <li>
                In your hosting settings (on Vercel: Project → Settings → Environment Variables), add <span className={code}>ANTHROPIC_API_KEY</span> or{" "}
                <span className={code}>OPENAI_API_KEY</span>.
              </li>
              <li>
                Optional: pick a model for every task with <span className={code}>AI_DEFAULT_MODEL</span>, or for one task with{" "}
                <span className={code}>AI_JD_EXTRACTION_MODEL</span>, <span className={code}>AI_RESUME_EXTRACTION_MODEL</span> or{" "}
                <span className={code}>AI_RESUME_REWRITE_MODEL</span>. Effort works the same way with <span className={code}>_EFFORT</span>.
              </li>
              <li>Redeploy, then reload this page.</li>
            </ol>
            <p className="mt-4 text-[13px] text-muted-foreground">
              Anthropic and OpenAI charge for API use. A personal Claude or ChatGPT subscription can&apos;t be used as an API key.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
