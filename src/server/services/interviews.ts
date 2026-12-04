import { and, asc, count, eq, isNull, sql } from "drizzle-orm";
import type { z } from "zod";
import type { Db } from "../db/client";
import * as t from "../db/schema";
import { AppError } from "@/lib/result";
import type { interviewNotesSchema } from "@/lib/validation/interviews";
import { generateInterviewQuestions } from "../interview/generate";
import { DEFAULT_WEIGHTS, scoreMatch, type Requirement } from "../matching/engine";
import { toEvidence } from "./analysis";
import { getJob } from "./jobs";
import { getFullProfile } from "./profile";

/**
 * Build (or rebuild) the practice set for one job from its requirements and
 * the current profile. Notes and "practiced" marks survive a rebuild when the
 * same question comes back.
 */
export async function generateInterviewSet(db: Db, userId: string, jobId: string) {
  const { job, requirements } = await getJob(db, userId, jobId);
  if (!requirements.length) throw new AppError("VALIDATION", "This job has no requirements yet. Add or extract them first.");
  const profile = await getFullProfile(db, userId);
  const reqs: Requirement[] = requirements.map((r) => ({ id: r.id, kind: r.kind, importance: r.importance, text: r.text, skillSlug: r.skillSlug, minYears: r.minYears }));
  const report = scoreMatch(reqs, toEvidence(profile), DEFAULT_WEIGHTS);
  const questions = generateInterviewQuestions({ title: job.title, company: job.company, seniority: job.seniority }, report.results, profile);

  const prev = await db
    .select({ question: t.interviewQuestions.question, notes: t.interviewQuestions.notes, practiced: t.interviewQuestions.practiced })
    .from(t.interviewQuestions)
    .where(and(eq(t.interviewQuestions.userId, userId), eq(t.interviewQuestions.jobId, jobId)));
  const kept = new Map(prev.map((p) => [p.question, p]));

  await db.transaction(async (tx) => {
    await tx.delete(t.interviewQuestions).where(and(eq(t.interviewQuestions.userId, userId), eq(t.interviewQuestions.jobId, jobId)));
    await tx.insert(t.interviewQuestions).values(
      questions.map((q, i) => ({
        userId,
        jobId,
        category: q.category,
        question: q.question,
        groundedIn: q.groundedIn,
        talkingPoints: q.talkingPoints,
        notes: kept.get(q.question)?.notes ?? null,
        practiced: kept.get(q.question)?.practiced ?? false,
        position: i,
      })),
    );
  });
  return { count: questions.length, keptNotes: questions.filter((q) => kept.get(q.question)?.notes).length };
}

/** Saved jobs with their practice progress (0 questions = no set yet). */
export async function listInterviewSets(db: Db, userId: string) {
  const jobs = await db
    .select({ id: t.jobDescriptions.id, title: t.jobDescriptions.title, company: t.jobDescriptions.company, createdAt: t.jobDescriptions.createdAt })
    .from(t.jobDescriptions)
    .where(and(eq(t.jobDescriptions.userId, userId), isNull(t.jobDescriptions.deletedAt)))
    .orderBy(sql`${t.jobDescriptions.createdAt} desc`);
  const stats = await db
    .select({
      jobId: t.interviewQuestions.jobId,
      total: count(),
      practiced: sql<number>`count(*) filter (where ${t.interviewQuestions.practiced})`.mapWith(Number),
    })
    .from(t.interviewQuestions)
    .where(eq(t.interviewQuestions.userId, userId))
    .groupBy(t.interviewQuestions.jobId);
  const byJob = new Map(stats.map((s) => [s.jobId, s]));
  return jobs.map((j) => ({ ...j, total: byJob.get(j.id)?.total ?? 0, practiced: byJob.get(j.id)?.practiced ?? 0 }));
}

export async function getInterviewSet(db: Db, userId: string, jobId: string) {
  const { job } = await getJob(db, userId, jobId);
  const questions = await db
    .select()
    .from(t.interviewQuestions)
    .where(and(eq(t.interviewQuestions.userId, userId), eq(t.interviewQuestions.jobId, jobId)))
    .orderBy(asc(t.interviewQuestions.position));
  return { job, questions };
}

export async function saveInterviewNotes(db: Db, userId: string, id: string, input: z.output<typeof interviewNotesSchema>) {
  const [row] = await db
    .update(t.interviewQuestions)
    .set({ notes: input.notes || null, practiced: input.practiced })
    .where(and(eq(t.interviewQuestions.id, id), eq(t.interviewQuestions.userId, userId)))
    .returning({ jobId: t.interviewQuestions.jobId });
  if (!row) throw new AppError("NOT_FOUND", "Question not found.");
  return row;
}
