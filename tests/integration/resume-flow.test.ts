import { beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db } from "@/server/db/client";
import * as auth from "@/server/auth/service";
import * as profile from "@/server/services/profile";
import * as jobs from "@/server/services/jobs";
import * as resumes from "@/server/services/resumes";
import { applyImport, buildImportPreview } from "@/server/services/import";
import { heuristicParseResume } from "@/server/resume/heuristic-parse";
import { mergeBullets } from "@/server/resume/merge";
import { factCheck } from "@/server/resume/fact-guard";
import { renderResumePdf } from "@/server/resume/render-pdf";
import { renderResumeDocx } from "@/server/resume/render-docx";
import { resumeToText } from "@/lib/resume/text";
import { RESUME_A, RESUME_B } from "../fixtures/resumes";

delete process.env.ANTHROPIC_API_KEY;
delete process.env.OPENAI_API_KEY;

const JD = `Senior Backend Engineer
Company: Northwind

Requirements
- 5+ years of backend engineering experience
- Node.js and NestJS
- PostgreSQL and Redis
- Kubernetes
- Apache Kafka

Responsibilities
- Design REST APIs for payment transactions
- Mentor engineers`;

let db: Db;
let uid: string;

beforeAll(async () => {
  db = await createDb({ pgliteDir: "memory://" });
  uid = (await auth.registerUser(db, { name: "Sara", email: "sara@example.com", password: "Password123A" })).user.id;
});

describe("merge helpers", () => {
  it("drops near-duplicate bullets across resumes", () => {
    const merged = mergeBullets(["Built shipment tracking services in Node.js and PostgreSQL"], ["Built shipment tracking services with Node.js and PostgreSQL", "Wrote CI pipelines"]);
    expect(merged).toHaveLength(2);
  });
});

describe("fact guard", () => {
  it("accepts rewording that keeps the facts", () => {
    expect(factCheck("Cut p95 latency by 40% by moving hot reads to Redis", "Reduced p95 latency by 40% by moving hot reads to Redis")).toEqual([]);
  });
  it("rejects invented numbers, tools and names", () => {
    const p = factCheck("Cut p95 latency by 40% by moving hot reads to Redis", "Cut latency by 60% using Redis and Kafka at Google scale");
    expect(p.join(" ")).toMatch(/60%/);
    expect(p.join(" ")).toMatch(/Kafka/);
    expect(p.join(" ")).toMatch(/Google/);
  });
});

