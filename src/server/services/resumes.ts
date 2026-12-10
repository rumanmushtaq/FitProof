import { and, desc, eq, isNull, max } from "drizzle-orm";
import type { Db } from "../db/client";
import * as t from "../db/schema";
import { AppError } from "@/lib/result";
import { resumeDocumentSchema, type ResumeDocument } from "@/lib/resume/schema";
import type { JdExtraction } from "@/lib/jd-schema";
import { aiAvailable } from "../ai/provider";
import { tailorResume, withReport, type TailorJob } from "../resume/tailor";
import { getFullProfile } from "./profile";
import { getJob } from "./jobs";
import { canonicalSlug, findSkillsInText } from "@/lib/taxonomy";

export async function jobForTailoring(db: Db, userId: string, jobId: string): Promise<TailorJob> {
  const { job, requirements } = await getJob(db, userId, jobId);
  const keywords = ((job.extracted as JdExtraction | null)?.keywords ?? []).slice(0, 60);
  return {
    id: job.id,
    title: job.title,
    company: job.company,
    keywords,
    requirements: requirements.map((r) => ({ kind: r.kind, importance: r.importance, text: r.text, skillSlug: r.skillSlug, skillName: r.skillName, minYears: r.minYears })),
  };
}

/**
 * Generate a resume for one job from the user's profile. Selection and
 * ordering are deterministic (tailor.ts); when an AI provider is configured,
 * bullets are reworded through the fact gate. Saved as version 1.
 */
export async function createTailoredResume(db: Db, userId: string, jobId: string, account: { name: string; email: string }) {
  const job = await jobForTailoring(db, userId, jobId);
  if (!job.requirements.length) throw new AppError("VALIDATION", "This job has no requirements yet. Add or extract them first.");
  const profile = await getFullProfile(db, userId);
  if (!profile.experiences.length && !profile.projects.length) {
    throw new AppError("VALIDATION", "Your profile has no roles or projects yet. Import your resumes or add them first.");
  }

  let doc = tailorResume(profile, job, { accountName: account.name, accountEmail: account.email });
  const notes: string[] = [];
  if (aiAvailable("resume_rewrite")) {
    try {
      const { aiRewrite, rewriteFacts } = await import("../resume/rewrite");
      doc = withReport(await aiRewrite(db, userId, doc, job, rewriteFacts(profile)), profile, job);
    } catch {
      notes.push("AI wording was skipped because the provider didn't respond; the resume uses your original bullets.");
    }
  }

  const name = [job.title, job.company].filter(Boolean).join(" – ").slice(0, 160) || "Tailored resume";
  const [row] = await db
    .insert(t.resumes)
    .values({ userId, name, template: doc.template, targetTitle: job.title, jobId: job.id, content: doc, currentVersion: 1 })
    .returning({ id: t.resumes.id });
  await db.insert(t.resumeVersions).values({ resumeId: row.id, version: 1, content: doc, note: doc.report.mode === "ai" ? "Generated (AI wording, fact-checked)" : "Generated from your profile" });
  return { id: row.id, notes };
}

/**
 * The skills a job asks for, each marked with whether the profile shows it
 * anywhere: the skills list, a role's or project's tech, or a bullet's text.
 */
export async function jobSkillsFor(db: Db, userId: string, jobId: string) {
  const [job, p] = await Promise.all([jobForTailoring(db, userId, jobId), getFullProfile(db, userId)]);
  const proof = [...p.experiences.flatMap((e) => [...e.achievements, ...e.responsibilities]), ...p.projects.flatMap((x) => [x.description, ...x.responsibilities, ...x.features, ...x.outcomes])].join("\n");
  const have = new Set([
    ...p.skills.map((s) => s.slug),
    ...[...p.experiences.flatMap((e) => e.skills), ...p.projects.flatMap((x) => x.skills)].map(canonicalSlug),
    ...findSkillsInText(proof).map((s) => s.slug),
  ]);
  const seen = new Set<string>();
  return job.requirements.flatMap((r) => {
    if (r.kind !== "skill") return [];
    const name = r.skillName ?? r.text;
    const slug = r.skillSlug ?? canonicalSlug(name);
    if (seen.has(slug)) return [];
    seen.add(slug);
    return [{ name, slug, importance: r.importance, inProfile: have.has(slug) }];
  });
}

