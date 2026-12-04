/**
 * Interview practice questions built from the job's requirements and the
 * user's own evidence. Deterministic and free: every talking point is text
 * from the user's profile or a plain coaching hint, never invented facts.
 */
import { findSkillsInText, lookupSkill } from "@/lib/taxonomy";
import type { RequirementResult } from "../matching/engine";
import { contentTokens, totalExperienceYears } from "../matching/engine";
import type { FullProfile } from "../services/profile";

export type QuestionCategory = "technical" | "behavioral" | "system_design" | "coding" | "project";
export interface GeneratedQuestion {
  category: QuestionCategory;
  question: string;
  groundedIn: string;
  talkingPoints: string[];
}

interface JobInfo {
  title: string;
  company: string | null;
  seniority: string | null;
}

const DESIGN_SLUGS = new Set(["system-design", "microservices", "kafka", "message-queues", "caching", "redis", "kubernetes", "rest-api", "graphql"]);
const SENIOR = /senior|lead|staff|principal|architect/i;
const HAS_NUMBER = /\d/;

interface Story {
  text: string;
  where: string;
  sourceId: string;
}

function stories(p: FullProfile): Story[] {
  return [
    ...p.experiences.flatMap((e) => [...e.achievements, ...e.responsibilities].filter(Boolean).map((text) => ({ text, where: `${e.title} at ${e.company}`, sourceId: e.id }))),
    ...p.projects.filter((x) => x.verification === "verified").flatMap((x) => [...x.outcomes, ...x.features, ...x.responsibilities].filter(Boolean).map((text) => ({ text, where: `Project: ${x.title}`, sourceId: x.id }))),
  ];
}

function bulletsFor(all: Story[], sourceId: string | undefined, slug: string | null | undefined, n = 3) {
  const own = all.filter((s) => !sourceId || s.sourceId === sourceId);
  const hits = slug ? own.filter((s) => findSkillsInText(s.text).some((k) => k.slug === slug)) : [];
  const pick = hits.length ? hits : own.filter((s) => HAS_NUMBER.test(s.text));
  return (pick.length ? pick : own).slice(0, n).map((s) => s.text);
}

function bestMatches(all: Story[], text: string, n = 2) {
  const want = contentTokens(text);
  return all
    .map((s) => {
      const have = contentTokens(s.text);
      let hit = 0;
      for (const w of want) if (have.has(w)) hit++;
      return { s, hit };
    })
    .filter((x) => x.hit > 0)
    .sort((a, b) => b.hit - a.hit)
    .slice(0, n)
    .map((x) => x.s);
}

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const trimEnd = (s: string) => s.replace(/[.;:,\s]+$/, "");
const roundYears = (y: number) => (y < 1 ? "under a year" : `${Math.round(y * 10) / 10} years`);

