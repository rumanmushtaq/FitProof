import type { ResumeDocument } from "./schema";
import type { SkillCategory } from "@/lib/taxonomy";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2021-03" → "Mar 2021"; "" → "" */
export function fmtMonth(ym: string): string {
  const m = ym.match(/^(\d{4})-(\d{2})/);
  return m ? `${MONTHS[Number(m[2]) - 1] ?? ""} ${m[1]}`.trim() : ym;
}
/** Year only: used for education and certifications, where month precision is rarely known. */
export function fmtYear(ym: string): string {
  return ym.match(/^(\d{4})/)?.[1] ?? "";
}
export function fmtYearRange(start: string, end: string): string {
  const s = fmtYear(start);
  const e = fmtYear(end);
  return s && e && s !== e ? `${s} – ${e}` : e || s;
}
export function fmtRange(start: string, end: string, current = true): string {
  const s = fmtMonth(start);
  const e = end ? fmtMonth(end) : current ? "Present" : "";
  return [s, e].filter(Boolean).join(" – ");
}

/** Only what will actually appear on the exported resume, in order. */
export function visibleSections(doc: ResumeDocument) {
  return doc.order.filter((k) => {
    switch (k) {
      case "summary":
        return doc.summary.include && !!doc.summary.text.trim();
      case "skills":
        return doc.skills.include && doc.skills.groups.some((g) => g.items.some((i) => i.include));
      case "experience":
        return doc.experience.include && doc.experience.items.some((i) => i.include);
      case "projects":
        return doc.projects.include && doc.projects.items.some((i) => i.include);
      case "education":
        return doc.education.include && doc.education.items.some((i) => i.include);
      case "certifications":
        return doc.certifications.include && doc.certifications.items.some((i) => i.include);
    }
  });
}

export const SECTION_TITLE: Record<ResumeDocument["order"][number], string> = {
  summary: "Summary",
  skills: "Skills",
  experience: "Experience",
  projects: "Projects",
  education: "Education",
  certifications: "Certifications",
};

/** Plain text of the visible resume (used for keyword coverage and ATS checks). */
export function resumeToText(doc: ResumeDocument): string {
  const out: string[] = [doc.basics.name, doc.basics.headline, [doc.basics.email, doc.basics.phone, doc.basics.location].filter(Boolean).join(" | ")];
  for (const k of visibleSections(doc)) {
    out.push("", SECTION_TITLE[k].toUpperCase());
    if (k === "summary") out.push(doc.summary.text);
    if (k === "skills") for (const g of doc.skills.groups) {
      const items = g.items.filter((i) => i.include).map((i) => i.name);
      if (items.length) out.push(`${g.label}: ${items.join(", ")}`);
    }
    if (k === "experience") for (const e of doc.experience.items.filter((i) => i.include)) {
      out.push(`${e.title} | ${e.company}${e.location ? ` | ${e.location}` : ""} | ${fmtRange(e.startDate, e.endDate)}`);
      for (const b of e.bullets.filter((b) => b.include)) out.push(`- ${b.text}`);
    }
    if (k === "projects") for (const x of doc.projects.items.filter((i) => i.include)) {
      out.push(`${x.title}${x.skills.length ? ` | ${x.skills.join(", ")}` : ""}`);
      if (x.description) out.push(x.description);
      for (const b of x.bullets.filter((b) => b.include)) out.push(`- ${b.text}`);
    }
    if (k === "education") for (const e of doc.education.items.filter((i) => i.include)) {
      out.push(`${e.degree}${e.field ? ` in ${e.field}` : ""} | ${e.institution} | ${fmtYearRange(e.startDate, e.endDate)}`);
    }
    if (k === "certifications") for (const c of doc.certifications.items.filter((i) => i.include)) {
      out.push(`${c.name}${c.issuer ? ` | ${c.issuer}` : ""}${c.issueDate ? ` | ${fmtYear(c.issueDate)}` : ""}`);
    }
  }
  return out.filter((l) => l !== undefined).join("\n").trim();
}

/** Every included skill as one flat list, skills the job asks for first. Used by the skills grid. */
export function flatSkills(doc: ResumeDocument): { name: string; matched: boolean }[] {
  const all = doc.skills.groups.flatMap((g) => g.items.filter((i) => i.include).map((i) => ({ name: i.name, matched: i.matched })));
  return [...all.filter((i) => i.matched), ...all.filter((i) => !i.matched)];
}

/** Split a list into rows of `n` for grid layouts. */
export function chunk<T>(items: T[], n: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += n) rows.push(items.slice(i, i + n));
  return rows;
}

export const stripProtocol = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "");

/** How the resume groups skills, by catalog category. */
export const SKILL_GROUPS: { label: string; cats: SkillCategory[] }[] = [
  { label: "Languages", cats: ["language"] },
  { label: "Frameworks & libraries", cats: ["framework"] },
  { label: "Databases", cats: ["database"] },
  { label: "Cloud & DevOps", cats: ["cloud"] },
  { label: "Tools", cats: ["tool"] },
  { label: "Practices", cats: ["practice", "domain"] },
  { label: "Other", cats: ["other"] },
  { label: "Soft skills", cats: ["soft"] },
];
export const skillGroupLabel = (cat: SkillCategory) => SKILL_GROUPS.find((g) => g.cats.includes(cat))?.label ?? "Other";
