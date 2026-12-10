/**
 * Deterministic resume tailoring.
 *
 * Builds a ResumeDocument for one job using ONLY the user's profile: it
 * selects and orders roles, bullets, projects and skills by how much
 * evidence they give for the job's requirements. Nothing is invented.
 * Requirements the profile can't support are reported as gaps and never
 * written onto the resume.
 */
import { canonicalSlug, findSkillsInText, lookupSkill, type SkillCategory } from "@/lib/taxonomy";
import { SECTION_KEYS, type ResumeBullet, type ResumeDocument } from "@/lib/resume/schema";
import { resumeToText, SKILL_GROUPS as GROUPS } from "@/lib/resume/text";
import { contentTokens, DEFAULT_WEIGHTS, scoreMatch, totalExperienceYears, type Requirement } from "../matching/engine";
import type { FullProfile } from "../services/profile";
import { toEvidence } from "../services/analysis";

export const TAILOR_VERSION = "tailor@1.1.0";

export interface TailorJob {
  id: string;
  title: string;
  company: string | null;
  keywords: string[];
  requirements: { kind: Requirement["kind"]; importance: Requirement["importance"]; text: string; skillSlug: string | null; skillName: string | null; minYears: number | null }[];
}

interface Ctx {
  reqs: { text: string; kind: Requirement["kind"]; weight: number; slug: string | null; tokens: Set<string> }[];
  skillSlugs: Set<string>;
  keywordTokens: Set<string>;
}

function buildCtx(job: TailorJob): Ctx {
  const reqs = job.requirements.map((r) => ({
    text: r.text,
    kind: r.kind,
    weight: r.importance === "required" ? 2 : 1,
    slug: r.kind === "skill" ? (r.skillSlug ?? canonicalSlug(r.skillName ?? r.text)) : null,
    tokens: contentTokens(r.text),
  }));
  const skillSlugs = new Set(reqs.map((r) => r.slug).filter((s): s is string => !!s));
  for (const k of job.keywords) {
    const s = lookupSkill(k);
    if (s) skillSlugs.add(s.slug);
  }
  return { reqs, skillSlugs, keywordTokens: contentTokens(job.keywords.join(" ")) };
}

/** Relevance of a piece of text to the job, and which requirements it evidences. */
export function relevance(text: string, ctx: Ctx, extraSlugs: string[] = []): { score: number; serves: string[] } {
  const slugs = new Set([...findSkillsInText(text).map((s) => s.slug), ...extraSlugs]);
  const toks = contentTokens(text);
  let score = 0;
  const serves: string[] = [];
  for (const r of ctx.reqs) {
    if (r.slug) {
      if (slugs.has(r.slug)) {
        score += 3 * r.weight;
        serves.push(r.text);
      }
      continue;
    }
    if (r.kind !== "responsibility" && r.kind !== "experience") continue;
    let shared = 0;
    for (const t of r.tokens) if (toks.has(t)) shared++;
    if (shared >= 2 && shared / Math.max(1, r.tokens.size) >= 0.25) {
      score += (r.weight * Math.min(shared, 4)) / 2;
      serves.push(r.text);
    }
  }
  for (const k of ctx.keywordTokens) if (toks.has(k)) score += 0.25;
  return { score: Math.round(score * 100) / 100, serves };
}

const fmt = (d: string | null | undefined) => (d ? d.slice(0, 7) : "");

function rankBullets(texts: string[], ctx: Ctx, cap: number, prefix: string): ResumeBullet[] {
  const scored = texts
    .map((text, i) => ({ text, i, ...relevance(text, ctx) }))
    .sort((a, b) => b.score - a.score || a.i - b.i);
  return scored.map((b, rank) => ({
    id: `${prefix}-b${b.i}`,
    text: b.text,
    original: b.text,
    include: rank < cap,
    serves: b.serves,
    flags: [],
  }));
}