export function generateInterviewQuestions(job: JobInfo, results: RequirementResult[], profile: FullProfile, now = new Date()): GeneratedQuestion[] {
  const all = stories(profile);
  const years = totalExperienceYears(
    profile.experiences.map((e) => ({ id: e.id, title: e.title, company: e.company, startDate: e.startDate, endDate: e.endDate, skillSlugs: [], text: "" })),
    now,
  );
  const latest = profile.experiences[0];
  const byImportance = [...results].sort((a, b) => (a.requirement.importance === b.requirement.importance ? 0 : a.requirement.importance === "required" ? -1 : 1));
  const skills = byImportance.filter((r) => r.requirement.kind === "skill");
  const proven = skills.filter((r) => r.status === "demonstrated_employment" || r.status === "demonstrated_project");
  const weak = skills.filter((r) => r.status === "listed_only" || r.status === "needs_verification");
  const missing = skills.filter((r) => r.status === "missing");
  const out: GeneratedQuestion[] = [];
  const at = job.company ? ` at ${job.company}` : "";

  /* opener */
  out.push({
    category: "behavioral",
    question: `Walk me through your background and why it fits this ${job.title} role${at}.`,
    groundedIn: "Your profile",
    talkingPoints: [
      latest ? `Now or most recently: ${latest.title} at ${latest.company}` : "Lead with your strongest project",
      years > 0 ? `About ${roundYears(years)} of professional experience` : "Focus on projects and what you built",
      proven.length ? `Proven skills this job asks for: ${proven.slice(0, 4).map((r) => r.requirement.text).join(", ")}` : "Name the job's skills you have used",
      ...bulletsFor(all, undefined, null, 1).map((b) => `Strongest result: ${b}`),
      "Keep it under two minutes: past, present, why this role",
    ],
  });

  /* proven skills */
  for (const r of proven.slice(0, 5)) {
    const ev = r.evidence.find((e) => e.source === "employment") ?? r.evidence.find((e) => e.source === "project") ?? r.evidence[0];
    const slug = r.requirement.skillSlug ?? lookupSkill(r.requirement.text)?.slug;
    out.push({
      category: "technical",
      question: `Tell me about a time you used ${r.requirement.text}${ev ? (ev.source === "project" ? ` in your ${ev.label} project` : ev.source === "employment" ? ` as ${ev.label}` : "") : ""}. What was the hardest part?`,
      groundedIn: ev ? ev.label : "Your skills",
      talkingPoints: [
        ...bulletsFor(all, ev?.sourceId, slug),
        ...(ev?.years ? [`${roundYears(ev.years)} with it in this role`] : []),
        "Explain one decision you made and why, then the result",
      ],
    });
  }

  /* weak evidence: be ready to explain */
  for (const r of weak.slice(0, 2)) {
    out.push({
      category: "technical",
      question: `Your resume mentions ${r.requirement.text}. How deep is your experience with it?`,
      groundedIn: r.evidence[0]?.label ?? "Your skills list",
      talkingPoints: [
        "Be exact about your level; interviewers probe listed skills",
        ...(r.evidence.length ? r.evidence.slice(0, 2).map((e) => `Where it shows up: ${e.label}`) : ["It is listed, but no role or finished project shows it yet"]),
        "Give one concrete example, even a small one",
      ],
    });
  }

  /* gaps: show how you'd learn */
  for (const r of missing.slice(0, 3)) {
    const cat = lookupSkill(r.requirement.skillSlug ?? r.requirement.text)?.category;
    const related = profile.skills.filter((s) => s.category === cat).slice(0, 3).map((s) => s.name);
    out.push({
      category: "technical",
      question: `This role uses ${r.requirement.text}. You haven't used it professionally yet. How would you get productive with it?`,
      groundedIn: "Gap in your match report",
      talkingPoints: [
        "Say plainly that it's new to you; don't bluff",
        related.length ? `Closest skills you have: ${related.join(", ")}` : "Name the closest tool or concept you know",
        "Give a short learning plan: docs, a small project, pairing with the team",
        "If you've started a project for it, describe what you built so far",
      ],
    });
  }

  /* responsibilities as behavioral stories */
  for (const r of byImportance.filter((x) => x.requirement.kind === "responsibility").slice(0, 3)) {
    const matches = bestMatches(all, r.requirement.text);
    out.push({
      category: "behavioral",
      question: `Describe a time you had to ${lowerFirst(trimEnd(r.requirement.text))}.`,
      groundedIn: matches[0]?.where ?? "Job responsibility",
      talkingPoints: [
        ...matches.map((m) => `${m.where}: ${m.text}`),
        "Use STAR: situation, task, what you did, measurable result",
      ],
    });
  }

  /* projects */
  for (const p of profile.projects.filter((x) => x.verification === "verified").slice(0, 2)) {
    out.push({
      category: "project",
      question: `Walk me through ${p.title}. What problem did it solve, and what would you change now?`,
      groundedIn: `Project: ${p.title}`,
      talkingPoints: [
        ...(p.description ? [p.description] : []),
        ...p.outcomes.slice(0, 2),
        ...(p.skills.length ? [`Built with ${p.skills.slice(0, 5).join(", ")}`] : []),
        "Name one trade-off you made",
      ].slice(0, 5),
    });
  }

  /* system design for senior roles or design-heavy stacks */
  const designSkills = skills.filter((r) => DESIGN_SLUGS.has(r.requirement.skillSlug ?? ""));
  if (designSkills.length || SENIOR.test(`${job.seniority ?? ""} ${job.title}`)) {
    const stack = designSkills.map((r) => r.requirement.text).slice(0, 4);
    out.push({
      category: "system_design",
      question: `How would you design the main backend service for a ${job.title} team${at}? Walk through data, APIs and how it scales.`,
      groundedIn: stack.length ? `Job skills: ${stack.join(", ")}` : "Seniority of the role",
      talkingPoints: [
        "Start by asking about users, traffic and the most important flow",
        "Sketch the data model and the main API calls",
        stack.length ? `Bring in the job's stack where it fits: ${stack.join(", ")}` : "Explain where caching and queues would help",
        "Finish with failure cases and how you'd monitor it",
      ],
    });
  }

  /* standard behavioral set */
  const numbered = all.filter((s) => HAS_NUMBER.test(s.text));
  out.push(
    {
      category: "behavioral",
      question: "Tell me about a disagreement with a teammate and how you resolved it.",
      groundedIn: "Common behavioral question",
      talkingPoints: ["Pick a real, low-drama example", "Show you listened and used data, not rank", "End with what changed afterwards"],
    },
    {
      category: "behavioral",
      question: "Tell me about a mistake you made at work and what you learned.",
      groundedIn: "Common behavioral question",
      talkingPoints: ["Own it in one sentence", "Spend most of the time on the fix and the lesson", "Mention what you do differently now"],
    },
    {
      category: "behavioral",
      question: "What achievement are you most proud of?",
      groundedIn: numbered[0]?.where ?? "Your profile",
      talkingPoints: [...numbered.slice(0, 2).map((s) => `${s.where}: ${s.text}`), "Explain your part, not just the team's"],
    },
  );

  /* closing */
  out.push({
    category: "behavioral",
    question: "Do you have any questions for us?",
    groundedIn: "End of interview",
    talkingPoints: [
      `What does success look like in the first 90 days for this ${job.title}?`,
      missing[0] ? `How does the team use ${missing[0].requirement.text} day to day?` : "What is the team working on next quarter?",
      "How do code reviews and releases work here?",
    ],
  });

  // Remove empty talking points and duplicate questions.
  const seen = new Set<string>();
  return out
    .map((q) => ({ ...q, talkingPoints: q.talkingPoints.filter(Boolean).slice(0, 6) }))
    .filter((q) => !seen.has(q.question) && (seen.add(q.question), true));
}
