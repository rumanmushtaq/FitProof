/**
 * Deterministic, explainable job-match scoring engine.
 *
 * The LLM never produces a score. Every requirement gets a status and an
 * evidence list drawn from the user's verified profile; component scores are
 * importance-weighted averages of per-requirement credit; the overall score is
 * a configurable weighted sum of components.
 */

import { canonicalSlug, findSkillsInText } from "@/lib/taxonomy";

export const ENGINE_VERSION = "match-engine@1.1.0";

export type RequirementKind = "skill" | "experience" | "education" | "certification" | "responsibility";
export type Importance = "required" | "preferred";
export type MatchStatus =
  | "demonstrated_employment"
  | "demonstrated_project"
  | "listed_only"
  | "needs_verification"
  | "missing";

export interface Requirement {
  id?: string;
  kind: RequirementKind;
  importance: Importance;
  text: string;
  skillSlug?: string | null;
  minYears?: number | null;
}

export interface ProfileSkill {
  slug: string;
  name: string;
  proficiency: number; // 1..5
  years?: number | null;
}
export interface ProfileExperience {
  id: string;
  title: string;
  company: string;
  startDate: string; // ISO date
  endDate?: string | null; // null = current
  skillSlugs: string[];
  text: string; // responsibilities + achievements concatenated
}
export interface ProfileProject {
  id: string;
  title: string;
  verified: boolean;
  status: "planned" | "in_progress" | "completed" | "archived";
  skillSlugs: string[];
  text: string;
}
export interface ProfileEducation {
  id: string;
  degree: string;
  field?: string | null;
  institution: string;
}
export interface ProfileCertification {
  id: string;
  name: string;
  issuer: string;
}
export interface ProfileEvidence {
  skills: ProfileSkill[];
  experiences: ProfileExperience[];
  projects: ProfileProject[];
  education: ProfileEducation[];
  certifications: ProfileCertification[];
  /** Plain text of the selected resume, used for keyword coverage. Falls back to profile text. */
  resumeText?: string;
}

export interface Weights {
  technical: number;
  experience: number;
  projects: number;
  responsibilities: number;
  education: number;
}
export const DEFAULT_WEIGHTS: Weights = {
  technical: 35,
  experience: 25,
  projects: 20,
  responsibilities: 10,
  education: 10,
};

export interface Evidence {
  source: "employment" | "project" | "skill_list" | "education" | "certification" | "profile";
  sourceId?: string;
  label: string;
  years?: number;
}

export interface RequirementResult {
  requirement: Requirement;
  status: MatchStatus;
  credit: number; // 0..1
  evidence: Evidence[];
  explanation: string;
}

export interface ComponentScore {
  score: number; // 0..100
  /** false when the JD has no requirements in this component; its weight is redistributed. */
  applicable: boolean;
  matched: number;
  total: number;
}

export interface MatchReport {
  engineVersion: string;
  weights: Weights;
  overall: number; // 0..100, one decimal
  components: Record<keyof Weights, ComponentScore>;
  keywordCoverage: { score: number; found: string[]; missing: string[] };
  results: RequirementResult[];
  gaps: { label: string; skillSlug?: string | null; severity: "missing" | "weak"; importance: Importance }[];
}

/* ----------------------------------------------------------------- helpers */

const CREDIT: Record<MatchStatus, number> = {
  demonstrated_employment: 1,
  demonstrated_project: 0.85,
  listed_only: 0.5,
  needs_verification: 0.3,
  missing: 0,
};
const IMPORTANCE_WEIGHT: Record<Importance, number> = { required: 2, preferred: 1 };

export function yearsBetween(start: string, end: string | null | undefined, now = new Date()): number {
  const s = new Date(start);
  const e = end ? new Date(end) : now;
  const ms = e.getTime() - s.getTime();
  return Math.max(0, ms / (365.25 * 24 * 3600 * 1000));
}

