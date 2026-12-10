import "server-only";
import { z } from "zod";
import type { Db } from "../db/client";
import type { ResumeDocument } from "@/lib/resume/schema";
import { canonicalSlug } from "@/lib/taxonomy";
import { runStructured } from "../ai/run";
import { wrapUntrusted } from "../ai/untrusted";
import { RESUME_TAILORING_PROMPT } from "../ai/prompts/resume-tailoring";
import { factCheck } from "./fact-guard";
import type { TailorJob } from "./tailor";
import { totalExperienceYears } from "../matching/engine";
import type { FullProfile } from "../services/profile";

const MAX_ROLE_BULLETS = 8;
const MAX_PROJECTS = 4;

export const rewriteOutputSchema = z.object({
  /** A headline for this job, from the person's own titles and skills; "" keeps the current one. */
  headline: z.string().max(160).default(""),
  summary: z.string().max(1200),
  bullets: z.array(z.object({ id: z.string().max(80), text: z.string().max(800) })).max(160),
  /** Per role, the bullet ids to show, best first. A role left out keeps its current pick. */
  experience: z.array(z.object({ id: z.string().max(80), bulletIds: z.array(z.string().max(80)).max(MAX_ROLE_BULLETS) })).max(40).default([]),
  /** Project ids to show, best first; [] keeps the current pick. */
  projects: z.array(z.string().max(80)).max(MAX_PROJECTS).default([]),
  /** Skill names to list first, most relevant first; only skills already on the resume count. */
  skills: z.array(z.string().max(80)).max(40).default([]),
});
export type RewriteOutput = z.output<typeof rewriteOutputSchema>;
export interface RewriteFacts {
  skills: string[];
  years: number;
  /** Every title the person has held or uses, for the headline check. */
  titles: string[];
}

export function rewriteFacts(profile: FullProfile): RewriteFacts {
  const years = Math.floor(totalExperienceYears(profile.experiences.map((e) => ({ id: e.id, title: e.title, company: e.company, startDate: e.startDate, endDate: e.endDate, skillSlugs: [], text: "" }))));
  const skills = [...new Set([...profile.skills.map((s) => s.name), ...profile.experiences.flatMap((e) => e.skills), ...profile.projects.flatMap((x) => x.skills)])];
  const titles = [profile.profile?.currentTitle ?? "", ...(profile.profile?.preferredTitles ?? []), ...profile.experiences.map((e) => e.title)].filter(Boolean);
  return { skills, years, titles };
}

/**
 * The prompt for one rewrite, or null when the resume has nothing to reword.
 * Claude sees every bullet of every role and project, not only the ones the
 * rules picked, so it can swap in a stronger bullet for this job.
 */
export function rewriteRequest(doc: ResumeDocument, job: TailorJob, facts: RewriteFacts): { system: string; user: string } | null {
  const roles = doc.experience.items.filter((e) => e.include);
  const projects = doc.projects.items;
  if (!roles.some((e) => e.bullets.length) && !projects.length && !doc.summary.text) return null;

  const reqs = job.requirements.map((r) => `- [${r.importance}] ${r.text}`).join("\n");
  const roleText = roles
    .map((e) => `ROLE ${e.id}: ${e.title} at ${e.company} (${e.startDate} to ${e.endDate || "now"})\n${e.bullets.map((b) => `  ${b.id}${b.include ? " [shown]" : ""}: ${b.text}`).join("\n")}`)
    .join("\n\n");
  const projectText = projects
    .map((x) => `PROJECT ${x.id}${x.include ? " [shown]" : ""}: ${x.title}${x.description ? ` - ${x.description}` : ""} (tech: ${x.skills.join(", ")})\n${x.bullets.map((b) => `  ${b.id}: ${b.text}`).join("\n")}`)
    .join("\n\n");
  const skillNames = doc.skills.groups.flatMap((g) => g.items.map((i) => i.name));
  const user = [
    `Target role: ${job.title}${job.company ? ` at ${job.company}` : ""}`,
    `Job requirements:\n${reqs}`,
    `Job keywords: ${job.keywords.join(", ")}`,
    `Profile facts: titles = ${facts.titles.join("; ")}; skills = ${facts.skills.join(", ")}; years of experience = ${facts.years}`,
    `Current headline: ${doc.basics.headline || "(none)"}`,
    `Current summary:\n${wrapUntrusted(doc.summary.text || "(none)", "summary")}`,
    `Skills on the resume: ${skillNames.join(", ")}`,
    `Experience (bullet id: text):\n${wrapUntrusted(roleText || "(none)", "experience")}`,
    `Projects:\n${wrapUntrusted(projectText || "(none)", "projects")}`,
  ].join("\n\n");
  return { system: RESUME_TAILORING_PROMPT.system, user };
}

