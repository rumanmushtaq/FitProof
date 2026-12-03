/**
 * Merge profile drafts from several resumes into one review list, and mark
 * which items already exist in the user's profile. Pure and deterministic.
 */
import { canonicalSlug, lookupSkill } from "@/lib/taxonomy";
import type { ImportPreview, ProfileDraft } from "@/lib/resume/schema";

/** The subset of the stored profile the merge needs. */
export interface ExistingProfile {
  basics: Partial<Record<keyof ProfileDraft["basics"], string | null>>;
  skills: { slug: string }[];
  experiences: { id: string; company: string; title: string; startDate: string; bullets: string[] }[];
  projects: { id: string; title: string; bullets: string[] }[];
  education: { id: string; institution: string; degree: string }[];
  certifications: { id: string; name: string }[];
}

const COMPANY_SUFFIX = /\b(inc|incorporated|ltd|limited|llc|llp|plc|pvt|private|corp|corporation|co|company|gmbh|sa|ag|bv|pte|technologies|technology|solutions)\b/g;
export const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const normCompany = (s: string) => norm(s).replace(COMPANY_SUFFIX, "").replace(/\s+/g, " ").trim();
const month = (d: string | null | undefined) => (d ? d.slice(0, 7) : "");

const tokens = (s: string) => new Set(norm(s).split(" ").filter((w) => w.length > 2));
function similar(a: string, b: string) {
  const A = tokens(a);
  const B = tokens(b);
  if (!A.size || !B.size) return norm(a) === norm(b);
  let inter = 0;
  for (const t of A) if (B.has(t)) inter++;
  return inter / (A.size + B.size - inter) >= 0.75;
}

/** Union of bullet lists, dropping near-duplicates (keeps the longer wording). */
export function mergeBullets(base: string[], extra: string[]): string[] {
  const out = [...base];
  for (const b of extra) {
    const i = out.findIndex((o) => similar(o, b));
    if (i === -1) out.push(b);
    else if (b.length > out[i].length && !base.includes(out[i])) out[i] = b;
  }
  return out;
}
const countNew = (existing: string[], incoming: string[]) => incoming.filter((b) => !existing.some((e) => similar(e, b))).length;

function sameRole(a: { company: string; title: string; startDate: string | null }, b: { company: string; title: string; startDate: string | null }) {
  const ca = normCompany(a.company);
  const cb = normCompany(b.company);
  if (ca && cb && ca !== cb) return false;
  if (month(a.startDate) && month(b.startDate)) return month(a.startDate) === month(b.startDate);
  return norm(a.title) === norm(b.title) && (!!ca || !!cb || !!norm(a.title));
}