describe("import multiple resumes → tailored resume", () => {
  it("merges two resumes of the same person without duplicates", async () => {
    const preview = await buildImportPreview(db, uid, [
      { name: "a.pdf", draft: heuristicParseResume(RESUME_A).draft },
      { name: "b.docx", draft: heuristicParseResume(RESUME_B).draft },
    ]);
    // same Acme role from both files → one role with bullets from both
    const acme = preview.experiences.filter((e) => /acme/i.test(e.company));
    expect(acme).toHaveLength(1);
    expect(acme[0].sources).toEqual(["a.pdf", "b.docx"]);
    expect(acme[0].bullets.length).toBe(5);
    expect(preview.projects.filter((p) => p.title === "Invoice OCR")).toHaveLength(1);
    expect(preview.education).toHaveLength(1);
    expect(preview.basicsFillable).toEqual(expect.arrayContaining(["phone", "linkedinUrl", "githubUrl"]));
    expect(preview.basicsFillable).not.toContain("portfolioUrl"); // the email domain is not a website
    expect(preview.basicsFillable).not.toContain("fullName"); // never overwrite what the profile has

    const res = await applyImport(db, uid, preview);
    expect(res.roles).toBe(2);
    expect(res.projects).toBe(2);
    const full = await profile.getFullProfile(db, uid);
    expect(full.experiences).toHaveLength(2);
    expect(full.profile?.phone).toContain("300");
    expect(full.skills.map((s) => s.name)).toEqual(expect.arrayContaining(["NestJS", "Redis", "Kubernetes"]));
  });

  it("re-importing the same resume adds nothing new", async () => {
    const preview = await buildImportPreview(db, uid, [{ name: "a.pdf", draft: heuristicParseResume(RESUME_A).draft }]);
    expect(preview.experiences.every((e) => e.existingId && !e.selected)).toBe(true);
    expect(preview.skills.filter((s) => s.selected)).toHaveLength(0);
    const before = await profile.getFullProfile(db, uid);
    await applyImport(db, uid, preview);
    const after = await profile.getFullProfile(db, uid);
    expect(after.experiences.map((e) => e.responsibilities.length)).toEqual(before.experiences.map((e) => e.responsibilities.length));
  });

  it("refuses to import a role without a start date", async () => {
    const preview = await buildImportPreview(db, uid, [{ name: "x.pdf", draft: { ...heuristicParseResume(RESUME_A).draft, experiences: [{ company: "Nova", title: "Engineer", location: null, startDate: null, endDate: null, current: false, bullets: ["Did things"], skills: [] }] } }]);
    await expect(applyImport(db, uid, preview)).rejects.toThrow(/start date/);
  });

  it("builds a JD-focused resume from real profile content only", async () => {
    const { job } = await jobs.createJob(db, uid, { rawText: JD, source: "paste" });
    const { id } = await resumes.createTailoredResume(db, uid, job.id, { name: "Sara", email: "sara@example.com" });
    const { content: doc } = await resumes.getResume(db, uid, id);

    // Every bullet on the resume is a verbatim profile bullet (rules mode).
    const full = await profile.getFullProfile(db, uid);
    const profileBullets = new Set([...full.experiences.flatMap((e) => [...e.responsibilities, ...e.achievements]), ...full.projects.flatMap((p) => [...p.responsibilities, ...p.features, ...p.outcomes])]);
    for (const b of [...doc.experience.items.flatMap((e) => e.bullets), ...doc.projects.items.flatMap((p) => p.bullets)]) expect(profileBullets.has(b.text)).toBe(true);

    // Most relevant evidence first: the NestJS/REST bullet leads the Acme role.
    const acme = doc.experience.items.find((e) => /acme/i.test(e.company))!;
    expect(acme.bullets[0].text).toMatch(/NestJS/);
    expect(acme.bullets[0].serves.length).toBeGreaterThan(0);

    // Job skills the user has are marked matched; Kafka (not in profile) is a gap, never put on the resume.
    const text = resumeToText(doc);
    expect(text).not.toMatch(/kafka/i);
    expect(doc.report.gaps.map((g) => g.label).join(" ")).toMatch(/Kafka/);
    expect(doc.skills.groups.flatMap((g) => g.items).filter((i) => i.matched).map((i) => i.name)).toEqual(expect.arrayContaining(["NestJS", "PostgreSQL", "Redis", "Kubernetes"]));
    expect(doc.projects.items.some((p) => p.include)).toBe(true);
    expect(doc.report.keywordsFound.length).toBeGreaterThan(0);

    // Edits create versions; restore works.
    const edited = { ...doc, summary: { ...doc.summary, text: "Edited summary." } };
    const v2 = await resumes.saveResume(db, uid, id, { content: edited });
    expect(v2.version).toBe(2);
    const v3 = await resumes.restoreVersion(db, uid, id, 1);
    expect(v3.content.summary.text).toBe(doc.summary.text);
    expect((await resumes.listVersions(db, uid, id)).map((v) => v.version)).toEqual([3, 2, 1]);

    // Exports render.
    const pdf = await renderResumePdf(doc);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    const docx = await renderResumeDocx(doc);
    expect(docx[0]).toBe(0x50);
  }, 30_000);

  it("keeps resumes private to their owner", async () => {
    const other = (await auth.registerUser(db, { name: "Eve", email: "eve@example.com", password: "Password123E" })).user.id;
    const [r] = await resumes.listResumes(db, uid);
    await expect(resumes.getResume(db, other, r.id)).rejects.toThrow(/not found/i);
  });
});
