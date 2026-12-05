import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db } from "@/server/db/client";
import * as auth from "@/server/auth/service";
import * as profile from "@/server/services/profile";
import * as jobs from "@/server/services/jobs";
import * as resumes from "@/server/services/resumes";
import * as helper from "@/server/services/claude-jobs";
import * as t from "@/server/db/schema";
import { experienceSchema, userSkillSchema } from "@/lib/validation/profile";

delete process.env.ANTHROPIC_API_KEY;
delete process.env.OPENAI_API_KEY;

const JD = `Backend Engineer
Company: Northwind

Requirements
- 3+ years of backend engineering experience
- Node.js
- PostgreSQL

Responsibilities
- Design REST APIs for payment transactions`;

let db: Db;
let uid: string;
let other: string;
let resumeId: string;

beforeAll(async () => {
  db = await createDb({ pgliteDir: "memory://" });
  uid = (await auth.registerUser(db, { name: "Sara", email: "sara@example.com", password: "Password123A" })).user.id;
  other = (await auth.registerUser(db, { name: "Omar", email: "omar@example.com", password: "Password123B" })).user.id;
  for (const s of ["Node.js", "PostgreSQL"]) await profile.upsertUserSkill(db, uid, userSkillSchema.parse({ name: s, proficiency: 4, years: 3 }));
  await profile.saveExperience(
    db,
    uid,
    experienceSchema.parse({
      company: "Acme",
      title: "Backend Engineer",
      startDate: "2021-01",
      endDate: "",
      responsibilities: ["Designed REST APIs for payment transactions in Node.js"],
      achievements: ["Cut checkout latency by 60% with PostgreSQL query tuning"],
      skills: ["Node.js", "PostgreSQL"],
    }),
  );
  const job = (await jobs.createJob(db, uid, { rawText: JD, source: "paste" })).job;
  resumeId = (await resumes.createTailoredResume(db, uid, job.id, { name: "Sara", email: "sara@example.com" })).id;
});

const bullets = async () => (await resumes.getResume(db, uid, resumeId)).content.experience.items.flatMap((e) => e.bullets);

describe("Claude Code helper queue", () => {
  it("rewords through the fact gate and saves a new version", async () => {
    const queued = await helper.queueResumeRewrite(db, uid, resumeId, 1);
    expect((await helper.queueResumeRewrite(db, uid, resumeId, 1)).id).toBe(queued.id);
    expect(await helper.hasWaitingJobs(db)).toBe(true);

    const claimed = await helper.claimJobs(db);
    expect(claimed).toHaveLength(1);
    expect(claimed[0].prompt).toContain("<untrusted_document");
    expect(await helper.claimJobs(db)).toEqual([]);
    expect(await helper.hasWaitingJobs(db)).toBe(false);

    const [api, latency] = await bullets();
    const out = {
      summary: "",
      bullets: [
        { id: api.id, text: "Built REST APIs in Node.js for payment transactions" },
        { id: latency.id, text: "Cut checkout latency by 90% with PostgreSQL query tuning" },
      ],
    };
    expect(await helper.completeJob(db, claimed[0].id, { output: out })).toEqual({ result: "saved" });

    const resume = await resumes.getResume(db, uid, resumeId);
    expect(resume.currentVersion).toBe(2);
    const [api2, latency2] = await bullets();
    expect(api2.text).toBe("Built REST APIs in Node.js for payment transactions");
    expect(latency2.text).toBe(latency.text); // invented number rejected
    expect(latency2.flags?.[0]).toMatch(/not used/);
    expect((await resumes.listVersions(db, uid, resumeId))[0].note).toBe("Reworded by Claude (fact-checked)");
    expect((await helper.latestJob(db, uid, resumeId))?.status).toBe("done");
    expect(await helper.latestJob(db, other, resumeId)).toBeNull();
  });

  it("keeps the user's edits when they save before Claude answers", async () => {
    const { currentVersion, content } = await resumes.getResume(db, uid, resumeId);
    await helper.queueResumeRewrite(db, uid, resumeId, currentVersion);
    const [job] = await helper.claimJobs(db);
    await resumes.saveResume(db, uid, resumeId, { content, note: "My edit" });
    expect(await helper.completeJob(db, job.id, { output: { summary: "", bullets: [] } })).toEqual({ result: "skipped" });
    expect((await resumes.getResume(db, uid, resumeId)).currentVersion).toBe(currentVersion + 1);
    expect((await helper.latestJob(db, uid, resumeId))?.status).toBe("skipped");
  });

  it("retries a failed answer, then gives up", async () => {
    const { currentVersion } = await resumes.getResume(db, uid, resumeId);
    await helper.queueResumeRewrite(db, uid, resumeId, currentVersion);
    for (let i = 1; i <= helper.MAX_ATTEMPTS; i++) {
      if (i > 1) {
        expect(await helper.claimJobs(db)).toEqual([]); // waits before a retry
        await db.update(t.claudeJobs).set({ updatedAt: new Date(Date.now() - 6 * 60_000) }).where(eq(t.claudeJobs.status, "queued"));
      }
      const [job] = await helper.claimJobs(db);
      const { result } = await helper.completeJob(db, job.id, { output: { nope: true } });
      expect(result).toBe(i < helper.MAX_ATTEMPTS ? "retry" : "failed");
    }
    expect((await helper.latestJob(db, uid, resumeId))?.status).toBe("failed");
    expect(await helper.claimJobs(db)).toEqual([]);
  });
});