/**
 * Apply a model's rewrite. Every change goes through the deterministic fact
 * gate; rejected rewrites keep the original text and carry a flag the user can see.
 */
export function applyRewrite(doc: ResumeDocument, out: RewriteOutput, facts: RewriteFacts): ResumeDocument {
  const byId = new Map(out.bullets.map((b) => [b.id, b.text.trim()]));
  const apply = (b: ResumeDocument["experience"]["items"][number]["bullets"][number], skills: string[]) => {
    const next = byId.get(b.id);
    if (!next || next === b.text) return b;
    const problems = factCheck(b.original, next, { skillSlugs: skills.map(canonicalSlug) });
    return problems.length ? { ...b, flags: [`AI rewrite not used: it ${problems.join(", ")}.`] } : { ...b, text: next };
  };
  /** Show the chosen ids in Claude's order, then the rest hidden; unknown ids are ignored. */
  const pick = <T extends { id: string; include: boolean }>(items: T[], ids: string[], max: number): T[] => {
    const known = new Map(items.map((i) => [i.id, i]));
    const chosen = [...new Set(ids)].filter((id) => known.has(id)).slice(0, max);
    if (!chosen.length) return items;
    const set = new Set(chosen);
    return [...chosen.map((id) => ({ ...known.get(id)!, include: true })), ...items.filter((i) => !set.has(i.id)).map((i) => ({ ...i, include: false }))];
  };
  const roleBullets = new Map(out.experience.map((e) => [e.id, e.bulletIds]));

  const summaryProblems = out.summary ? factCheck(doc.summary.original, out.summary, { skillSlugs: facts.skills.map(canonicalSlug), extraText: `${facts.years} years ${facts.skills.join(", ")} ${facts.titles.join(" ")} ${doc.basics.headline}` }) : [];
  // The headline may only use words from the person's own titles and skills.
  const headline = out.headline.trim();
  const headlineOk = headline && headline !== doc.basics.headline && !factCheck(doc.basics.headline, headline, { skillSlugs: facts.skills.map(canonicalSlug), extraText: `${facts.titles.join(" ")} ${facts.skills.join(" ")}` }).length;

  // Skills Claude ranks first move to the front of their group; nothing new is added here.
  const rank = new Map(out.skills.map((n, i) => [canonicalSlug(n), i]));
  const skills = rank.size
    ? {
        ...doc.skills,
        groups: doc.skills.groups.map((g) => ({
          ...g,
          items: [...g.items]
            .map((it) => (rank.has(it.slug) ? { ...it, include: true } : it))
            .sort((a, b) => (rank.get(a.slug) ?? 999) - (rank.get(b.slug) ?? 999)),
        })),
      }
    : doc.skills;

  return {
    ...doc,
    basics: headlineOk ? { ...doc.basics, headline } : doc.basics,
    summary:
      out.summary && !summaryProblems.length
        ? { ...doc.summary, text: out.summary.trim() }
        : summaryProblems.length
          ? { ...doc.summary, flags: [`AI summary not used: it ${summaryProblems.join(", ")}.`] }
          : doc.summary,
    skills,
    experience: {
      ...doc.experience,
      items: doc.experience.items.map((e) => ({ ...e, bullets: pick(e.bullets, roleBullets.get(e.id) ?? [], MAX_ROLE_BULLETS).map((b) => apply(b, e.skills)) })),
    },
    projects: { ...doc.projects, items: pick(doc.projects.items, out.projects, MAX_PROJECTS).map((x) => ({ ...x, bullets: x.bullets.map((b) => apply(b, x.skills)) })) },
    report: { ...doc.report, mode: "ai" },
  };
}

/** Optional AI pass over the included bullets and the summary, through the configured API provider. */
export async function aiRewrite(db: Db, userId: string, doc: ResumeDocument, job: TailorJob, facts: RewriteFacts): Promise<ResumeDocument> {
  const req = rewriteRequest(doc, job, facts);
  if (!req) return doc;
  const out = await runStructured({
    db,
    userId,
    task: "resume_rewrite",
    workflow: "resume_tailoring",
    promptVersion: RESUME_TAILORING_PROMPT.version,
    schema: rewriteOutputSchema,
    system: req.system,
    user: req.user,
  });
  return applyRewrite(doc, out, facts);
}