export function tailorResume(
  p: FullProfile,
  job: TailorJob,
  opts: { accountName: string; accountEmail: string; template?: ResumeDocument["template"]; now?: Date },
): ResumeDocument {
  const ctx = buildCtx(job);
  const now = opts.now ?? new Date();

  /* experience: keep chronology, rank bullets inside each role */
  const experience = p.experiences.map((e, idx) => {
    const bullets = rankBullets([...e.achievements, ...e.responsibilities], ctx, idx < 2 ? 6 : 4, `exp${idx}`);
    const roleRel = relevance([e.title, ...e.responsibilities, ...e.achievements].join("\n"), ctx, e.skills.map(canonicalSlug));
    return {
      id: `exp${idx}`,
      sourceId: e.id,
      title: e.title,
      company: e.company,
      location: e.location ?? "",
      startDate: fmt(e.startDate),
      endDate: fmt(e.endDate),
      include: idx < 4 || roleRel.score > 0,
      relevance: roleRel.score,
      skills: e.skills,
      bullets,
    };
  });

  /* projects: only finished work; most relevant first. Bullets already under a role are not repeated. */
  const roleBullets = new Set(p.experiences.flatMap((e) => [...e.achievements, ...e.responsibilities]).map((b) => b.trim().toLowerCase()));
  const projects = p.projects
    .filter((x) => x.status === "completed" && x.verification === "verified")
    .map((x, idx) => {
      const texts = [...x.responsibilities, ...x.features, ...x.outcomes].filter((b) => !roleBullets.has(b.trim().toLowerCase()));
      const rel = relevance([x.title, x.description, x.problem ?? "", x.architecture ?? "", ...texts].join("\n"), ctx, x.skills.map(canonicalSlug));
      return {
        id: `proj${idx}`,
        sourceId: x.id,
        title: x.title,
        description: x.description,
        link: x.liveUrl ?? x.githubUrl ?? "",
        include: false,
        relevance: rel.score,
        skills: x.skills,
        serves: rel.serves,
        bullets: rankBullets(texts, ctx, 3, `proj${idx}`),
      };
    })
    .sort((a, b) => b.relevance - a.relevance);
  const relevantProjects = projects.filter((x) => x.relevance > 0);
  (relevantProjects.length ? relevantProjects.slice(0, 3) : projects.slice(0, 2)).forEach((x) => (x.include = true));

  /* skills: everything the user has, grouped; job-relevant first */
  const all = new Map<string, { name: string; slug: string; category: SkillCategory; proficiency: number }>();
  for (const s of p.skills) all.set(s.slug, { name: s.name, slug: s.slug, category: (s.category as SkillCategory) ?? "other", proficiency: s.proficiency });
  for (const name of [...p.experiences.flatMap((e) => e.skills), ...p.projects.filter((x) => x.status === "completed").flatMap((x) => x.skills)]) {
    const slug = canonicalSlug(name);
    if (!all.has(slug)) all.set(slug, { name, slug, category: lookupSkill(name)?.category ?? "other", proficiency: 3 });
  }
  // A job skill named in a bullet or project text is proven even when it is missing from the skills list.
  const proofText = [...p.experiences.flatMap((e) => [...e.achievements, ...e.responsibilities]), ...p.projects.flatMap((x) => [x.description, ...x.responsibilities, ...x.features, ...x.outcomes])].join("\n");
  for (const s of findSkillsInText(proofText)) if (ctx.skillSlugs.has(s.slug) && !all.has(s.slug)) all.set(s.slug, { name: s.name, slug: s.slug, category: s.category, proficiency: 3 });
  let extras = 0;
  const ordered = [...all.values()].sort((a, b) => Number(ctx.skillSlugs.has(b.slug)) - Number(ctx.skillSlugs.has(a.slug)) || b.proficiency - a.proficiency);
  const picked = new Map(
    ordered.map((s) => {
      const matched = ctx.skillSlugs.has(s.slug);
      const include = matched || (s.category !== "soft" && extras++ < 12);
      return [s.slug, { name: s.name, slug: s.slug, matched, include }];
    }),
  );
  const groups = GROUPS.map((g) => ({
    label: g.label,
    items: ordered.filter((s) => g.cats.includes(s.category)).map((s) => picked.get(s.slug)!),
  })).filter((g) => g.items.length);

  /* summary: the user's own words; composed from facts only if they have none */
  const headline = p.profile?.currentTitle ?? p.experiences[0]?.title ?? "";
  const years = Math.floor(totalExperienceYears(p.experiences.map((e) => ({ id: e.id, title: e.title, company: e.company, startDate: e.startDate, endDate: e.endDate, skillSlugs: [], text: "" })), now));
  const matchedNames = ordered.filter((s) => ctx.skillSlugs.has(s.slug)).slice(0, 5).map((s) => s.name);
  const composed = headline
    ? `${headline}${years >= 1 ? ` with ${years}+ years of experience` : ""}${matchedNames.length ? ` working with ${matchedNames.join(", ")}` : ""}.`
    : "";
  const summaryText = p.profile?.summary?.trim() || composed;

  const links = [
    p.profile?.linkedinUrl && { label: "LinkedIn", url: p.profile.linkedinUrl },
    p.profile?.githubUrl && { label: "GitHub", url: p.profile.githubUrl },
    p.profile?.portfolioUrl && { label: "Portfolio", url: p.profile.portfolioUrl },
  ].filter((l): l is { label: string; url: string } => !!l);

  const doc: ResumeDocument = {
    schemaVersion: 1,
    template: opts.template ?? "professional",
    basics: {
      name: p.profile?.fullName ?? opts.accountName,
      headline,
      email: p.profile?.professionalEmail ?? opts.accountEmail,
      phone: p.profile?.phone ?? "",
      location: p.profile?.location ?? "",
      links,
    },
    summary: { text: summaryText, original: summaryText, include: !!summaryText, flags: [] },
    skills: { include: groups.length > 0, groups },
    experience: { include: experience.length > 0, items: experience },
    projects: { include: projects.length > 0, items: projects },
    education: {
      include: p.education.length > 0,
      items: p.education.map((e, i) => ({
        id: `edu${i}`,
        institution: e.institution,
        degree: e.degree,
        field: e.field ?? "",
        startDate: fmt(e.startDate),
        endDate: fmt(e.endDate),
        grade: e.grade ?? "",
        include: true,
      })),
    },
    certifications: {
      include: p.certifications.length > 0,
      items: p.certifications.map((c, i) => ({ id: `cert${i}`, name: c.name, issuer: c.issuer, issueDate: fmt(c.issueDate), include: true })),
    },
    order: experience.length ? [...SECTION_KEYS] : ["summary", "skills", "projects", "experience", "education", "certifications"],
    target: { jobId: job.id, jobTitle: job.title.slice(0, 200), company: (job.company ?? "").slice(0, 200) },
    report: { generatedAt: now.toISOString(), mode: "rules", keywordsFound: [], keywordsMissing: [], gaps: [], aiFlags: 0 },
  };
  return withReport(doc, p, job, now);
}

