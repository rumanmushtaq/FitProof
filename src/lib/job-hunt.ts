import { z } from "zod";
import { canonicalSlug, findSkillsInText } from "@/lib/taxonomy";

/**
 * Pure helpers for the job hunt: what a found listing looks like, where its
 * remote candidates may live, and how well it fits a profile. The fetching
 * runs in scripts/job-hunt.mjs; saving and the feed are in
 * src/server/services/job-hunt.ts.
 */

export const HUNT_SOURCES = [
  "remotive",
  "remoteok",
  "himalayas",
  "weworkremotely",
  "jobicy",
  "arbeitnow",
  "workingnomads",
  "remotefirstjobs",
  "jobspresso",
  "nodesk",
  "golangprojects",
  "pythonjobs",
  "hackernews",
  "landingjobs",
  "greenhouse",
  "ashby",
  "lever",
  "linkedin",
  "indeed",
  "glassdoor",
  "rozee",
] as const;
export type HuntSource = (typeof HUNT_SOURCES)[number];

export const SOURCE_LABEL: Record<HuntSource, string> = {
  remotive: "Remotive",
  remoteok: "RemoteOK",
  himalayas: "Himalayas",
  weworkremotely: "We Work Remotely",
  jobicy: "Jobicy",
  arbeitnow: "Arbeitnow",
  workingnomads: "Working Nomads",
  remotefirstjobs: "Remote First Jobs",
  jobspresso: "Jobspresso",
  nodesk: "NoDesk",
  golangprojects: "Golang Projects",
  pythonjobs: "Python.org",
  hackernews: "Hacker News",
  landingjobs: "Landing.jobs",
  greenhouse: "Company site",
  ashby: "Company site",
  lever: "Company site",
  linkedin: "LinkedIn",
  indeed: "Indeed",
  glassdoor: "Glassdoor",
  rozee: "Rozee.pk",
};

const text = (max: number) => z.string().trim().max(max);

/** One listing as the fetcher sends it. Text is plain (HTML already stripped). */
export const listingInputSchema = z.object({
  source: z.enum(HUNT_SOURCES),
  externalId: text(300).min(1),
  url: z.string().url().max(2000),
  title: text(300).min(2),
  company: text(200).default(""),
  location: text(300).default(""),
  remote: z.boolean().default(true),
  salary: text(200).nullish(),
  description: z.string().max(60_000).default(""),
  postedAt: z.string().datetime({ offset: true }).nullish(),
});
export type ListingInput = z.input<typeof listingInputSchema>;

const WORLDWIDE = /\b(anywhere|worldwide|world ?wide|global(ly)?|international|all countries|any (country|location))\b/i;
const OPEN_TO_PK = /\b(pakistan|asia|apac|asia[- ]pacific|south asia|middle east|mena|emea|utc ?\+ ?[3-6])\b/i;
const LIMITED = /\b(only|based in|must (be|live)|residents?)\b/i;

/**
 * Where remote candidates may live, and whether someone in Pakistan can apply.
 * EMEA usually includes Pakistan; "USA only" does not. A remote job that names
 * no region counts as open, so it is shown rather than lost.
 */
export function regionOf(location: string): { region: string; openToPakistan: boolean } {
  const l = location.replace(/\s+/g, " ").trim();
  if (!l || /^(fully )?remote$/i.test(l)) return { region: "Not stated", openToPakistan: true };
  if (OPEN_TO_PK.test(l)) return { region: l, openToPakistan: true };
  if (WORLDWIDE.test(l) && !LIMITED.test(l.replace(WORLDWIDE, ""))) return { region: "Worldwide", openToPakistan: true };
  return { region: l, openToPakistan: false };
}

/** The same job posted on several boards: company and title, normalised. */
export function dupKeyOf(company: string, title: string): string {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/\(.*?\)|\[.*?\]/g, " ")
      .replace(/\b(remote|worldwide|anywhere|full[- ]?time|contract|hybrid)\b/g, " ")
      .replace(/[^a-z0-9+#]+/g, " ")
      .trim();
  return `${norm(company)}|${norm(title)}`;
}

/** Catalog skills the listing names, title first. */
export function listingSkills(title: string, description: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of [...findSkillsInText(title), ...findSkillsInText(description)]) {
    if (seen.has(s.slug)) continue;
    seen.add(s.slug);
    out.push(s.name);
  }
  return out.slice(0, 40);
}

export type FitInput = { skillSlugs: Set<string>; titleWords: string[] };

/**
 * 0–100: mostly how many of the listing's named skills the profile has, plus
 * whether its title is the kind of role the person holds. Deterministic, so
 * the same listing always gets the same score for the same profile.
 */
export function fitOf(listing: { title: string; skills: string[] }, fit: FitInput) {
  const slugs = listing.skills.map(canonicalSlug);
  const matched = listing.skills.filter((_, i) => fit.skillSlugs.has(slugs[i]));
  const missing = listing.skills.filter((_, i) => !fit.skillSlugs.has(slugs[i]));
  const skillPart = listing.skills.length ? matched.length / listing.skills.length : 0;
  const title = listing.title.toLowerCase();
  const titlePart = fit.titleWords.some((w) => title.includes(w)) ? 1 : 0;
  const score = Math.round(100 * (listing.skills.length ? 0.7 * skillPart + 0.3 * titlePart : 0.5 * titlePart));
  return { score, matched, missing };
}

/** Role words from a person's titles: "Full-Stack Software Engineer" → full stack, software, engineer… */
export function titleWordsOf(titles: string[]): string[] {
  const words = new Set<string>();
  for (const t of titles) {
    const l = t.toLowerCase().replace(/[-_/]/g, " ");
    for (const phrase of ["full stack", "front end", "back end", "frontend", "backend", "fullstack", "mern", "mobile"]) if (l.includes(phrase)) words.add(phrase);
    for (const w of l.split(/[^a-z.+#]+/)) if (["developer", "engineer", "programmer", "software", "web", "node", "react", "javascript", "typescript"].includes(w)) words.add(w);
  }
  if (words.has("full stack")) words.add("fullstack").add("full-stack");
  return [...words];
}
