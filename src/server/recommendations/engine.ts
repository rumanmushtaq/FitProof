/**
 * Deterministic project recommendation. Takes the skill gaps from a match
 * report and picks projects that close them, built with skills the user
 * already has. A project that teaches none of the gap skills is never
 * recommended. No AI is involved.
 */
import { lookupSkill, type SkillCategory } from "@/lib/taxonomy";
import { PROJECT_TEMPLATES, type Difficulty, type ProjectTemplate } from "./catalog";

export interface GapInput {
  label: string;
  slug: string | null;
  importance: "required" | "preferred";
  /** "missing" = no evidence at all; "weak" = listed or unverified. Missing gaps rank first. */
  severity?: "missing" | "weak";
}

export interface SkillRef {
  slug: string;
  name: string;
}

export interface ProjectPlan {
  problem: string;
  features: string[];
  phases: { name: string; tasks: string[] }[];
  evidence: string[];
  gapSkills: SkillRef[];
  knownSkills: SkillRef[];
}

export interface ProjectIdea {
  templateId: string;
  title: string;
  overview: string;
  difficulty: Difficulty;
  estimatedWeeks: number;
  /** Gap labels (as written in the job) this project closes. */
  addressedRequirements: string[];
  plan: ProjectPlan;
}

const WEIGHT = { required: 2, preferred: 1 } as const;
/** Soft skills can't be shown with a portfolio project. */
const NOT_PROJECTABLE: SkillCategory[] = ["soft"];

const nameOf = (slug: string) => lookupSkill(slug)?.name ?? slug;

export function recommendProjects(gaps: GapInput[], userSlugs: Iterable<string>, limit = 3): ProjectIdea[] {
  const have = new Set(userSlugs);
  // One entry per gap skill; required beats preferred when a skill appears twice.
  const open = new Map<string, { label: string; weight: number }>();
  const unslugged: GapInput[] = [];
  for (const g of gaps) {
    const slug = g.slug ?? lookupSkill(g.label)?.slug ?? null;
    if (!slug) {
      unslugged.push(g);
      continue;
    }
    if (have.has(slug)) continue;
    const cat = lookupSkill(slug)?.category;
    if (cat && NOT_PROJECTABLE.includes(cat)) continue;
    const weight = WEIGHT[g.importance] * (g.severity === "weak" ? 1 : 1.5);
    const prev = open.get(slug);
    if (!prev || prev.weight < weight) open.set(slug, { label: g.label, weight });
  }

  const ideas: ProjectIdea[] = [];
  const used = new Set<string>();
  // Greedy: each pick removes the gaps it covers, so the next idea targets different skills.
  while (ideas.length < limit && open.size) {
    let best: { t: ProjectTemplate; score: number; covers: string[] } | null = null;
    for (const t of PROJECT_TEMPLATES) {
      if (used.has(t.id)) continue;
      const covers = t.teaches.filter((s) => open.has(s));
      if (!covers.length) continue;
      const gapScore = covers.reduce((a, s) => a + open.get(s)!.weight, 0);
      const fit = t.pairsWith.filter((s) => have.has(s)).length;
      const score = gapScore * 10 + Math.min(fit, 3) * 2 - (t.difficulty === "advanced" ? 1 : 0);
      if (!best || score > best.score || (score === best.score && t.weeks < best.t.weeks)) best = { t, score, covers };
    }
    if (!best) break;
    used.add(best.t.id);
    ideas.push(fromTemplate(best.t, best.covers.map((s) => ({ slug: s, label: open.get(s)!.label })), have));
    for (const s of best.covers) open.delete(s);
  }

  // Gaps no template covers get a simple practice project of their own.
  for (const [slug, g] of open) {
    if (ideas.length >= limit) break;
    ideas.push(genericIdea({ slug, name: nameOf(slug), label: g.label }, have));
  }
  for (const g of unslugged) {
    if (ideas.length >= limit) break;
    ideas.push(genericIdea({ slug: null, name: g.label, label: g.label }, have));
  }
  return ideas;
}

function knownFor(t: ProjectTemplate, have: Set<string>): SkillRef[] {
  return t.pairsWith.filter((s) => have.has(s)).slice(0, 4).map((s) => ({ slug: s, name: nameOf(s) }));
}

