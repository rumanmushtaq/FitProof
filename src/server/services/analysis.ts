import { and, desc, eq, isNull } from "drizzle-orm";
import type { Db } from "../db/client";
import * as t from "../db/schema";
import { AppError } from "@/lib/result";
import { canonicalSlug } from "@/lib/taxonomy";
import { DEFAULT_WEIGHTS, scoreMatch, type ProfileEvidence, type Requirement, type Weights } from "../matching/engine";
import { getFullProfile, type FullProfile } from "./profile";
import { getJob } from "./jobs";

export function toEvidence(p: FullProfile, resumeText?: string): ProfileEvidence {
  return {
    skills: p.skills.map((s) => ({ slug: s.slug, name: s.name, proficiency: s.proficiency, years: s.years })),
    experiences: p.experiences.map((e) => ({
      id: e.id,
      title: e.title,
      company: e.company,
      startDate: e.startDate,
      endDate: e.endDate,
      skillSlugs: e.skills.map(canonicalSlug),
      text: [...e.responsibilities, ...e.achievements].join(" \n "),
    })),
    projects: p.projects.map((x) => ({
      id: x.id,
      title: x.title,
      verified: x.verification === "verified",
      status: x.status,
      skillSlugs: x.skills.map(canonicalSlug),
      text: [x.description, x.problem ?? "", ...x.features, ...x.responsibilities, ...x.outcomes].join(" \n "),
    })),
    education: p.education.map((e) => ({ id: e.id, degree: e.degree, field: e.field, institution: e.institution })),
    certifications: p.certifications.map((c) => ({ id: c.id, name: c.name, issuer: c.issuer })),
    resumeText,
  };
}

export async function runAnalysis(db: Db, userId: string, jobId: string, opts: { resumeId?: string | null; weights?: Weights } = {}) {
  const { job, requirements } = await getJob(db, userId, jobId);
  if (!requirements.length) throw new AppError("VALIDATION", "This job has no requirements yet. Add or extract them first.");

  let resumeText: string | undefined;
  if (opts.resumeId) {
    const resume = await db.query.resumes.findFirst({ where: and(eq(t.resumes.id, opts.resumeId), eq(t.resumes.userId, userId)) });
    if (!resume) throw new AppError("NOT_FOUND", "Resume not found.");
    resumeText = JSON.stringify(resume.content);
  }

  const profile = await getFullProfile(db, userId);
  const reqs: Requirement[] = requirements.map((r) => ({
    id: r.id,
    kind: r.kind,
    importance: r.importance,
    text: r.text,
    skillSlug: r.skillSlug,
    minYears: r.minYears,
  }));
  const extracted = job.extracted as { keywords?: string[] } | null;
  const report = scoreMatch(reqs, toEvidence(profile, resumeText), opts.weights ?? DEFAULT_WEIGHTS, { keywords: extracted?.keywords ?? [] });

  return db.transaction(async (tx) => {
    const [analysis] = await tx
      .insert(t.resumeAnalyses)
      .values({
        userId,
        jobId,
        resumeId: opts.resumeId ?? null,
        engineVersion: report.engineVersion,
        weights: report.weights,
        overallScore: report.overall,
        components: report.components,
        keywordCoverage: report.keywordCoverage.score,
        keywordDetails: { found: report.keywordCoverage.found, missing: report.keywordCoverage.missing },
      })
      .returning();
    await tx.insert(t.matchResults).values(
      report.results.map((r) => ({
        analysisId: analysis.id,
        requirementId: r.requirement.id ?? null,
        requirementText: r.requirement.text,
        kind: r.requirement.kind,
        importance: r.requirement.importance,
        status: r.status,
        credit: r.credit,
        evidence: r.evidence,
        explanation: r.explanation,
      })),
    );
    if (report.gaps.length) {
      const skillIdBySlug = new Map(requirements.filter((r) => r.skillSlug).map((r) => [r.skillSlug!, r.skillId]));
      await tx.insert(t.skillGaps).values(
        report.gaps.map((g) => ({
          analysisId: analysis.id,
          userId,
          skillId: g.skillSlug ? (skillIdBySlug.get(g.skillSlug) ?? null) : null,
          label: g.label,
          severity: g.severity,
          importance: g.importance,
        })),
      );
    }
    return { analysis, report };
  });
}

export async function getAnalysis(db: Db, userId: string, id: string) {
  const analysis = await db.query.resumeAnalyses.findFirst({ where: and(eq(t.resumeAnalyses.id, id), eq(t.resumeAnalyses.userId, userId)) });
  if (!analysis) throw new AppError("NOT_FOUND", "Analysis not found.");
  const [results, gaps, job] = await Promise.all([
    db.select().from(t.matchResults).where(eq(t.matchResults.analysisId, id)),
    db.select().from(t.skillGaps).where(eq(t.skillGaps.analysisId, id)),
    db.query.jobDescriptions.findFirst({ where: eq(t.jobDescriptions.id, analysis.jobId) }),
  ]);
  const history = await db
    .select({ id: t.resumeAnalyses.id, overallScore: t.resumeAnalyses.overallScore, createdAt: t.resumeAnalyses.createdAt })
    .from(t.resumeAnalyses)
    .where(and(eq(t.resumeAnalyses.userId, userId), eq(t.resumeAnalyses.jobId, analysis.jobId)))
    .orderBy(desc(t.resumeAnalyses.createdAt))
    .limit(20);
  return { analysis, results, gaps, job: job!, history: history.reverse() };
}

export async function listAnalyses(db: Db, userId: string, limit = 50) {
  return db
    .select({
      id: t.resumeAnalyses.id,
      jobId: t.resumeAnalyses.jobId,
      jobTitle: t.jobDescriptions.title,
      company: t.jobDescriptions.company,
      overallScore: t.resumeAnalyses.overallScore,
      keywordCoverage: t.resumeAnalyses.keywordCoverage,
      createdAt: t.resumeAnalyses.createdAt,
    })
    .from(t.resumeAnalyses)
    .innerJoin(t.jobDescriptions, eq(t.jobDescriptions.id, t.resumeAnalyses.jobId))
    .where(and(eq(t.resumeAnalyses.userId, userId), isNull(t.jobDescriptions.deletedAt)))
    .orderBy(desc(t.resumeAnalyses.createdAt))
    .limit(limit);
}

export { DEFAULT_WEIGHTS };