/** The newest resume already made for a job, so a second click opens it instead of making another. */
export async function latestResumeForJob(db: Db, userId: string, jobId: string): Promise<string | null> {
  const row = await db.query.resumes.findFirst({
    columns: { id: true },
    where: and(eq(t.resumes.userId, userId), eq(t.resumes.jobId, jobId), isNull(t.resumes.deletedAt)),
    orderBy: [desc(t.resumes.createdAt)],
  });
  return row?.id ?? null;
}

export async function listResumes(db: Db, userId: string) {
  return db
    .select({
      id: t.resumes.id,
      name: t.resumes.name,
      template: t.resumes.template,
      jobId: t.resumes.jobId,
      targetTitle: t.resumes.targetTitle,
      currentVersion: t.resumes.currentVersion,
      content: t.resumes.content,
      updatedAt: t.resumes.updatedAt,
      createdAt: t.resumes.createdAt,
    })
    .from(t.resumes)
    .where(and(eq(t.resumes.userId, userId), isNull(t.resumes.deletedAt)))
    .orderBy(desc(t.resumes.updatedAt));
}

export async function getResume(db: Db, userId: string, id: string) {
  const row = await db.query.resumes.findFirst({ where: and(eq(t.resumes.id, id), eq(t.resumes.userId, userId), isNull(t.resumes.deletedAt)) });
  if (!row) throw new AppError("NOT_FOUND", "Resume not found.");
  const parsed = resumeDocumentSchema.safeParse(row.content);
  if (!parsed.success) throw new AppError("INTERNAL", "This resume's content is in an unsupported format.");
  return { ...row, content: parsed.data };
}

export async function listVersions(db: Db, userId: string, id: string) {
  await getResume(db, userId, id);
  return db
    .select({ version: t.resumeVersions.version, note: t.resumeVersions.note, createdAt: t.resumeVersions.createdAt })
    .from(t.resumeVersions)
    .where(eq(t.resumeVersions.resumeId, id))
    .orderBy(desc(t.resumeVersions.version));
}

/** Save edits as a new version. The coverage report is recomputed server-side. */
export async function saveResume(db: Db, userId: string, id: string, input: { name?: string; content: ResumeDocument; note?: string }) {
  const current = await getResume(db, userId, id);
  let content = input.content;
  if (current.jobId) {
    try {
      const job = await jobForTailoring(db, userId, current.jobId);
      content = withReport(content, await getFullProfile(db, userId), job);
    } catch {
      // job deleted: keep the last report
    }
  }
  const [{ v }] = await db.select({ v: max(t.resumeVersions.version) }).from(t.resumeVersions).where(eq(t.resumeVersions.resumeId, id));
  const version = (v ?? 0) + 1;
  await db.insert(t.resumeVersions).values({ resumeId: id, version, content, note: input.note?.slice(0, 200) ?? "Edited" });
  await db
    .update(t.resumes)
    .set({ content, currentVersion: version, template: content.template, ...(input.name ? { name: input.name.slice(0, 160) } : {}) })
    .where(and(eq(t.resumes.id, id), eq(t.resumes.userId, userId)));
  return { version, content };
}

export async function restoreVersion(db: Db, userId: string, id: string, version: number) {
  await getResume(db, userId, id);
  const v = await db.query.resumeVersions.findFirst({ where: and(eq(t.resumeVersions.resumeId, id), eq(t.resumeVersions.version, version)) });
  if (!v) throw new AppError("NOT_FOUND", "Version not found.");
  const parsed = resumeDocumentSchema.safeParse(v.content);
  if (!parsed.success) throw new AppError("INTERNAL", "That version is in an unsupported format.");
  return saveResume(db, userId, id, { content: parsed.data, note: `Restored version ${version}` });
}

export async function deleteResume(db: Db, userId: string, id: string) {
  await getResume(db, userId, id);
  await db.update(t.resumes).set({ deletedAt: new Date() }).where(and(eq(t.resumes.id, id), eq(t.resumes.userId, userId)));
}
