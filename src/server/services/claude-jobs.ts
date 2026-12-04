import "server-only";
import { timingSafeEqual } from "node:crypto";
import { and, asc, desc, eq, gte, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db/client";
import * as t from "../db/schema";
import { env } from "../env";
import { aiAvailable, helperEnabled, helperStartRepo } from "../ai/provider";
import { RESUME_TAILORING_PROMPT } from "../ai/prompts/resume-tailoring";
import { AppError } from "@/lib/result";
import { resumeDocumentSchema } from "@/lib/resume/schema";
import { applyRewrite, rewriteFacts, rewriteOutputSchema, rewriteRequest } from "../resume/rewrite";
import { getFullProfile } from "./profile";
import { jobForTailoring, saveResume } from "./resumes";

export { helperEnabled };

/**
 * Queue for the Claude Code helper: tailored resumes are reworded by
 * `claude -p` running on GitHub Actions with the site owner's Claude plan.
 * The helper claims jobs, runs Claude with no tools, and posts the answer
 * back; the answer goes through the same fact gate as the API path.
 */
export const MAX_ATTEMPTS = 3;
const STALE_MS = 30 * 60_000;
/** A failed answer waits this long before it is handed out again. */
const RETRY_AFTER_MS = 5 * 60_000;
// Claude Code's --json-schema rejects the draft URL zod adds.
const REWRITE_JSON_SCHEMA: Record<string, unknown> = { ...z.toJSONSchema(rewriteOutputSchema) };
delete REWRITE_JSON_SCHEMA.$schema;
const ACTIVE = ["queued", "running"];

export type ClaudeJobStatus = "queued" | "running" | "done" | "failed" | "skipped";

/** Rewording goes to the helper only when no API key can run it directly. */
export function rewriteViaHelper(): boolean {
  return helperEnabled() && !aiAvailable("resume_rewrite");
}

export function helperAuthorized(header: string | null): boolean {
  if (!helperEnabled() || !header?.startsWith("Bearer ")) return false;
  const given = Buffer.from(header.slice(7));
  const want = Buffer.from(env.CLAUDE_HELPER_SECRET!);
  return given.length === want.length && timingSafeEqual(given, want);
}

/** A queued job not picked up after this long starts the workflow again. */
const REWAKE_AFTER_MS = 10 * 60_000;
/** One start a minute per server is enough: a run takes every waiting job. */
const WAKE_GAP_MS = 60_000;

/**
 * Start the claude-resume workflow now instead of waiting for its schedule,
 * which GitHub often runs hours late. Uses workflow_dispatch, so the token only
 * needs "Actions: read and write" (the same token can serve other repos). Best effort.
 */
export async function wakeHelper(now = Date.now(), send: typeof fetch = fetch): Promise<"started" | "off" | "recent" | "failed"> {
  const repo = helperStartRepo();
  if (!repo) return "off";
  const g = globalThis as unknown as { __fitproofWake?: number };
  if (g.__fitproofWake && now - g.__fitproofWake < WAKE_GAP_MS) return "recent";
  g.__fitproofWake = now;
  const res = await send(`https://api.github.com/repos/${repo}/actions/workflows/claude-resume.yml/dispatches`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.GITHUB_ACTIONS_TOKEN}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "fitproof" },
    body: JSON.stringify({ ref: "main" }),
    signal: AbortSignal.timeout(3000),
  }).catch(() => null);
  if (res?.status === 204) return "started";
  g.__fitproofWake = undefined; // let the next request try again
  console.error(`Could not start the Claude helper on GitHub (${res ? res.status : "no answer"})`);
  return "failed";
}

export async function queueResumeRewrite(db: Db, userId: string, resumeId: string, baseVersion: number) {
  const active = await db.query.claudeJobs.findFirst({ where: and(eq(t.claudeJobs.resumeId, resumeId), inArray(t.claudeJobs.status, ACTIVE)) });
  if (active) return active;
  const [row] = await db.insert(t.claudeJobs).values({ userId, resumeId, baseVersion }).returning();
  await wakeHelper();
  return row;
}

/** Start the workflow again when a queued job has waited too long (GitHub skipped or delayed the run). */
export async function rewakeIfStuck(job: { status: string; createdAt: Date } | null, now = Date.now()) {
  if (job?.status === "queued" && now - job.createdAt.getTime() > REWAKE_AFTER_MS) await wakeHelper(now);
}

export async function latestJob(db: Db, userId: string, resumeId: string) {
  const row = await db.query.claudeJobs.findFirst({
    where: and(eq(t.claudeJobs.userId, userId), eq(t.claudeJobs.resumeId, resumeId)),
    orderBy: [desc(t.claudeJobs.createdAt)],
  });
  return row ? { id: row.id, status: row.status as ClaudeJobStatus, error: row.error, createdAt: row.createdAt, finishedAt: row.finishedAt } : null;
}

async function finish(db: Db, id: string, status: "done" | "failed" | "skipped", error?: string) {
  await db.update(t.claudeJobs).set({ status, error: error?.slice(0, 500) ?? null, finishedAt: new Date() }).where(eq(t.claudeJobs.id, id));
}

