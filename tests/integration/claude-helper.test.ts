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
