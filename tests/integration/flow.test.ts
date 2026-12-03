import { beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db } from "@/server/db/client";
import * as auth from "@/server/auth/service";
import * as profile from "@/server/services/profile";
import * as jobs from "@/server/services/jobs";
import * as analysis from "@/server/services/analysis";
import { assertEntitlement, recordUsage } from "@/server/billing/entitlements";
import { experienceSchema, projectSchema, userSkillSchema } from "@/lib/validation/profile";

delete process.env.ANTHROPIC_API_KEY;
delete process.env.OPENAI_API_KEY;

const JD = `Senior Backend Engineer
Company: Acme Payments

What you'll do
- Design and build payment APIs and REST services processing transactions
- Run services on AWS with Docker

Requirements
- 4+ years of professional software engineering experience
- Node.js and NestJS
- PostgreSQL and Redis
- Bachelor's degree in Computer Science

Nice to have
- Kubernetes, microservices`;

let db: Db;
let a: string;
let b: string;

beforeAll(async () => {
  db = await createDb({ pgliteDir: "memory://" });
  a = (await auth.registerUser(db, { name: "Ada", email: "Ada@Example.com", password: "Password123A" })).user.id;
  b = (await auth.registerUser(db, { name: "Bob", email: "bob@example.com", password: "Password123B" })).user.id;
});

describe("auth", () => {
  it("rejects duplicate email case-insensitively", async () => {
    await expect(auth.registerUser(db, { name: "X", email: "ada@example.com", password: "Password123A" })).rejects.toMatchObject({ code: "CONFLICT" });
  });
  it("authenticates and validates sessions", async () => {
    await expect(auth.authenticate(db, "ada@example.com", "wrong")).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    const u = await auth.authenticate(db, "ADA@example.com", "Password123A");
    const { token } = await auth.createSession(db, u.id);
    expect((await auth.validateSession(db, token))?.id).toBe(a);
    await auth.revokeSession(db, token);
    expect(await auth.validateSession(db, token)).toBeNull();
  });
  it("verifies email with a single-use token", async () => {
    const tok = await auth.issueToken(db, a, "email_verification");
    await auth.verifyEmail(db, tok);
    await expect(auth.verifyEmail(db, tok)).rejects.toMatchObject({ code: "VALIDATION" });
  });
  it("resets password and revokes sessions", async () => {
    const { token: s } = await auth.createSession(db, b);
    const r = await auth.requestPasswordReset(db, "bob@example.com");
    expect(await auth.requestPasswordReset(db, "nobody@example.com")).toBeNull();
    await auth.resetPassword(db, r!.token, "NewPassword9Z");
    expect(await auth.validateSession(db, s)).toBeNull();
    await expect(auth.authenticate(db, "bob@example.com", "NewPassword9Z")).resolves.toBeTruthy();
  });
});

describe("profile + matching end to end", () => {
  it("builds a profile and scores a JD with evidence", async () => {
    for (const s of [["Node.js", 5, 5], ["NestJS", 4, 3], ["PostgreSQL", 4, 4], ["Docker", 2, null]] as const) {
      await profile.upsertUserSkill(db, a, userSkillSchema.parse({ name: s[0], proficiency: s[1], years: s[2] }));
    }
    await profile.saveExperience(
      db,
      a,
      experienceSchema.parse({
        company: "Foo",
        title: "Backend Engineer",
        startDate: "2020-01",
        endDate: "",
        responsibilities: ["Built payment APIs and REST services processing card transactions"],
        skills: ["node", "NestJS", "Postgres"],
      }),
    );
    await profile.saveProject(db, a, projectSchema.parse({ title: "Cache service", status: "completed", skills: ["Redis"], outcomes: ["p95 down 40%"] }));
    await profile.saveProject(db, a, projectSchema.parse({ title: "K8s lab", status: "in_progress", skills: ["Kubernetes"] }));

    const { job, warnings } = await jobs.createJob(db, a, { rawText: JD, source: "paste" });
    expect(job.extractionMode).toBe("heuristic");
    expect(warnings[0]).toMatch(/rule-based/);

    const { report } = await analysis.runAnalysis(db, a, job.id);
    const by = (t: string) => report.results.find((r) => r.requirement.text === t)!;
    expect(by("Node.js").status).toBe("demonstrated_employment");
    expect(by("Redis").status).toBe("demonstrated_project");
    expect(by("Docker").status).toBe("listed_only");
    expect(by("Kubernetes").status).toBe("needs_verification"); // in-progress project is NOT evidence
    expect(by("Microservices").status).toBe("missing");
    expect(report.overall).toBeGreaterThan(30);
    expect(report.overall).toBeLessThan(100);

    const stored = await analysis.getAnalysis(db, a, (await analysis.listAnalyses(db, a))[0].id);
    expect(stored.results.length).toBe(report.results.length);
    expect(stored.gaps.length).toBeGreaterThan(0);
  });

  it("isolates users' data", async () => {
    const [jobA] = await jobs.listJobs(db, a);
    await expect(jobs.getJob(db, b, jobA.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(jobs.deleteJob(db, b, jobA.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    const [expA] = await profile.listExperiences(db, a);
    await expect(profile.deleteExperience(db, b, expA.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await profile.listExperiences(db, b)).toHaveLength(0);
  });

  it("soft-deletes jobs", async () => {
    const [jobA] = await jobs.listJobs(db, a);
    await jobs.deleteJob(db, a, jobA.id);
    expect(await jobs.listJobs(db, a)).toHaveLength(0);
  });
});

describe("entitlements", () => {
  it("blocks features not in plan and enforces monthly limits", async () => {
    await expect(assertEntitlement(db, b, "resume_optimization")).rejects.toMatchObject({ code: "LIMIT_REACHED" });
    for (let i = 0; i < 5; i++) {
      await assertEntitlement(db, b, "jd_analysis");
      await recordUsage(db, b, "jd_analysis");
    }
    await expect(assertEntitlement(db, b, "jd_analysis")).rejects.toMatchObject({ code: "LIMIT_REACHED" });
  });
});

describe("account deletion", () => {
  it("cascades all user data", async () => {
    await auth.deleteAccount(db, a, "Password123A");
    expect(await profile.listUserSkills(db, a)).toHaveLength(0);
    expect(await profile.getProfile(db, a)).toBeNull();
  });
});
