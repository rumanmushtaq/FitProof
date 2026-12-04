import { describe, expect, it } from "vitest";
import { checkResumeQuality } from "@/lib/resume/quality";
import type { ResumeDocument } from "@/lib/resume/schema";

const bullet = (text: string, include = true) => ({ id: text.slice(0, 20), text, original: text, include, serves: [], flags: [] });

function doc(bullets: string[], over: Partial<ResumeDocument> = {}): ResumeDocument {
  return {
    schemaVersion: 1,
    template: "classic",
    basics: { name: "Sara Khan", headline: "Backend Engineer", email: "sara@example.com", phone: "+92 300 0000000", location: "Lahore, Pakistan", links: [] },
    summary: {
      text: "Backend engineer with five years building payment APIs in Node.js and PostgreSQL. I care about reliable systems, clear code and measurable results, and I enjoy mentoring junior developers on testing.",
      original: "",
      include: true,
      flags: [],
    },
    skills: { include: true, groups: [{ label: "Backend", items: [{ name: "Node.js", slug: "nodejs", matched: true, include: true }] }] },
    experience: {
      include: true,
      items: [
        { id: "e1", sourceId: null, title: "Backend Engineer", company: "Acme", location: "", startDate: "2021-01", endDate: "", include: true, relevance: 1, skills: [], bullets: bullets.map((b) => bullet(b)) },
      ],
    },
    projects: { include: false, items: [] },
    education: { include: true, items: [{ id: "ed", institution: "PU", degree: "BS Computer Science", field: "", startDate: "2014", endDate: "2018", grade: "", include: true }] },
    certifications: { include: false, items: [] },
    order: ["summary", "skills", "experience", "projects", "education", "certifications"],
    target: null,
    report: { generatedAt: new Date().toISOString(), mode: "rules", keywordsFound: [], keywordsMissing: [], gaps: [], aiFlags: 0 },
    ...over,
  };
}

const GOOD = [
  "Built a payment API in NestJS that processes 40,000 card transactions a day with 99.9% uptime",
  "Cut average checkout latency from 900 ms to 250 ms by adding Redis caching to price lookups",
  "Designed the PostgreSQL schema for refunds and wrote migrations used by 3 teams",
  "Led a team of 4 engineers through a six-month migration from a monolith to services",
];

describe("resume quality check", () => {
  it("scores a clean resume highly", () => {
    const r = checkResumeQuality(doc(GOOD), new Date("2026-12-01"));
    expect(r.score).toBeGreaterThanOrEqual(85);
    expect(r.checks.find((c) => c.id === "openings")?.status).toBe("pass");
    expect(r.checks.find((c) => c.id === "numbers")?.status).toBe("pass");
  });

  it("flags weak openings, missing numbers and pronouns", () => {
    const r = checkResumeQuality(doc(["Responsible for maintaining the backend services and APIs", "Worked on the frontend for internal admin tools", "I helped the team with deployments and releases"]));
    const openings = r.checks.find((c) => c.id === "openings")!;
    expect(openings.status).toBe("fail");
    expect(openings.issues.map((i) => i.fix).join(" ")).toMatch(/responsible for/);
    expect(r.checks.find((c) => c.id === "numbers")?.status).toBe("fail");
    expect(r.score).toBeLessThan(75);
  });

  it("fails contact details without an email and ignores hidden bullets", () => {
    const d = doc(GOOD);
    d.basics.email = "";
    d.experience.items[0].bullets.push(bullet("worked on stuff", false));
    const r = checkResumeQuality(d);
    expect(r.checks.find((c) => c.id === "contact")?.status).toBe("fail");
    expect(r.checks.find((c) => c.id === "bullet-length")?.issues).toHaveLength(0);
  });

  it("catches basic grammar slips and emoji", () => {
    const r = checkResumeQuality(doc(["Built the the payment API used by 3 teams 🚀", "shipped releases weekly for 2 years"]));
    const grammar = r.checks.find((c) => c.id === "grammar")!;
    expect(grammar.issues.map((i) => i.fix).join(" ")).toMatch(/Repeated word/);
    expect(grammar.issues.map((i) => i.fix).join(" ")).toMatch(/capital letter/);
    expect(r.checks.find((c) => c.id === "formatting")?.status).not.toBe("pass");
  });
});
