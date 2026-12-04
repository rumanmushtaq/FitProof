import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import type { z } from "zod";
import type { Db } from "../db/client";
import * as t from "../db/schema";
import { AppError } from "@/lib/result";
import { canonicalSlug } from "@/lib/taxonomy";
import { projectSchema } from "@/lib/validation/profile";
import type { RecommendationStatus, statusChangeSchema, verifyProjectSchema } from "@/lib/validation/recommendations";
import { recommendProjects, type ProjectPlan } from "../recommendations/engine";
import { listAnalyses } from "./analysis";
import { ensureSkills, getFullProfile, saveProject } from "./profile";

/** Every skill the profile already shows: listed, used in a role, or in a finished project. */
async function profileSlugs(db: Db, userId: string) {
  const p = await getFullProfile(db, userId);
  return new Set([
    ...p.skills.map((s) => s.slug),
    ...p.experiences.flatMap((e) => e.skills.map(canonicalSlug)),
    ...p.projects.filter((x) => x.verification === "verified").flatMap((x) => x.skills.map(canonicalSlug)),
  ]);
}

/** Recommend up to three projects for the gaps in one match report. Ideas already saved for this job are skipped. */
export async function generateRecommendations(db: Db, userId: string, analysisId: string) {
  const analysis = await db.query.resumeAnalyses.findFirst({ where: and(eq(t.resumeAnalyses.id, analysisId), eq(t.resumeAnalyses.userId, userId)) });
  if (!analysis) throw new AppError("NOT_FOUND", "Match report not found.");
  const gaps = await db
    .select({ label: t.skillGaps.label, importance: t.skillGaps.importance, severity: t.skillGaps.severity, slug: t.skills.slug })
    .from(t.skillGaps)
    .leftJoin(t.skills, eq(t.skills.id, t.skillGaps.skillId))
    .where(eq(t.skillGaps.analysisId, analysisId));
  if (!gaps.length) throw new AppError("VALIDATION", "This match report has no skill gaps, so there is nothing to recommend.");

  const existing = await db
    .select({ plan: t.projectRecommendations.plan })
    .from(t.projectRecommendations)
    .where(and(eq(t.projectRecommendations.userId, userId), eq(t.projectRecommendations.jobId, analysis.jobId), isNull(t.projectRecommendations.deletedAt)));
  const seen = new Set(existing.map((r) => (r.plan as { templateId?: string }).templateId).filter(Boolean));

  const ideas = recommendProjects(gaps.map((g) => ({ ...g, severity: g.severity === "weak" ? ("weak" as const) : ("missing" as const) })), await profileSlugs(db, userId), 3 + seen.size).filter((i) => !seen.has(i.templateId)).slice(0, 3);
  if (!ideas.length) return { ids: [] as string[], skipped: seen.size };

  // Resolve skill ids outside the transaction (ensureSkills may insert catalog rows).
  const names = [...new Set(ideas.flatMap((i) => [...i.plan.gapSkills, ...i.plan.knownSkills].map((s) => s.name)))];
  const skillIds = new Map((await ensureSkills(db, names)).map((s) => [s.slug, s.id]));

  const ids = await db.transaction(async (tx) => {
    const out: string[] = [];
    // Same transaction = same now(); stagger timestamps so the best idea lists first.
    const base = Date.now();
    for (const [i, idea] of ideas.entries()) {
      const at = new Date(base - i * 1000);
      const [row] = await tx
        .insert(t.projectRecommendations)
        .values({
          userId,
          jobId: analysis.jobId,
          analysisId,
          title: idea.title,
          overview: idea.overview,
          difficulty: idea.difficulty,
          estimatedWeeks: idea.estimatedWeeks,
          plan: { ...idea.plan, templateId: idea.templateId },
          addressedRequirements: idea.addressedRequirements,
          createdAt: at,
          updatedAt: at,
        })
        .returning({ id: t.projectRecommendations.id });
      const links = [
        ...idea.plan.gapSkills.map((s) => ({ skillId: skillIds.get(s.slug), isGap: true })),
        ...idea.plan.knownSkills.map((s) => ({ skillId: skillIds.get(s.slug), isGap: false })),
      ].filter((l): l is { skillId: string; isGap: boolean } => !!l.skillId);
      if (links.length) await tx.insert(t.recommendationSkills).values(links.map((l) => ({ recommendationId: row.id, ...l }))).onConflictDoNothing();
      await tx.insert(t.projectProgress).values({ recommendationId: row.id, fromStatus: null, toStatus: "recommended" });
      out.push(row.id);
    }
    return out;
  });
  return { ids, skipped: seen.size };
}

export async function listRecommendations(db: Db, userId: string) {
  return db
    .select({
      id: t.projectRecommendations.id,
      title: t.projectRecommendations.title,
      overview: t.projectRecommendations.overview,
      difficulty: t.projectRecommendations.difficulty,
      estimatedWeeks: t.projectRecommendations.estimatedWeeks,
      status: t.projectRecommendations.status,
      addressedRequirements: t.projectRecommendations.addressedRequirements,
      jobId: t.projectRecommendations.jobId,
      jobTitle: t.jobDescriptions.title,
      company: t.jobDescriptions.company,
      updatedAt: t.projectRecommendations.updatedAt,
    })
    .from(t.projectRecommendations)
    .leftJoin(t.jobDescriptions, eq(t.jobDescriptions.id, t.projectRecommendations.jobId))
    .where(and(eq(t.projectRecommendations.userId, userId), isNull(t.projectRecommendations.deletedAt)))
    .orderBy(desc(t.projectRecommendations.updatedAt));
}