/** Everything a job needs, or the reason it should be skipped. */
async function loadWork(db: Db, job: typeof t.claudeJobs.$inferSelect) {
  const resume = await db.query.resumes.findFirst({ where: and(eq(t.resumes.id, job.resumeId), eq(t.resumes.userId, job.userId), isNull(t.resumes.deletedAt)) });
  if (!resume) return { skip: "The resume was deleted." } as const;
  if (resume.currentVersion !== job.baseVersion) return { skip: "You saved changes to the resume before Claude finished, so your version was kept." } as const;
  if (!resume.jobId) return { skip: "The resume is not linked to a job." } as const;
  const doc = resumeDocumentSchema.safeParse(resume.content);
  if (!doc.success) return { skip: "The resume is in an unsupported format." } as const;
  const target = await jobForTailoring(db, job.userId, resume.jobId).catch(() => null);
  if (!target) return { skip: "The job this resume was made for was deleted." } as const;
  const facts = rewriteFacts(await getFullProfile(db, job.userId));
  return { doc: doc.data, target, facts } as const;
}

/** True when a job is queued, or stuck long enough to be retried. Claims nothing. */
export async function hasWaitingJobs(db: Db) {
  const stale = new Date(Date.now() - STALE_MS);
  const row = await db.query.claudeJobs.findFirst({
    columns: { id: true },
    where: or(
      and(eq(t.claudeJobs.status, "queued"), or(eq(t.claudeJobs.attempts, 0), lt(t.claudeJobs.updatedAt, new Date(Date.now() - RETRY_AFTER_MS)))),
      and(eq(t.claudeJobs.status, "running"), lt(t.claudeJobs.startedAt, stale)),
    ),
  });
  return !!row;
}

/** Hand out up to `limit` queued jobs with their prompts. Stuck jobs are retried, then failed. */
export async function claimJobs(db: Db, limit = 2) {
  const now = new Date();
  const stale = new Date(now.getTime() - STALE_MS);
  await db
    .update(t.claudeJobs)
    .set({ status: "queued" })
    .where(and(eq(t.claudeJobs.status, "running"), lt(t.claudeJobs.startedAt, stale), lt(t.claudeJobs.attempts, MAX_ATTEMPTS)));
  await db
    .update(t.claudeJobs)
    .set({ status: "failed", error: "Claude did not answer in time.", finishedAt: now })
    .where(and(eq(t.claudeJobs.status, "running"), lt(t.claudeJobs.startedAt, stale), gte(t.claudeJobs.attempts, MAX_ATTEMPTS)));

  const ready = or(eq(t.claudeJobs.attempts, 0), lt(t.claudeJobs.updatedAt, new Date(now.getTime() - RETRY_AFTER_MS)));
  const queued = await db.select().from(t.claudeJobs).where(and(eq(t.claudeJobs.status, "queued"), ready)).orderBy(asc(t.claudeJobs.createdAt)).limit(limit * 3);
  const out: { id: string; system: string; prompt: string; schema: unknown }[] = [];
  for (const j of queued) {
    if (out.length >= limit) break;
    // Conditional update: two helpers never get the same job.
    const [claimed] = await db
      .update(t.claudeJobs)
      .set({ status: "running", startedAt: now, attempts: sql`${t.claudeJobs.attempts} + 1` })
      .where(and(eq(t.claudeJobs.id, j.id), eq(t.claudeJobs.status, "queued")))
      .returning();
    if (!claimed) continue;
    const work = await loadWork(db, claimed);
    if ("skip" in work) {
      await finish(db, claimed.id, "skipped", work.skip);
      continue;
    }
    const req = rewriteRequest(work.doc, work.target, work.facts);
    if (!req) {
      await finish(db, claimed.id, "skipped", "The resume has no bullets or summary to reword.");
      continue;
    }
    out.push({ id: claimed.id, system: req.system, prompt: req.user, schema: REWRITE_JSON_SCHEMA });
  }
  return out;
}

export const completeSchema = z.object({ output: z.unknown().optional(), error: z.string().max(2000).optional() });

/** Save the helper's answer as a new resume version, or record why it failed. */
export async function completeJob(db: Db, id: string, body: z.output<typeof completeSchema>): Promise<{ result: "saved" | "retry" | "failed" | "skipped" | "ignored" }> {
  const job = await db.query.claudeJobs.findFirst({ where: eq(t.claudeJobs.id, id) });
  if (!job) throw new AppError("NOT_FOUND", "Job not found.");
  if (job.status !== "running") return { result: "ignored" };

  const parsed = body.error ? null : rewriteOutputSchema.safeParse(body.output);
  if (!parsed?.success) {
    const error = body.error ?? "Claude's answer was not in the expected format.";
    const retry = job.attempts < MAX_ATTEMPTS;
    await db
      .update(t.claudeJobs)
      .set(retry ? { status: "queued", error: error.slice(0, 500) } : { status: "failed", error: error.slice(0, 500), finishedAt: new Date() })
      .where(eq(t.claudeJobs.id, id));
    await logRun(db, job, "error", error);
    return { result: retry ? "retry" : "failed" };
  }

  const work = await loadWork(db, job);
  if ("skip" in work) {
    await finish(db, id, "skipped", work.skip);
    return { result: "skipped" };
  }
  const content = applyRewrite(work.doc, parsed.data, work.facts);
  await saveResume(db, job.userId, job.resumeId, { content, note: "Reworded by Claude (fact-checked)" });
  await finish(db, id, "done");
  await logRun(db, job, "ok");
  return { result: "saved" };
}

async function logRun(db: Db, job: typeof t.claudeJobs.$inferSelect, status: "ok" | "error", error?: string) {
  await db
    .insert(t.aiRuns)
    .values({
      userId: job.userId,
      workflow: "resume_tailoring",
      promptVersion: RESUME_TAILORING_PROMPT.version,
      provider: "claude-code",
      model: "claude-code",
      durationMs: job.startedAt ? Date.now() - job.startedAt.getTime() : 0,
      status,
      error: error?.slice(0, 1000),
    })
    .catch(() => undefined);
}