const uniq = <T,>(xs: T[], key: (x: T) => string) => {
  const seen = new Set<string>();
  return xs.filter((x) => {
    const k = key(x);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};
const skillKey = (s: string) => lookupSkill(s)?.slug ?? canonicalSlug(s);

export function mergeDrafts(files: { name: string; draft: ProfileDraft }[], existing: ExistingProfile): Omit<ImportPreview, "files"> {
  /* basics: first non-empty value across files */
  const basics = {} as ProfileDraft["basics"];
  for (const k of ["fullName", "email", "phone", "location", "linkedinUrl", "githubUrl", "portfolioUrl", "currentTitle", "summary"] as const) {
    basics[k] = files.map((f) => f.draft.basics[k]).find((v) => v && v.trim()) ?? null;
  }
  const basicsFillable = (Object.keys(basics) as (keyof typeof basics)[]).filter((k) => basics[k] && !existing.basics[k]);

  /* experiences */
  type Exp = ImportPreview["experiences"][number];
  const exps: Exp[] = [];
  for (const f of files) {
    for (const e of f.draft.experiences) {
      const hit = exps.find((x) => sameRole(x, e));
      if (hit) {
        hit.bullets = mergeBullets(hit.bullets, e.bullets);
        hit.skills = uniq([...hit.skills, ...e.skills], skillKey);
        hit.sources = uniq([...hit.sources, f.name], (x) => x);
        hit.company ||= e.company;
        hit.location ??= e.location;
        hit.startDate ??= e.startDate;
        if (!hit.current) hit.endDate ??= e.endDate;
        if (e.title.length > hit.title.length && norm(e.title).includes(norm(hit.title))) hit.title = e.title;
      } else {
        exps.push({ ...e, bullets: mergeBullets([], e.bullets), key: `exp:${exps.length}`, sources: [f.name], existingId: null, selected: true, newBullets: 0 });
      }
    }
  }
  for (const e of exps) {
    const ex = existing.experiences.find((x) => sameRole({ ...x, startDate: x.startDate }, e));
    e.existingId = ex?.id ?? null;
    e.newBullets = ex ? countNew(ex.bullets, e.bullets) : e.bullets.length;
    e.selected = !ex || e.newBullets > 0;
  }

  /* projects */
  type Proj = ImportPreview["projects"][number];
  const projs: Proj[] = [];
  for (const f of files) {
    for (const p of f.draft.projects) {
      const hit = projs.find((x) => norm(x.title) === norm(p.title));
      if (hit) {
        hit.bullets = mergeBullets(hit.bullets, p.bullets);
        hit.skills = uniq([...hit.skills, ...p.skills], skillKey);
        hit.sources = uniq([...hit.sources, f.name], (x) => x);
        if (p.description.length > hit.description.length) hit.description = p.description;
        hit.githubUrl ??= p.githubUrl;
        hit.liveUrl ??= p.liveUrl;
      } else {
        projs.push({ ...p, bullets: mergeBullets([], p.bullets), key: `proj:${projs.length}`, sources: [f.name], existingId: null, selected: true, newBullets: 0 });
      }
    }
  }
  for (const p of projs) {
    const ex = existing.projects.find((x) => norm(x.title) === norm(p.title));
    p.existingId = ex?.id ?? null;
    p.newBullets = ex ? countNew(ex.bullets, p.bullets) : p.bullets.length;
    p.selected = !ex || p.newBullets > 0;
  }

  /* education & certifications */
  const eduKey = (e: { institution: string; degree: string }) => `${normCompany(e.institution)}|${norm(e.degree).slice(0, 12)}`;
  const education: ImportPreview["education"] = [];
  for (const f of files)
    for (const e of f.draft.education) {
      const hit = education.find(
        (x) =>
          eduKey(x) === eduKey(e) ||
          (!!x.institution &&
            normCompany(x.institution) === normCompany(e.institution) &&
            (similar(x.degree, e.degree) || (!!x.field && !!e.field && norm(x.field) === norm(e.field)) || (!!x.endDate && x.endDate === e.endDate))),
      );
      if (hit) {
        hit.field ??= e.field;
        hit.grade ??= e.grade;
        hit.startDate ??= e.startDate;
        hit.endDate ??= e.endDate;
        hit.sources = uniq([...hit.sources, f.name], (x) => x);
      } else education.push({ ...e, key: `edu:${education.length}`, sources: [f.name], existingId: null, selected: true });
    }
  for (const e of education) {
    const ex = existing.education.find((x) => eduKey(x) === eduKey(e) || (!!x.institution && normCompany(x.institution) === normCompany(e.institution)));
    e.existingId = ex?.id ?? null;
    e.selected = !ex;
  }

  const certifications: ImportPreview["certifications"] = [];
  for (const f of files)
    for (const c of f.draft.certifications) {
      const hit = certifications.find((x) => norm(x.name) === norm(c.name));
      if (hit) {
        hit.issuer ||= c.issuer;
        hit.issueDate ??= c.issueDate;
        hit.sources = uniq([...hit.sources, f.name], (x) => x);
      } else certifications.push({ ...c, key: `cert:${certifications.length}`, sources: [f.name], existingId: null, selected: true });
    }
  for (const c of certifications) {
    const ex = existing.certifications.find((x) => norm(x.name) === norm(c.name));
    c.existingId = ex?.id ?? null;
    c.selected = !ex;
  }

  /* skills: top-level lists plus anything named on a role or project */
  const have = new Set(existing.skills.map((s) => s.slug));
  const skillMap = new Map<string, ImportPreview["skills"][number]>();
  for (const f of files) {
    const names = [...f.draft.skills, ...f.draft.experiences.flatMap((e) => e.skills), ...f.draft.projects.flatMap((p) => p.skills)];
    for (const n of names) {
      const slug = skillKey(n);
      if (!slug) continue;
      const cur = skillMap.get(slug);
      if (cur) cur.sources = uniq([...cur.sources, f.name], (x) => x);
      else skillMap.set(slug, { name: lookupSkill(n)?.name ?? n, slug, existing: have.has(slug), selected: !have.has(slug), sources: [f.name] });
    }
  }

  return { basics, basicsFillable, skills: [...skillMap.values()], experiences: exps, projects: projs, education, certifications };
}