export async function getRecommendation(db: Db, userId: string, id: string) {
  const rec = await db.query.projectRecommendations.findFirst({
    where: and(eq(t.projectRecommendations.id, id), eq(t.projectRecommendations.userId, userId), isNull(t.projectRecommendations.deletedAt)),
  });
  if (!rec) throw new AppError("NOT_FOUND", "Project idea not found.");
  const [progress, job, project] = await Promise.all([
    db.select().from(t.projectProgress).where(eq(t.projectProgress.recommendationId, id)).orderBy(asc(t.projectProgress.createdAt)),
    rec.jobId ? db.query.jobDescriptions.findFirst({ where: eq(t.jobDescriptions.id, rec.jobId) }) : Promise.resolve(undefined),
    rec.projectId ? db.query.projects.findFirst({ where: eq(t.projects.id, rec.projectId) }) : Promise.resolve(undefined),
  ]);
  return { rec: { ...rec, plan: rec.plan as ProjectPlan & { templateId?: string } }, progress, job: job ?? null, project: project ?? null };
}

async function owned(db: Db, userId: string, id: string) {
  const rec = await db.query.projectRecommendations.findFirst({
    where: and(eq(t.projectRecommendations.id, id), eq(t.projectRecommendations.userId, userId), isNull(t.projectRecommendations.deletedAt)),
  });
  if (!rec) throw new AppError("NOT_FOUND", "Project idea not found.");
  return rec;
}

export async function changeStatus(db: Db, userId: string, id: string, input: z.output<typeof statusChangeSchema>) {
  const rec = await owned(db, userId, id);
  if (rec.status === "verified") throw new AppError("CONFLICT", "This project is verified and already part of your profile.");
  if (rec.status === input.status) return rec.status;
  await db.transaction(async (tx) => {
    await tx.update(t.projectRecommendations).set({ status: input.status }).where(eq(t.projectRecommendations.id, id));
    await tx.insert(t.projectProgress).values({ recommendationId: id, fromStatus: rec.status, toStatus: input.status, note: input.note || null });
  });
  return input.status as RecommendationStatus;
}

/**
 * Turn a finished recommendation into a real, verified profile project. Only
 * the user's own description, links, results and skills are saved; the
 * recommendation's plan text never becomes evidence.
 */
export async function verifyRecommendation(db: Db, userId: string, id: string, input: z.output<typeof verifyProjectSchema>) {
  const rec = await owned(db, userId, id);
  if (rec.status === "verified") throw new AppError("CONFLICT", "This project is already verified.");
  if (rec.status !== "completed") throw new AppError("VALIDATION", "Mark the project as completed before verifying it.");
  const projectId = await saveProject(
    db,
    userId,
    projectSchema.parse({
      title: rec.title,
      description: input.description,
      outcomes: input.outcomes,
      githubUrl: input.githubUrl,
      liveUrl: input.liveUrl,
      status: "completed",
      skills: input.skills,
    }),
  );
  await db.transaction(async (tx) => {
    await tx.update(t.projectRecommendations).set({ status: "verified", projectId }).where(eq(t.projectRecommendations.id, id));
    await tx.insert(t.projectProgress).values({ recommendationId: id, fromStatus: rec.status, toStatus: "verified", note: input.githubUrl });
  });
  return { projectId, jobId: rec.jobId };
}

export async function deleteRecommendation(db: Db, userId: string, id: string) {
  await owned(db, userId, id);
  await db.update(t.projectRecommendations).set({ deletedAt: new Date() }).where(and(eq(t.projectRecommendations.id, id), eq(t.projectRecommendations.userId, userId)));
}

/** Gap skills per recommendation, for list views. */
export async function gapSkillsFor(db: Db, ids: string[]) {
  const map = new Map<string, string[]>();
  if (!ids.length) return map;
  const rows = await db
    .select({ rec: t.recommendationSkills.recommendationId, name: t.skills.name })
    .from(t.recommendationSkills)
    .innerJoin(t.skills, eq(t.skills.id, t.recommendationSkills.skillId))
    .where(and(inArray(t.recommendationSkills.recommendationId, ids), eq(t.recommendationSkills.isGap, true)));
  for (const r of rows) map.set(r.rec, [...(map.get(r.rec) ?? []), r.name]);
  return map;
}

/** Latest match report per saved job, with how many skill gaps it found. */
export async function latestReportsWithGaps(db: Db, userId: string) {
  const reports = await listAnalyses(db, userId, 100);
  const latest = new Map<string, (typeof reports)[number]>();
  for (const r of reports) if (!latest.has(r.jobId)) latest.set(r.jobId, r);
  const ids = [...latest.values()].map((r) => r.id);
  const counts = new Map<string, number>();
  if (ids.length) {
    const rows = await db.select({ a: t.skillGaps.analysisId }).from(t.skillGaps).where(inArray(t.skillGaps.analysisId, ids));
    for (const r of rows) counts.set(r.a, (counts.get(r.a) ?? 0) + 1);
  }
  return [...latest.values()].map((r) => ({ ...r, gaps: counts.get(r.id) ?? 0 }));
}
