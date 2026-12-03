import { describe, expect, it } from "vitest";
import { DEFAULT_WEIGHTS, normalizeWeights, scoreMatch, totalExperienceYears, type ProfileEvidence, type Requirement } from "@/server/matching/engine";

const now = new Date("2026-12-01");
const profile: ProfileEvidence = {
  skills: [
    { slug: "nodejs", name: "Node.js", proficiency: 5, years: 5 },
    { slug: "nestjs", name: "NestJS", proficiency: 5, years: 3 },
    { slug: "postgresql", name: "PostgreSQL", proficiency: 4, years: 4 },
    { slug: "redis", name: "Redis", proficiency: 3, years: 1 },
    { slug: "docker", name: "Docker", proficiency: 2 },
  ],
  experiences: [
    { id: "e1", title: "Backend Engineer", company: "Foo", startDate: "2021-01-01", endDate: null, skillSlugs: ["nodejs", "nestjs", "postgresql"], text: "Built payment APIs and designed REST services processing transactions" },
    { id: "e2", title: "Developer", company: "Bar", startDate: "2020-01-01", endDate: "2021-06-01", skillSlugs: ["nodejs"], text: "Maintained internal tools" },
  ],
  projects: [
    { id: "p1", title: "Cache layer", verified: true, status: "completed", skillSlugs: ["redis"], text: "Redis caching for API" },
    { id: "p2", title: "AWS deploy (WIP)", verified: false, status: "in_progress", skillSlugs: ["aws"], text: "Deploying to AWS" },
  ],
  education: [{ id: "ed1", degree: "BSc", field: "Computer Science", institution: "Uni" }],
  certifications: [],
};
const reqs: Requirement[] = [
  { kind: "skill", importance: "required", text: "Node.js", skillSlug: "nodejs" },
  { kind: "skill", importance: "required", text: "Redis", skillSlug: "redis" },
  { kind: "skill", importance: "required", text: "Docker", skillSlug: "docker" },
  { kind: "skill", importance: "required", text: "AWS", skillSlug: "aws" },
  { kind: "skill", importance: "preferred", text: "Microservices", skillSlug: "microservices" },
  { kind: "experience", importance: "required", text: "5+ years", minYears: 5 },
  { kind: "education", importance: "required", text: "Bachelor's in CS" },
];

describe("matching engine", () => {
  const r = scoreMatch(reqs, profile, DEFAULT_WEIGHTS, { now, keywords: ["Node.js", "Kafka"] });
  const st = (t: string) => r.results.find((x) => x.requirement.text === t)!;

  it("classifies evidence types correctly", () => {
    expect(st("Node.js").status).toBe("demonstrated_employment");
    expect(st("Redis").status).toBe("demonstrated_project");
    expect(st("Docker").status).toBe("listed_only");
    expect(st("AWS").status).toBe("needs_verification"); // only an unverified, in-progress project
    expect(st("Microservices").status).toBe("missing");
  });
  it("every non-missing result carries evidence", () => {
    for (const x of r.results) if (x.status !== "missing") expect(x.evidence.length).toBeGreaterThan(0);
  });
  it("merges overlapping employment when computing years", () => {
    expect(totalExperienceYears(profile.experiences, now)).toBeCloseTo(6.9, 1); // 2020-01 -> now merged; naive sum would be ~7.3
    expect(st("5+ years").credit).toBe(1);
  });
  it("is deterministic and bounded", () => {
    const again = scoreMatch(reqs, profile, DEFAULT_WEIGHTS, { now, keywords: ["Node.js", "Kafka"] });
    expect(again.overall).toBe(r.overall);
    expect(r.overall).toBeGreaterThan(0);
    expect(r.overall).toBeLessThanOrEqual(100);
  });
  it("redistributes weight of components with no requirements", () => {
    const onlySkills = scoreMatch([reqs[0]], profile, DEFAULT_WEIGHTS, { now });
    // Node.js is fully demonstrated, no project evidence -> technical 100, projects 0
    expect(onlySkills.components.education.applicable).toBe(false);
    expect(onlySkills.overall).toBeCloseTo((35 * 100 + 20 * 0) / 55, 1);
  });
  it("reports gaps and keyword coverage separately", () => {
    expect(r.gaps.map((g) => g.label)).toEqual(expect.arrayContaining(["Docker", "AWS", "Microservices"]));
    expect(r.keywordCoverage).toMatchObject({ score: 50, found: ["Node.js"], missing: ["Kafka"] });
  });
  it("respects custom weights", () => {
    const techOnly = scoreMatch(reqs, profile, { technical: 1, experience: 0, projects: 0, responsibilities: 0, education: 0 }, { now });
    expect(techOnly.overall).toBe(techOnly.components.technical.score);
  });
  it("rejects invalid weights", () => {
    expect(() => normalizeWeights({ technical: -1 })).toThrow();
    expect(() => normalizeWeights({ technical: 0, experience: 0, projects: 0, responsibilities: 0, education: 0 })).toThrow();
  });
});

describe("matching engine v1.1 refinements", () => {
  const p2: ProfileEvidence = {
    ...profile,
    experiences: [{ ...profile.experiences[0], text: "Built REST APIs and deployed with Kubernetes" }],
  };
  const r = scoreMatch(
    [
      { kind: "skill", importance: "required", text: "REST APIs", skillSlug: "rest-api" },
      { kind: "skill", importance: "required", text: "GraphQL", skillSlug: "graphql" },
    ],
    p2,
    DEFAULT_WEIGHTS,
    { now, keywords: ["NestJS", "nest.js", "Kafka"] },
  );
  it("treats a skill mentioned in a role description (but not tagged) as needs_verification", () => {
    const rest = r.results.find((x) => x.requirement.text === "REST APIs")!;
    expect(rest.status).toBe("needs_verification");
    expect(rest.evidence[0].sourceId).toBe("e1");
    expect(r.results.find((x) => x.requirement.text === "GraphQL")!.status).toBe("missing");
  });
  it("counts keywords that are skills linked to roles, alias-normalized", () => {
    expect(r.keywordCoverage.found).toEqual(["NestJS", "nest.js"]);
    expect(r.keywordCoverage.missing).toEqual(["Kafka"]);
  });
});
