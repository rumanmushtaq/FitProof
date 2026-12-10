import { describe, expect, it } from "vitest";
import type { ResumeDocument } from "@/lib/resume/schema";
import { applyRewrite, rewriteOutputSchema } from "@/server/resume/rewrite";

const b = (id: string, text: string, include: boolean) => ({ id, text, original: text, include, serves: [], flags: [] });

const doc: ResumeDocument = {
  schemaVersion: 1,
  template: "professional",
  basics: { name: "Ali", headline: "Full-Stack Software Engineer", email: "a@example.com", phone: "", location: "", links: [] },
  summary: { text: "Engineer.", original: "Engineer.", include: true, flags: [] },
  skills: { include: true, groups: [{ label: "Frameworks & libraries", items: [{ name: "React", slug: "react", matched: false, include: true }, { name: "NestJS", slug: "nestjs", matched: true, include: false }] }] },
  experience: {
    include: true,
    items: [{ id: "exp0", sourceId: null, title: "Developer", company: "Acme", location: "", startDate: "2022-01", endDate: "", include: true, relevance: 1, skills: ["NestJS"],
      bullets: [b("exp0-b0", "Built dashboards in React.", true), b("exp0-b1", "Designed NestJS APIs for billing.", false), b("exp0-b2", "Wrote docs.", true)] }],
  },
  projects: { include: true, items: [
    { id: "proj0", sourceId: null, title: "Shop", description: "", link: "", include: true, relevance: 1, skills: [], serves: [], bullets: [] },
    { id: "proj1", sourceId: null, title: "CRM", description: "", link: "", include: false, relevance: 0, skills: [], serves: [], bullets: [] },
  ] },
  education: { include: false, items: [] },
  certifications: { include: false, items: [] },
  order: ["summary", "skills", "experience", "projects", "education", "certifications"],
  target: { jobId: "00000000-0000-0000-0000-000000000000", jobTitle: "Backend Engineer", company: "" },
  report: { generatedAt: new Date(0).toISOString(), mode: "rules", keywordsFound: [], keywordsMissing: [], gaps: [], aiFlags: 0 },
} as ResumeDocument;

const facts = { skills: ["React", "NestJS"], years: 3, titles: ["Full-Stack Software Engineer", "Developer"] };

describe("smarter Claude pass", () => {
  it("shows the bullets and projects Claude picks, in its order, and reorders skills", () => {
    const out = rewriteOutputSchema.parse({
      headline: "Full-Stack Engineer | NestJS, React",
      summary: "",
      bullets: [{ id: "exp0-b1", text: "Designed billing APIs with NestJS." }],
      experience: [{ id: "exp0", bulletIds: ["exp0-b1", "exp0-b0", "nope"] }],
      projects: ["proj1"],
      skills: ["NestJS"],
    });
    const r = applyRewrite(doc, out, facts);
    expect(r.experience.items[0].bullets.map((x) => [x.id, x.include])).toEqual([["exp0-b1", true], ["exp0-b0", true], ["exp0-b2", false]]);
    expect(r.experience.items[0].bullets[0].text).toBe("Designed billing APIs with NestJS.");
    expect(r.projects.items.map((x) => [x.id, x.include])).toEqual([["proj1", true], ["proj0", false]]);
    expect(r.skills.groups[0].items.map((i) => [i.name, i.include])).toEqual([["NestJS", true], ["React", true]]);
    expect(r.basics.headline).toBe("Full-Stack Engineer | NestJS, React");
  });

  it("keeps the old headline and picks when Claude adds facts or answers in the old shape", () => {
    const r = applyRewrite(doc, rewriteOutputSchema.parse({ headline: "Senior Kubernetes Architect at Google", summary: "", bullets: [] }), facts);
    expect(r.basics.headline).toBe("Full-Stack Software Engineer");
    expect(r.experience.items[0].bullets.map((x) => x.include)).toEqual([true, false, true]);
    expect(r.projects.items.map((x) => x.id)).toEqual(["proj0", "proj1"]);
  });
});