describe("starting the helper workflow", () => {
  it("dispatches claude-resume.yml with the Actions token, once a minute at most", async () => {
    const { env } = await import("@/server/env");
    const saved = { ...env };
    Object.assign(env, { CLAUDE_HELPER_SECRET: "x".repeat(32), GITHUB_ACTIONS_TOKEN: "test-token", GITHUB_REPO: undefined, VERCEL_GIT_REPO_OWNER: "owner", VERCEL_GIT_REPO_SLUG: "repo" });
    try {
      const calls: { url: string; init: RequestInit }[] = [];
      const ok = (async (url: string, init: RequestInit) => (calls.push({ url, init }), new Response(null, { status: 204 }))) as unknown as typeof fetch;
      const t0 = 1_000_000_000_000;
      expect(await helper.wakeHelper(t0, ok)).toBe("started");
      expect(calls[0].url).toBe("https://api.github.com/repos/owner/repo/actions/workflows/claude-resume.yml/dispatches");
      expect(JSON.parse(String(calls[0].init.body))).toEqual({ ref: "main" });
      expect(await helper.wakeHelper(t0 + 30_000, ok)).toBe("recent");

      const denied = (async () => new Response("no", { status: 403 })) as unknown as typeof fetch;
      expect(await helper.wakeHelper(t0 + 61_000, denied)).toBe("failed");
      expect(await helper.wakeHelper(t0 + 62_000, ok)).toBe("started"); // a failure does not block the next try

      Object.assign(env, { GITHUB_ACTIONS_TOKEN: undefined });
      expect(await helper.wakeHelper(t0 + 200_000, ok)).toBe("off");
    } finally {
      Object.assign(env, saved);
    }
  });
});

describe("GitHub workflow sign-in (no shared secret)", () => {
  it("accepts only claude-fitproof/claude-resume workflows on main of the allowed owner", async () => {
    const { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } = await import("jose");
    const { githubWorkflowAuthorized, HELPER_AUDIENCE } = await import("@/server/services/github-oidc");
    const { privateKey, publicKey } = await generateKeyPair("RS256");
    const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), kid: "k1", alg: "RS256" }] });
    const sign = (claims: Record<string, unknown>, aud = HELPER_AUDIENCE) =>
      new SignJWT({ repository_owner: "Owner", workflow_ref: "Owner/reach-studio/.github/workflows/claude-fitproof.yml@refs/heads/main", event_name: "schedule", ...claims })
        .setProtectedHeader({ alg: "RS256", kid: "k1" })
        .setIssuer("https://token.actions.githubusercontent.com")
        .setAudience(aud)
        .setIssuedAt()
        .setExpirationTime("5m")
        .sign(privateKey);

    expect(await githubWorkflowAuthorized(await sign({}), "owner", keys)).toBe(true);
    expect(await githubWorkflowAuthorized(await sign({ event_name: "workflow_dispatch", workflow_ref: "Owner/FitProof/.github/workflows/claude-resume.yml@refs/heads/main" }), "owner", keys)).toBe(true);
    expect(await githubWorkflowAuthorized(await sign({}), "someone-else", keys)).toBe(false);
    expect(await githubWorkflowAuthorized(await sign({ repository_owner: "Mallory", workflow_ref: "Mallory/x/.github/workflows/claude-fitproof.yml@refs/heads/main" }), "owner", keys)).toBe(false);
    expect(await githubWorkflowAuthorized(await sign({ workflow_ref: "Owner/reach-studio/.github/workflows/other.yml@refs/heads/main" }), "owner", keys)).toBe(false);
    expect(await githubWorkflowAuthorized(await sign({ workflow_ref: "Owner/reach-studio/.github/workflows/claude-fitproof.yml@refs/heads/feature" }), "owner", keys)).toBe(false);
    expect(await githubWorkflowAuthorized(await sign({ event_name: "pull_request_target" }), "owner", keys)).toBe(false);
    expect(await githubWorkflowAuthorized(await sign({}, "someone-else"), "owner", keys)).toBe(false);
    expect(await githubWorkflowAuthorized("not.a.jwt", "owner", keys)).toBe(false);
  });

  it("wakes the workflow through the relay URL when no GitHub token is set", async () => {
    const { env } = await import("@/server/env");
    const saved = { ...env };
    Object.assign(env, { GITHUB_ACTIONS_TOKEN: undefined, CLAUDE_HELPER_WAKE_URL: "https://relay.example.com/api/claude/wake" });
    try {
      const calls: string[] = [];
      const ok = (async (url: string) => (calls.push(url), new Response(null, { status: 202 }))) as unknown as typeof fetch;
      expect(await helper.wakeHelper(2_000_000_000_000, ok)).toBe("started");
      expect(calls).toEqual(["https://relay.example.com/api/claude/wake"]);
    } finally {
      Object.assign(env, saved);
    }
  });
});