function fromTemplate(t: ProjectTemplate, covers: { slug: string; label: string }[], have: Set<string>): ProjectIdea {
  return {
    templateId: t.id,
    title: t.title,
    overview: t.overview,
    difficulty: t.difficulty,
    estimatedWeeks: t.weeks,
    addressedRequirements: covers.map((c) => c.label),
    plan: {
      problem: t.problem,
      features: t.features,
      phases: t.phases,
      evidence: t.evidence,
      gapSkills: covers.map((c) => ({ slug: c.slug, name: nameOf(c.slug) })),
      knownSkills: knownFor(t, have),
    },
  };
}

const GENERIC: Record<SkillCategory, { title: (n: string) => string; problem: (n: string) => string; features: (n: string) => string[] }> = {
  language: {
    title: (n) => `Command-line tool in ${n}`,
    problem: (n) => `A small, complete tool shows you can write, test and package ${n} code, not just read it.`,
    features: () => ["Reads input from a file or flags", "Clear error messages and exit codes", "Unit tests", "Install instructions in the README"],
  },
  framework: {
    title: (n) => `Task tracker built with ${n}`,
    problem: (n) => `A task tracker is small enough to finish and big enough to show real ${n} patterns: routing, state, data and tests.`,
    features: () => ["Create, edit, complete and filter tasks", "Data saved in a database", "Validation and error states", "Tests for the main flows"],
  },
  database: {
    title: (n) => `Analytics store on ${n}`,
    problem: (n) => `Loading a real public dataset into ${n} and answering questions with it shows modelling and query skills.`,
    features: () => ["Data model designed for the questions", "Import script", "Five useful queries", "Indexes with before/after timings"],
  },
  cloud: {
    title: (n) => `Deploy a small app on ${n}`,
    problem: (n) => `Running a real app on ${n} shows deployment, configuration and cost awareness.`,
    features: () => ["Deployed app with a public URL", "Config and secrets outside the code", "Logs you can read", "Teardown steps (stay in the free tier)"],
  },
  tool: {
    title: (n) => `Automate a real workflow with ${n}`,
    problem: (n) => `Using ${n} to remove a manual step in a project you already have shows practical use, not just tutorials.`,
    features: (n) => [`${n} set up from scratch`, "Documented configuration", "Before/after comparison of the manual step", "Short troubleshooting guide"],
  },
  practice: {
    title: (n) => `Apply ${n} to an existing project`,
    problem: (n) => `Taking a project you already built and applying ${n} to it shows the practice in a real codebase.`,
    features: (n) => [`A written plan for introducing ${n}`, "The change made in small commits", "Measured result (tests, speed or reliability)", "Lessons learned in the README"],
  },
  domain: {
    title: (n) => `${n} demo on a public dataset`,
    problem: (n) => `A small, honest ${n} project on public data shows you can go from data to a working result.`,
    features: () => ["Data preparation steps", "A simple baseline first", "Clear evaluation and limits", "A small demo page or notebook"],
  },
  soft: {
    title: (n) => `${n} practice`,
    problem: () => "",
    features: () => [],
  },
  other: {
    title: (n) => `Practice project using ${n}`,
    problem: (n) => `A focused project using ${n} gives you something concrete to show and talk about.`,
    features: () => ["One clear goal", "Working result you can demo", "README with what you learned"],
  },
};

function genericIdea(skill: { slug: string | null; name: string; label: string }, have: Set<string>): ProjectIdea {
  const cat = (skill.slug && lookupSkill(skill.slug)?.category) || "other";
  const g = GENERIC[cat];
  const known: SkillRef[] = [...have].filter((s) => lookupSkill(s) && ["language", "framework", "database"].includes(lookupSkill(s)!.category)).slice(0, 3).map((s) => ({ slug: s, name: nameOf(s) }));
  return {
    templateId: `generic:${skill.slug ?? skill.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    title: g.title(skill.name),
    overview: `A focused project to get real, showable experience with ${skill.name}.`,
    difficulty: "beginner",
    estimatedWeeks: 1,
    addressedRequirements: [skill.label],
    plan: {
      problem: g.problem(skill.name),
      features: g.features(skill.name),
      phases: [
        { name: "Learn", tasks: [`Work through the official ${skill.name} getting-started guide`, "Write down three things you want the project to prove"] },
        { name: "Build", tasks: ["Build the smallest version that works", "Add tests or a measurable result"] },
        { name: "Show it", tasks: ["Publish the repo with a clear README", "Note what you would do next"] },
      ],
      evidence: ["Public repo", `README that explains where and how ${skill.name} is used`],
      gapSkills: skill.slug ? [{ slug: skill.slug, name: skill.name }] : [],
      knownSkills: known,
    },
  };
}
