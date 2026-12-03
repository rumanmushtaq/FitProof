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

const outSchema = z.object({
  summary: z.string().max(1200),
  bullets: z.array(z.object({ id: z.string().max(80), text: z.string().max(800) })).max(120),
});

/**
 * Optional AI pass over the included bullets and the summary. Every rewrite
 * goes through the deterministic fact gate; rejected rewrites keep the
 * original text and carry a flag the user can see.
 */
export async function aiRewrite(db: Db, userId: string, doc: ResumeDocument, job: TailorJob, facts: { skills: string[]; years: number }): Promise<ResumeDocument> {
  const targets = [
    ...doc.experience.items.filter((e) => e.include).flatMap((e) => e.bullets.filter((b) => b.include).map((b) => ({ b, skills: e.skills }))),
    ...doc.projects.items.filter((x) => x.include).flatMap((x) => x.bullets.filter((b) => b.include).map((b) => ({ b, skills: x.skills }))),
  ];
  if (!targets.length && !doc.summary.text) return doc;

  const reqs = job.requirements.map((r) => `- [${r.importance}] ${r.text}`).join("\n");
  const user = [
    `Target role: ${job.title}`,
    `Job requirements:\n${reqs}`,
    `Job keywords: ${job.keywords.join(", ")}`,
    `Profile facts: skills = ${facts.skills.join(", ")}; years of experience = ${facts.years}`,
    `Current summary:\n${wrapUntrusted(doc.summary.text || "(none)", "summary")}`,
    `Bullets (id: text):\n${wrapUntrusted(targets.map((t) => `${t.b.id}: ${t.b.text}`).join("\n"), "bullets")}`,
  ].join("\n\n");

  const out = await runStructured({
    db,
    userId,
    task: "resume_rewrite",
    workflow: "resume_tailoring",
    promptVersion: RESUME_TAILORING_PROMPT.version,
    schema: outSchema,
    system: RESUME_TAILORING_PROMPT.system,
    user,
  });

  const byId = new Map(out.bullets.map((b) => [b.id, b.text.trim()]));
  const apply = (b: ResumeDocument["experience"]["items"][number]["bullets"][number], skills: string[]) => {
    const next = byId.get(b.id);
    if (!next || next === b.text) return b;
    const problems = factCheck(b.original, next, { skillSlugs: skills.map(canonicalSlug) });
    return problems.length ? { ...b, flags: [`AI rewrite not used: it ${problems.join(", ")}.`] } : { ...b, text: next };
  };
  const summaryProblems = out.summary ? factCheck(doc.summary.original, out.summary, { skillSlugs: facts.skills.map(canonicalSlug), extraText: `${facts.years} years ${facts.skills.join(", ")} ${doc.basics.headline}` }) : [];
  return {
    ...doc,
    summary:
      out.summary && !summaryProblems.length
        ? { ...doc.summary, text: out.summary.trim() }
        : summaryProblems.length
          ? { ...doc.summary, flags: [`AI summary not used: it ${summaryProblems.join(", ")}.`] }
          : doc.summary,
    experience: { ...doc.experience, items: doc.experience.items.map((e) => ({ ...e, bullets: e.bullets.map((b) => apply(b, e.skills)) })) },
    projects: { ...doc.projects, items: doc.projects.items.map((x) => ({ ...x, bullets: x.bullets.map((b) => apply(b, x.skills)) })) },
    report: { ...doc.report, mode: "ai" },
  };
}
