import { beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db } from "@/server/db/client";
import * as auth from "@/server/auth/service";
import * as profile from "@/server/services/profile";
import * as jobs from "@/server/services/jobs";
import * as analysis from "@/server/services/analysis";
import * as recs from "@/server/services/recommendations";
import * as interviews from "@/server/services/interviews";
import { experienceSchema, userSkillSchema } from "@/lib/validation/profile";
import { verifyProjectSchema } from "@/lib/validation/recommendations";

delete process.env.ANTHROPIC_API_KEY;
delete process.env.OPENAI_API_KEY;

const JD = `Backend Engineer
Company: Northwind

Requirements
- 3+ years of backend engineering experience
- Node.js
- PostgreSQL
- Apache Kafka

Responsibilities
- Design REST APIs for payment transactions`;

let db: Db;
let a: string;
let b: string;
let jobId: string;
let analysisId: string;

beforeAll(async () => {
  db = await createDb({ pgliteDir: "memory://" });
  a = (await auth.registerUser(db, { name: "Sara", email: "sara@example.com", password: "Password123A" })).user.id;
  b = (await auth.registerUser(db, { name: "Omar", email: "omar@example.com", password: "Password123B" })).user.id;
  for (const s of ["Node.js", "PostgreSQL", "Docker"]) await profile.upsertUserSkill(db, a, userSkillSchema.parse({ name: s, proficiency: 4, years: 3 }));
  await profile.saveExperience(
    db,
    a,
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
  jobId = (await jobs.createJob(db, a, { rawText: JD, source: "paste" })).job.id;
  analysisId = (await analysis.runAnalysis(db, a, jobId)).analysis.id;
});

describe("project recommendations", () => {
  it("suggests projects for the report's gaps and does not repeat them", async () => {
    const first = await recs.generateRecommendations(db, a, analysisId);
    expect(first.ids.length).toBeGreaterThan(0);
    const list = await recs.listRecommendations(db, a);
    expect(list.map((r) => r.title)).toContain("Order events pipeline");
    const again = await recs.generateRecommendations(db, a, analysisId);
    expect(again.ids.filter((id) => first.ids.includes(id))).toHaveLength(0);
    expect((await recs.listRecommendations(db, a)).filter((r) => r.title === "Order events pipeline")).toHaveLength(1);
  });

  it("keeps other users out", async () => {
    const [r] = await recs.listRecommendations(db, a);
    await expect(recs.getRecommendation(db, b, r.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(recs.generateRecommendations(db, b, analysisId)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(recs.changeStatus(db, b, r.id, { status: "planned" })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("only becomes evidence after the user verifies it, and then closes the gap", async () => {
    const rec = (await recs.listRecommendations(db, a)).find((r) => r.title === "Order events pipeline")!;
    const proof = verifyProjectSchema.parse({
      githubUrl: "https://github.com/sara/order-events",
      description: "Order service that publishes events to Kafka, with stock and email consumers and a dead-letter topic.",
      outcomes: ["Duplicate events are ignored (tested)"],
      skills: ["Apache Kafka", "Node.js"],
    });
    await expect(recs.verifyRecommendation(db, a, rec.id, proof)).rejects.toMatchObject({ code: "VALIDATION" });

    const before = await analysis.runAnalysis(db, a, jobId);
    const kafkaBefore = before.report.results.find((r) => r.requirement.text.includes("Kafka"))!;
    expect(kafkaBefore.status).toBe("missing");

    for (const s of ["planned", "in_progress", "completed"] as const) await recs.changeStatus(db, a, rec.id, { status: s });
    const { projectId } = await recs.verifyRecommendation(db, a, rec.id, proof);
    await expect(recs.changeStatus(db, a, rec.id, { status: "planned" })).rejects.toMatchObject({ code: "CONFLICT" });

    const detail = await recs.getRecommendation(db, a, rec.id);
    expect(detail.rec.status).toBe("verified");
    expect(detail.progress.map((p) => p.toStatus)).toEqual(["recommended", "planned", "in_progress", "completed", "verified"]);
    expect(detail.project?.id).toBe(projectId);
    expect(detail.project?.description).toBe(proof.description);

    const after = await analysis.runAnalysis(db, a, jobId);
    const kafkaAfter = after.report.results.find((r) => r.requirement.text.includes("Kafka"))!;
    expect(kafkaAfter.status).toBe("demonstrated_project");
    expect(after.report.overall).toBeGreaterThan(before.report.overall);
  });
});

describe("interview practice", () => {
  it("builds questions grounded in the profile and keeps notes on rebuild", async () => {
    const { count } = await interviews.generateInterviewSet(db, a, jobId);
    expect(count).toBeGreaterThanOrEqual(8);
    const { questions } = await interviews.getInterviewSet(db, a, jobId);
    const node = questions.find((q) => q.question.includes("Node.js"))!;
    expect(node.category).toBe("technical");
    expect(node.talkingPoints.join(" ")).toContain("Designed REST APIs for payment transactions in Node.js");

    await interviews.saveInterviewNotes(db, a, node.id, { notes: "Talk about the refund API.", practiced: true });
    await expect(interviews.saveInterviewNotes(db, b, node.id, { notes: "x", practiced: false })).rejects.toMatchObject({ code: "NOT_FOUND" });

    const rebuilt = await interviews.generateInterviewSet(db, a, jobId);
    expect(rebuilt.keptNotes).toBe(1);
    const again = (await interviews.getInterviewSet(db, a, jobId)).questions.find((q) => q.question === node.question)!;
    expect(again.notes).toBe("Talk about the refund API.");
    expect(again.practiced).toBe(true);

    const sets = await interviews.listInterviewSets(db, a);
    expect(sets.find((s) => s.id === jobId)).toMatchObject({ total: rebuilt.count, practiced: 1 });
    await expect(interviews.getInterviewSet(db, b, jobId)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