/** Total professional years, merging overlapping employment periods. */
export function totalExperienceYears(exps: ProfileExperience[], now = new Date()): number {
  const ranges = exps
    .map((e) => [new Date(e.startDate).getTime(), (e.endDate ? new Date(e.endDate) : now).getTime()] as const)
    .filter(([a, b]) => b > a)
    .sort((a, b) => a[0] - b[0]);
  let total = 0;
  let cur: [number, number] | null = null;
  for (const [a, b] of ranges) {
    if (!cur || a > cur[1]) {
      if (cur) total += cur[1] - cur[0];
      cur = [a, b];
    } else cur[1] = Math.max(cur[1], b);
  }
  if (cur) total += cur[1] - cur[0];
  return total / (365.25 * 24 * 3600 * 1000);
}

const STOP = new Set(
  "a an and are as at be by for from has have in into is it of on or our the to we will with you your able ability work working team using use strong experience years year plus etc including within across ensure".split(
    " ",
  ),
);
function stem(w: string) {
  return w.replace(/(ing|ed|es|s|ment|ion)$/i, "");
}
export function contentTokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9+#.]+/)
      .filter((w) => w.length > 2 && !STOP.has(w))
      .map(stem),
  );
}
/** Fraction of requirement tokens covered by the candidate text. */
function coverage(req: Set<string>, cand: Set<string>) {
  if (req.size === 0) return 0;
  let hit = 0;
  for (const t of req) if (cand.has(t)) hit++;
  return hit / req.size;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/* ------------------------------------------------------ per-kind matchers */

function matchSkill(req: Requirement, p: ProfileEvidence, now: Date): RequirementResult {
  const slug = req.skillSlug;
  const label = req.text;
  if (!slug) {
    return {
      requirement: req,
      status: "needs_verification",
      credit: CREDIT.needs_verification,
      evidence: [],
      explanation: `"${label}" could not be mapped to a known skill; review it manually.`,
    };
  }
  const evidence: Evidence[] = [];
  const empl = p.experiences.filter((e) => e.skillSlugs.includes(slug));
  let emplYears = 0;
  for (const e of empl) {
    const y = yearsBetween(e.startDate, e.endDate, now);
    emplYears += y;
    evidence.push({ source: "employment", sourceId: e.id, label: `${e.title} at ${e.company}`, years: round1(y) });
  }
  const verifiedProjects = p.projects.filter((pr) => pr.skillSlugs.includes(slug) && pr.verified && pr.status === "completed");
  for (const pr of verifiedProjects) evidence.push({ source: "project", sourceId: pr.id, label: pr.title });
  const unverifiedProjects = p.projects.filter(
    (pr) => pr.skillSlugs.includes(slug) && !(pr.verified && pr.status === "completed"),
  );
  const listed = p.skills.find((s) => s.slug === slug);
  if (listed) evidence.push({ source: "skill_list", label: `${listed.name} (proficiency ${listed.proficiency}/5)`, years: listed.years ?? undefined });

  const years = Math.max(emplYears, listed?.years ?? 0);

  if (empl.length > 0) {
    let credit = CREDIT.demonstrated_employment;
    let explanation = `Used in ${empl.length} role${empl.length > 1 ? "s" : ""} (${round1(emplYears)} yrs).`;
    if (req.minYears && years < req.minYears) {
      // partial credit for under-tenure, floor 0.6 because it is genuinely demonstrated
      credit = Math.max(0.6, years / req.minYears);
      explanation += ` JD asks for ${req.minYears}+ yrs.`;
    }
    return { requirement: req, status: "demonstrated_employment", credit, evidence, explanation };
  }
  if (verifiedProjects.length > 0) {
    return {
      requirement: req,
      status: "demonstrated_project",
      credit: CREDIT.demonstrated_project,
      evidence,
      explanation: `Demonstrated in ${verifiedProjects.length} verified project${verifiedProjects.length > 1 ? "s" : ""}, not in employment.`,
    };
  }
  if (listed) {
    return {
      requirement: req,
      status: "listed_only",
      credit: CREDIT.listed_only,
      evidence,
      explanation: "Listed in your skills but not backed by any role or verified project. Add evidence to strengthen it.",
    };
  }
  // Mentioned in the description of a role or verified project, but not tagged as a technology there.
  const mentionedIn = [
    ...p.experiences.filter((e) => findSkillsInText(e.text).some((s) => s.slug === slug)).map((e) => ({ source: "employment" as const, sourceId: e.id, label: `${e.title} at ${e.company} (mentioned)` })),
    ...p.projects
      .filter((pr) => pr.verified && pr.status === "completed" && findSkillsInText(pr.text).some((s) => s.slug === slug))
      .map((pr) => ({ source: "project" as const, sourceId: pr.id, label: `${pr.title} (mentioned)` })),
  ];
  if (mentionedIn.length > 0) {
    return {
      requirement: req,
      status: "needs_verification",
      credit: CREDIT.needs_verification,
      evidence: mentionedIn,
      explanation: `Mentioned in ${mentionedIn[0].label.replace(" (mentioned)", "")} but not listed as a technology there. Add it to that role's technologies if you used it.`,
    };
  }
  if (unverifiedProjects.length > 0) {
    for (const pr of unverifiedProjects) evidence.push({ source: "project", sourceId: pr.id, label: `${pr.title} (not verified)` });
    return {
      requirement: req,
      status: "needs_verification",
      credit: CREDIT.needs_verification,
      evidence,
      explanation: "Only appears in a project that is not completed and verified yet.",
    };
  }
  return { requirement: req, status: "missing", credit: 0, evidence: [], explanation: "No evidence in your profile." };
}

function matchExperience(req: Requirement, p: ProfileEvidence, now: Date): RequirementResult {
  const total = totalExperienceYears(p.experiences, now);
  const evidence: Evidence[] = p.experiences.map((e) => ({
    source: "employment" as const,
    sourceId: e.id,
    label: `${e.title} at ${e.company}`,
    years: round1(yearsBetween(e.startDate, e.endDate, now)),
  }));
  const need = req.minYears ?? 0;
  if (need <= 0) {
    // qualitative experience requirement ("experience with high-traffic systems"): text match
    return matchResponsibility(req, p);
  }
  if (total >= need) {
    return { requirement: req, status: "demonstrated_employment", credit: 1, evidence, explanation: `${round1(total)} yrs total vs ${need}+ required.` };
  }
  if (total === 0) {
    return { requirement: req, status: "missing", credit: 0, evidence, explanation: `No professional experience recorded; ${need}+ yrs required.` };
  }
  return {
    requirement: req,
    status: "demonstrated_employment",
    credit: Math.min(1, total / need),
    evidence,
    explanation: `${round1(total)} yrs total vs ${need}+ required.`,
  };
}

function matchResponsibility(req: Requirement, p: ProfileEvidence): RequirementResult {
  const reqTok = contentTokens(req.text);
  let best: { cov: number; ev: Evidence; kind: "employment" | "project" } | null = null;
  for (const e of p.experiences) {
    const cov = coverage(reqTok, contentTokens(`${e.title} ${e.text}`));
    if (!best || cov > best.cov) best = { cov, ev: { source: "employment", sourceId: e.id, label: `${e.title} at ${e.company}` }, kind: "employment" };
  }
  for (const pr of p.projects.filter((x) => x.verified && x.status === "completed")) {
    const cov = coverage(reqTok, contentTokens(`${pr.title} ${pr.text}`)) * 0.9;
    if (!best || cov > best.cov) best = { cov, ev: { source: "project", sourceId: pr.id, label: pr.title }, kind: "project" };
  }
  if (best && best.cov >= 0.45) {
    const status: MatchStatus = best.kind === "employment" ? "demonstrated_employment" : "demonstrated_project";
    return { requirement: req, status, credit: CREDIT[status], evidence: [best.ev], explanation: `Closely matches your described work in ${best.ev.label}.` };
  }
  if (best && best.cov >= 0.25) {
    return {
      requirement: req,
      status: "needs_verification",
      credit: CREDIT.needs_verification,
      evidence: [best.ev],
      explanation: `Partially related to ${best.ev.label}. Describe this more explicitly if you did it.`,
    };
  }
  return { requirement: req, status: "missing", credit: 0, evidence: [], explanation: "None of your described responsibilities cover this." };
}

const DEGREE_LEVEL: [RegExp, number][] = [
  [/\b(ph\.?d|doctor(ate)?)\b/i, 4],
  [/\b(master|m\.?s\.?c?|m\.?eng|mba|m\.?tech)\b/i, 3],
  [/\b(bachelor|b\.?s\.?c?|b\.?e\.?|b\.?eng|b\.?tech|b\.?a\.?|undergraduate|degree)\b/i, 2],
  [/\b(associate|diploma)\b/i, 1],
];
function degreeLevel(text: string): number {
  for (const [re, lvl] of DEGREE_LEVEL) if (re.test(text)) return lvl;
  return 0;
}

function matchEducation(req: Requirement, p: ProfileEvidence): RequirementResult {
  const need = degreeLevel(req.text);
  const reqTok = contentTokens(req.text);
  let best: { lvl: number; e: ProfileEducation; fieldCov: number } | null = null;
  for (const e of p.education) {
    const lvl = degreeLevel(e.degree);
    const fieldCov = coverage(reqTok, contentTokens(`${e.degree} ${e.field ?? ""}`));
    if (!best || lvl > best.lvl || (lvl === best.lvl && fieldCov > best.fieldCov)) best = { lvl, e, fieldCov };
  }
  if (!best) {
    const equivalent = /equivalent|or related experience|or equivalent/i.test(req.text);
    return {
      requirement: req,
      status: equivalent ? "needs_verification" : "missing",
      credit: equivalent ? CREDIT.needs_verification : 0,
      evidence: [],
      explanation: equivalent ? "No degree recorded; the JD accepts equivalent experience." : "No education recorded.",
    };
  }
  const ev: Evidence = { source: "education", sourceId: best.e.id, label: `${best.e.degree}${best.e.field ? `, ${best.e.field}` : ""} — ${best.e.institution}` };
  if (best.lvl >= need) {
    return { requirement: req, status: "demonstrated_employment", credit: 1, evidence: [ev], explanation: "Meets the education requirement." };
  }
  return { requirement: req, status: "needs_verification", credit: 0.5, evidence: [ev], explanation: "Degree level is below what the JD asks for." };
}

function matchCertification(req: Requirement, p: ProfileEvidence): RequirementResult {
  const reqTok = contentTokens(req.text);
  let best: { cov: number; c: ProfileCertification } | null = null;
  for (const c of p.certifications) {
    const cov = coverage(reqTok, contentTokens(`${c.name} ${c.issuer}`));
    if (!best || cov > best.cov) best = { cov, c };
  }
  if (best && best.cov >= 0.5) {
    return {
      requirement: req,
      status: "demonstrated_employment",
      credit: 1,
      evidence: [{ source: "certification", sourceId: best.c.id, label: `${best.c.name} (${best.c.issuer})` }],
      explanation: "Matching certification on file.",
    };
  }
  return { requirement: req, status: "missing", credit: 0, evidence: [], explanation: "No matching certification on file." };
}

/* --------------------------------------------------------------- main API */

const COMPONENT_OF: Record<RequirementKind, keyof Weights> = {
  skill: "technical",
  experience: "experience",
  responsibility: "responsibilities",
  education: "education",
  certification: "education",
};

export function scoreMatch(
  requirements: Requirement[],
  profile: ProfileEvidence,
  weights: Weights = DEFAULT_WEIGHTS,
  opts: { now?: Date; keywords?: string[] } = {},
): MatchReport {
  const now = opts.now ?? new Date();
  const results: RequirementResult[] = requirements.map((r) => {
    switch (r.kind) {
      case "skill":
        return matchSkill(r, profile, now);
      case "experience":
        return matchExperience(r, profile, now);
      case "education":
        return matchEducation(r, profile);
      case "certification":
        return matchCertification(r, profile);
      case "responsibility":
        return matchResponsibility(r, profile);
    }
  });

  const acc: Record<keyof Weights, { num: number; den: number; matched: number; total: number }> = {
    technical: { num: 0, den: 0, matched: 0, total: 0 },
    experience: { num: 0, den: 0, matched: 0, total: 0 },
    projects: { num: 0, den: 0, matched: 0, total: 0 },
    responsibilities: { num: 0, den: 0, matched: 0, total: 0 },
    education: { num: 0, den: 0, matched: 0, total: 0 },
  };
  for (const res of results) {
    const w = IMPORTANCE_WEIGHT[res.requirement.importance];
    const c = acc[COMPONENT_OF[res.requirement.kind]];
    c.num += w * res.credit;
    c.den += w;
    c.total++;
    if (res.credit >= 0.5) c.matched++;
  }

  // Project relevance: share of technical requirements evidenced by a verified project.
  const tech = results.filter((r) => r.requirement.kind === "skill" || r.requirement.kind === "responsibility");
  for (const res of tech) {
    const w = IMPORTANCE_WEIGHT[res.requirement.importance];
    const hasProject = res.evidence.some((e) => e.source === "project" && !e.label.endsWith("(not verified)"));
    acc.projects.num += w * (hasProject ? 1 : 0);
    acc.projects.den += w;
    acc.projects.total++;
    if (hasProject) acc.projects.matched++;
  }

  const components = Object.fromEntries(
    (Object.keys(acc) as (keyof Weights)[]).map((k) => {
      const a = acc[k];
      return [k, { score: a.den ? round1((a.num / a.den) * 100) : 0, applicable: a.den > 0, matched: a.matched, total: a.total }];
    }),
  ) as Record<keyof Weights, ComponentScore>;

  // Redistribute weight of non-applicable components so a JD without, e.g., education
  // requirements does not cap the score at 90%.
  let wSum = 0;
  let total = 0;
  for (const k of Object.keys(weights) as (keyof Weights)[]) {
    if (!components[k].applicable || weights[k] <= 0) continue;
    wSum += weights[k];
    total += weights[k] * components[k].score;
  }
  const overall = wSum ? round1(total / wSum) : 0;

  // Keyword coverage (reported separately; does not feed the match score).
  const haystack = (
    profile.resumeText ??
    [
      ...profile.skills.map((s) => s.name),
      ...profile.experiences.map((e) => `${e.title} ${e.text}`),
      ...profile.projects.map((p) => `${p.title} ${p.text}`),
    ].join(" \n ")
  ).toLowerCase();
  const keywords = [...new Set((opts.keywords ?? []).map((k) => k.trim()).filter(Boolean))];
  // A keyword counts if it appears in the text, or if it is a skill (alias-normalized) that
  // the profile lists or links to a role/project.
  const profileSlugs = new Set([
    ...profile.skills.map((s) => s.slug),
    ...profile.experiences.flatMap((e) => e.skillSlugs),
    ...profile.projects.flatMap((p) => p.skillSlugs),
  ]);
  const found = keywords.filter((k) => haystack.includes(k.toLowerCase()) || (!profile.resumeText && profileSlugs.has(canonicalSlug(k))));
  const missing = keywords.filter((k) => !found.includes(k));
  const keywordCoverage = { score: keywords.length ? round1((found.length / keywords.length) * 100) : 0, found, missing };

  const gaps = results
    .filter((r) => r.requirement.kind === "skill" && (r.status === "missing" || r.status === "listed_only" || r.status === "needs_verification"))
    .map((r) => ({
      label: r.requirement.text,
      skillSlug: r.requirement.skillSlug,
      severity: r.status === "missing" ? ("missing" as const) : ("weak" as const),
      importance: r.requirement.importance,
    }));

  return { engineVersion: ENGINE_VERSION, weights, overall, components, keywordCoverage, results, gaps };
}

export function normalizeWeights(w: Partial<Weights>): Weights {
  const merged = { ...DEFAULT_WEIGHTS, ...w };
  for (const k of Object.keys(merged) as (keyof Weights)[]) {
    const v = merged[k];
    if (!Number.isFinite(v) || v < 0) throw new Error(`Invalid weight for ${k}`);
  }
  const sum = Object.values(merged).reduce((a, b) => a + b, 0);
  if (sum <= 0) throw new Error("Weights must sum to more than 0");
  return merged;
}