/** Recompute keyword coverage (from the resume text) and gaps (from the profile). */
export function withReport(doc: ResumeDocument, p: FullProfile, job: TailorJob, now = new Date()): ResumeDocument {
  const reqs: Requirement[] = job.requirements.map((r) => ({
    kind: r.kind,
    importance: r.importance,
    text: r.text,
    skillSlug: r.kind === "skill" ? (r.skillSlug ?? canonicalSlug(r.skillName ?? r.text)) : null,
    minYears: r.minYears,
  }));
  const report = scoreMatch(reqs, toEvidence(p, resumeToText(doc)), DEFAULT_WEIGHTS, { now, keywords: job.keywords });
  const aiFlags = [doc.summary, ...doc.experience.items.flatMap((e) => e.bullets), ...doc.projects.items.flatMap((x) => x.bullets)].filter((b) => b.flags.length).length;
  return {
    ...doc,
    report: {
      ...doc.report,
      keywordsFound: report.keywordCoverage.found.slice(0, 100),
      keywordsMissing: report.keywordCoverage.missing.slice(0, 100),
      gaps: report.gaps.filter((g) => g.severity === "missing").map((g) => ({ label: g.label.slice(0, 300), importance: g.importance })).slice(0, 80),
      aiFlags,
    },
  };
}
