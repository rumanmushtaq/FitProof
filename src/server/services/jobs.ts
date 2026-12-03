import { and, asc, desc, eq, isNull } from "drizzle-orm";
import type { z } from "zod";
import type { Db } from "../db/client";
import * as t from "../db/schema";
import { AppError } from "@/lib/result";
import type { JdExtraction } from "@/lib/jd-schema";
import { extractJobDescription } from "../ai/workflows/jd-extraction";
import { ensureSkills } from "./profile";
import type { updateJobSchema } from "@/lib/validation/jobs";

export async function listJobs(db: Db, userId: string) {
  return db
    .select()
    .from(t.jobDescriptions)
    .where(and(eq(t.jobDescriptions.userId, userId), isNull(t.jobDescriptions.deletedAt)))
    .orderBy(desc(t.jobDescriptions.createdAt));
}

export async function getJob(db: Db, userId: string, id: string) {
  const job = await db.query.jobDescriptions.findFirst({
    where: and(eq(t.jobDescriptions.id, id), eq(t.jobDescriptions.userId, userId), isNull(t.jobDescriptions.deletedAt)),
  });
  if (!job) throw new AppError("NOT_FOUND", "Job description not found.");
  const requirements = await db
    .select({ r: t.jdRequirements, skillSlug: t.skills.slug, skillName: t.skills.name })
    .from(t.jdRequirements)
    .leftJoin(t.skills, eq(t.skills.id, t.jdRequirements.skillId))
    .where(eq(t.jdRequirements.jobId, id))
    .orderBy(asc(t.jdRequirements.position));
  return { job, requirements: requirements.map((x) => ({ ...x.r, skillSlug: x.skillSlug, skillName: x.skillName })) };
}

async function writeRequirements(db: Db, jobId: string, reqs: JdExtraction["requirements"]) {
  const skillRows = await ensureSkills(db, reqs.filter((r) => r.kind === "skill").map((r) => r.skill ?? r.text));
  const { lookupSkill, slugify } = await import("@/lib/taxonomy");
  const idBySlug = new Map(skillRows.map((s) => [s.slug, s.id]));
  await db.delete(t.jdRequirements).where(eq(t.jdRequirements.jobId, jobId));
  if (!reqs.length) return;
  await db.insert(t.jdRequirements).values(
    reqs.map((r, i) => {
      const name = r.skill ?? r.text;
      const slug = r.kind === "skill" ? (lookupSkill(name)?.slug ?? slugify(name)) : null;
      return {
        jobId,
        kind: r.kind,
        importance: r.importance,
        text: r.text,
        minYears: r.minYears ?? null,
        skillId: slug ? (idBySlug.get(slug) ?? null) : null,
        position: i,
      };
    }),
  );
}

export async function createJob(db: Db, userId: string, input: { rawText: string; title?: string; company?: string; source: "paste" | "pdf" | "docx" }) {
  const { extraction, mode, warnings } = await extractJobDescription(db, userId, input.rawText);
  const [job] = await db
    .insert(t.jobDescriptions)
    .values({
      userId,
      title: input.title || extraction.title,
      company: input.company || extraction.company,
      source: input.source,
      rawText: input.rawText,
      seniority: extraction.seniority,
      minYears: extraction.minYears,
      extractionMode: mode,
      extracted: extraction,
      extractedAt: new Date(),
    })
    .returning();
  await writeRequirements(db, job.id, extraction.requirements);
  return { job, warnings };
}

/** Re-run extraction on the saved text (e.g. after configuring an AI provider). Replaces requirements. */
export async function reextractJob(db: Db, userId: string, id: string) {
  const { job } = await getJob(db, userId, id);
  const { extraction, mode, warnings } = await extractJobDescription(db, userId, job.rawText);
  await db
    .update(t.jobDescriptions)
    .set({ seniority: extraction.seniority, minYears: extraction.minYears, extractionMode: mode, extracted: extraction, extractedAt: new Date() })
    .where(eq(t.jobDescriptions.id, id));
  await writeRequirements(db, id, extraction.requirements);
  return { warnings };
}

/** Save user edits to the extracted requirements. */
export async function updateJob(db: Db, userId: string, id: string, input: z.output<typeof updateJobSchema>) {
  await getJob(db, userId, id);
  const { requirements, ...rest } = input;
  await db.update(t.jobDescriptions).set({ ...rest, extractionMode: "manual" }).where(and(eq(t.jobDescriptions.id, id), eq(t.jobDescriptions.userId, userId)));
  await writeRequirements(db, id, requirements);
}

export async function deleteJob(db: Db, userId: string, id: string) {
  await getJob(db, userId, id);
  await db.update(t.jobDescriptions).set({ deletedAt: new Date() }).where(and(eq(t.jobDescriptions.id, id), eq(t.jobDescriptions.userId, userId)));
}
