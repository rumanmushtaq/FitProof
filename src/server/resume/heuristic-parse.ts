/**
 * Rule-based resume parser: turns resume plain text into a ProfileDraft.
 *
 * Used when no AI provider is configured, and as a recall safety net for
 * skills. It never invents content: every field is copied from the text.
 * Anything it cannot find stays empty/null for the user to fill in review.
 */
import { findSkillsInText, lookupSkill } from "@/lib/taxonomy";
import type { DraftCertification, DraftEducation, DraftExperience, DraftProject, ProfileDraft } from "@/lib/resume/schema";

type Section = "header" | "summary" | "experience" | "projects" | "education" | "skills" | "certifications" | "other";

const HEADINGS: [Exclude<Section, "header">, RegExp][] = [
  ["summary", /^(professional |career |personal )?(summary|profile|about me|about|objective|career objective|overview|introduction)$/],
  ["experience", /^((work|professional|employment|relevant|industry) )?(experience|history|employment)( history)?$|^work$|^career history$/],
  ["projects", /^((key|personal|academic|selected|notable|side|technical|relevant) )?projects?( experience| portfolio)?$|^portfolio$/],
  ["education", /^(education|academic background|academics|academic qualifications?|qualifications|education (and|&) training)$/],
  ["skills", /^((technical|core|key|professional|relevant) )?(skills|competencies|technologies|tech stack|toolbox|technical proficienc(y|ies)|skills (and|&) (tools|technologies|expertise|abilities))$|^tools( (and|&) technologies)?$/],
  ["certifications", /^(certifications?|licen[cs]es?( (and|&) certifications?)?|certificates|courses( (and|&) certifications?)?|training( (and|&) certifications?)?)$/],
  ["other", /^(languages|interests|hobbies|awards( (and|&) honou?rs)?|honou?rs|achievements|publications|references|volunteer(ing)?( experience)?|activities|extra-?curricular( activities)?|declaration|personal (details|information))$/],
];

const BULLET_RE = /^\s*(?:[•●▪◦‣∙○■□➢➤►▶✓✔\-*–—·]|\d{1,2}[.)])\s+/;
const MONTH =
  "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
const DATE = `(?:${MONTH}\\s*'?,?\\s*\\d{2,4}|\\d{1,2}\\s*[/.-]\\s*\\d{4}|\\d{4}\\s*[/.-]\\s*\\d{1,2}|\\d{4})`;
const RANGE_RE = new RegExp(`(${DATE})\\s*(?:-|–|—|to|until|till)\\s*(${DATE}|present|current|now|ongoing|today|date)`, "i");
const SINGLE_DATE_RE = new RegExp(`(${DATE})`, "i");
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const ROLE_WORDS =
  /\b(engineer|developer|programmer|manager|intern|internship|analyst|designer|lead|architect|consultant|specialist|scientist|administrator|officer|director|head|associate|executive|coordinator|founder|co-founder|cto|ceo|cfo|vp|president|technician|trainee|assistant|representative|researcher|teacher|lecturer|instructor|tester|qa|sre|devops|writer|editor|accountant|strategist|owner|freelancer|contractor|supervisor|advisor|partner|member)\b/i;
const DEGREE_RE =
  /\b(bachelor'?s?|master'?s?|ph\.?\s?d|doctorate|doctor of|b\.?\s?sc?\b|m\.?\s?sc?\b|b\.?\s?e\b|m\.?\s?e\b|b\.?\s?tech|m\.?\s?tech|b\.?\s?a\b|m\.?\s?a\b|mba|bba|bcs|mcs|associate'?s? degree|diploma|a[- ]levels?|o[- ]levels?|intermediate|matriculation|matric|hssc|ssc|f\.?\s?sc|high school|secondary school|certificate in)\b/i;
const INSTITUTION_RE = /\b(university|universiteit|college|institute|institution|school|academy|polytechnic|faculty|campus)\b/i;

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_RE = /(?:\+?\d[\d\s().-]{7,}\d)/;
const URL_RE = /\b((?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s,;|)]*)?)/gi;

/* ------------------------------------------------------------------ utils */

const clean = (l: string) => l.replace(/\s+/g, " ").trim();
const stripBullet = (l: string) => clean(l.replace(BULLET_RE, ""));
const isBullet = (l: string) => BULLET_RE.test(l);
const isUrlOnly = (l: string) => /^(https?:\/\/)?(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(l.trim());

function headingOf(line: string): Exclude<Section, "header"> | null {
  const t = line
    .replace(/[:|_=~#*]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  if (!t || t.length > 45) return null;
  for (const [sec, re] of HEADINGS) if (re.test(t)) return sec;
  return null;
}

/** "Jan 2020" / "01/2020" / "2020" / "Present" → "YYYY-MM" | null (null for present). */
export function parseDate(raw: string): string | null {
  const s = raw.trim().toLowerCase();
  if (/present|current|now|ongoing|today|date/.test(s)) return null;
  let m = s.match(new RegExp(`(${MONTH})\\s*'?,?\\s*(\\d{2,4})`, "i"));
  if (m) {
    const mi = MONTHS.indexOf(m[1].slice(0, 3)) + 1;
    let y = Number(m[2]);
    if (y < 100) y += y > 50 ? 1900 : 2000;
    return `${y}-${String(mi).padStart(2, "0")}`;
  }
  m = s.match(/(\d{1,2})\s*[/.-]\s*(\d{4})/);
  if (m && Number(m[1]) >= 1 && Number(m[1]) <= 12) return `${m[2]}-${m[1].padStart(2, "0")}`;
  m = s.match(/(\d{4})\s*[/.-]\s*(\d{1,2})/);
  if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12) return `${m[1]}-${m[2].padStart(2, "0")}`;
  m = s.match(/(19|20)\d{2}/);
  if (m) return `${m[0]}-01`;
  return null;
}

function findRange(text: string): { start: string | null; end: string | null; current: boolean; match: string } | null {
  const m = text.match(RANGE_RE);
  if (!m) return null;
  const end = parseDate(m[2]);
  return { start: parseDate(m[1]), end, current: end === null, match: m[0] };
}

function urls(text: string) {
  const out: string[] = [];
  for (const m of text.replace(new RegExp(EMAIL_RE.source, "gi"), " ").matchAll(URL_RE)) {
    const u = m[1];
    if (EMAIL_RE.test(u) || !/[a-z]/i.test(u) || /^\d/.test(u)) continue;
    if (!/\.(com|io|dev|me|org|net|app|co|ai|tech|site|page|xyz|pk|in|uk|de)\b/i.test(u) && !/github|linkedin|gitlab|vercel|netlify/i.test(u)) continue;
    out.push(u.startsWith("http") ? u : `https://${u}`);
  }
  return out;
}

/**
 * Split section lines into entries. A new entry starts at a header-like line
 * (not a bullet, short, not a sentence) that follows content lines, or at a
 * second date range.
 */
type Entry = { header: string[]; body: string[]; /** indices of body lines that had a bullet marker */ bulletIdx: number[] };
function splitEntries(lines: string[]): Entry[] {
  const entries: Entry[] = [];
  let cur: Entry | null = null;
  let curHasDate = false;
  for (const raw of lines) {
    const line = clean(raw);
    if (!line) continue;
    const bullet = isBullet(raw);
    const linkLine = isUrlOnly(line) || /^(github|gitlab|live|demo|link|url|website|repo)\s*:/i.test(line);
    const headerLike = !bullet && !linkLine && line.length <= 110 && !/[.;]$/.test(line) && !/^[a-z]/.test(line);
    const hasDate = RANGE_RE.test(line);
    const startNew = !cur || (headerLike && cur.body.length > 0) || (hasDate && curHasDate && cur.body.length > 0) || (hasDate && curHasDate && cur.header.length >= 3);
    if (startNew) {
      cur = { header: [], body: [], bulletIdx: [] };
      curHasDate = false;
      entries.push(cur);
    }
    if (bullet || (!headerLike && cur!.header.length > 0)) {
      const text = stripBullet(line);
      // PDF extraction breaks long bullets over lines: join continuations.
      const prev = cur!.body.at(-1);
      if (!bullet && prev && !isUrlOnly(text) && !isUrlOnly(prev) && !/[.!?]$/.test(prev) && /^[a-z(]/.test(text)) cur!.body[cur!.body.length - 1] = `${prev} ${text}`;
      else {
        if (bullet) cur!.bulletIdx.push(cur!.body.length);
        cur!.body.push(text);
      }
    } else {
      cur!.header.push(line);
    }
    if (hasDate) curHasDate = true;
  }
  return entries.filter((e) => e.header.length || e.body.length);
}

function splitParts(s: string) {
  return s
    .split(/\s*(?:\||•|·|–|—|\s-\s|,\s(?=[A-Z])|\t|\sat\s|\s@\s)\s*/)
    .map(clean)
    .filter((p) => p.length > 1);
}

/* --------------------------------------------------------------- sections */

function parseExperience(lines: string[]): DraftExperience[] {
  const out: DraftExperience[] = [];
  for (const e of splitEntries(lines)) {
    const headerText = e.header.join(" | ");
    const range = findRange(headerText) ?? findRange(e.body.slice(0, 1).join(" "));
    const parts = splitParts(headerText.replace(range?.match ?? "\u0000", " ").replace(/\(\s*\)/g, ""))
      .map((p) => p.replace(/^[,|()\s]+|[,|()\s]+$/g, ""))
      .map((p) => (p.split("(").length > p.split(")").length ? `${p})` : p)) // "Devorbis (Denmark-based)" keeps its ")"
      .filter((p) => p && p.replace(new RegExp(DATE, "gi"), "").replace(/[\s/.,\-–—]+/g, "").length >= 2);
    const titleIdx = parts.findIndex((p) => ROLE_WORDS.test(p));
    const title = titleIdx >= 0 ? parts[titleIdx] : (parts[0] ?? "");
    const rest = parts.filter((_, i) => i !== (titleIdx >= 0 ? titleIdx : 0));
    const isLocation = (p: string) => /\b(remote|hybrid|on-?site)\b/i.test(p) || /^[A-Z][a-zA-Z .]+,\s*[A-Z][a-zA-Z .]+$/.test(p);
    const company = rest.find((p) => !isLocation(p)) ?? "";
    const location = rest.find((p) => p !== company && isLocation(p)) ?? null;
    if (!title && !company) continue;
    const text = [headerText, ...e.body].join("\n");
    out.push({
      company: company.slice(0, 160),
      title: title.slice(0, 160),
      location: location?.slice(0, 120) ?? null,
      startDate: range?.start ?? null,
      endDate: range?.current ? null : (range?.end ?? null),
      current: range?.current ?? false,
      bullets: e.body.filter((b) => b.length > 3).map((b) => b.slice(0, 600)).slice(0, 30),
      skills: findSkillsInText(text).map((s) => s.name),
    });
  }
  return out;
}

/* ------------------------------------------ projects nested inside roles */

const NESTED_PROJECT_RE = /^\s*project\s*[:–—-]\s*/i;
const DOMAIN_RE = /^(https?:\/\/)?(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i;

/** "Next.js | NestJS | TypeScript": a line that only lists technologies. */
const isTechLine = (l: string) => {
  const parts = l.split(/\s*\|\s*/);
  return parts.length >= 2 && parts.every((p) => p.length > 0 && p.length <= 40) && !/[.;]$/.test(l);
};

/**
 * Prose lines → bullets. Resumes exported from Word or Docs often lose their
 * bullet markers, and PDF text breaks long bullets over lines: a line joins the
 * one before it when that one did not end a sentence and was a full-width line
 * or the new line starts in lower case.
 */
function proseBullets(lines: string[]): string[] {
  const out: string[] = [];
  for (const raw of lines) {
    const text = stripBullet(raw);
    if (!text) continue;
    const prev = out.at(-1);
    if (!isBullet(raw) && prev && !/[.!?]$/.test(prev) && (prev.length >= 90 || /^[a-z(]/.test(text))) out[out.length - 1] = `${prev} ${text}`;
    else out.push(text);
  }
  return out.filter((b) => b.length > 3).map((b) => b.slice(0, 600));
}

/** "Project: QAgent, AI Website Testing Platform (qagent.insigniabiz.com)" + tech line + bullets. */
function parseNestedProject(lines: string[]): DraftProject | null {
  let head = clean(lines[0].replace(NESTED_PROJECT_RE, ""));
  let link: string | null = null;
  let note = "";
  const paren = head.match(/\s*\(([^()]+)\)\s*$/);
  if (paren) {
    head = head.slice(0, paren.index).trim();
    if (DOMAIN_RE.test(paren[1].trim())) link = paren[1].trim().startsWith("http") ? paren[1].trim() : `https://${paren[1].trim()}`;
    else note = paren[1].trim();
  }
  const comma = head.indexOf(", ");
  const title = (comma > 0 ? head.slice(0, comma) : head).trim();
  if (!title) return null;
  const description = [comma > 0 ? head.slice(comma + 2) : "", note].filter(Boolean).join(" · ");
  const rest = lines.slice(1);
  const techIdx = rest.findIndex((l) => isTechLine(clean(l)));
  const tech = techIdx >= 0 && techIdx <= 1 ? clean(rest[techIdx]).split(/\s*\|\s*/) : [];
  const body = rest.filter((_, i) => !(techIdx >= 0 && techIdx <= 1 && i === techIdx));
  // A product name is not a skill: "Swift CRM" does not mean Swift was used.
  const inTitle = (name: string) => new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(title);
  const found = findSkillsInText(body.join("\n")).map((s) => s.name).filter((n) => !inTitle(n));
  const skills = new Set([...tech.map((t) => lookupSkill(t)?.name ?? t), ...found]);
  return {
    title: title.slice(0, 160),
    description: description.slice(0, 2000),
    bullets: proseBullets(body).slice(0, 30),
    skills: [...skills].slice(0, 40),
    githubUrl: link && /github|gitlab/i.test(link) ? link : null,
    liveUrl: link && !/github|gitlab/i.test(link) ? link : null,
  };
}

/**
 * Some resumes list projects inside each job: "Title | Company  Feb 2026 - Present",
 * then "Project: …" blocks with a tech line and bullets. Each block becomes a
 * project, and its bullets and technologies also belong to the role it sits in.
 * Returns null when the section has no such blocks, so the usual parser runs.
 */
function parseRolesWithProjects(lines: string[]): { experiences: DraftExperience[]; projects: DraftProject[] } | null {
  if (!lines.some((l) => NESTED_PROJECT_RE.test(l))) return null;
  type Group = { header: string[]; intro: string[]; projects: string[][] };
  const groups: Group[] = [];
  let project: string[] | null = null;
  for (const raw of lines) {
    const line = clean(raw);
    if (!line) continue;
    const roleHeader = !isBullet(raw) && line.length <= 140 && RANGE_RE.test(line) && !NESTED_PROJECT_RE.test(line);
    if (roleHeader) {
      groups.push({ header: [line], intro: [], projects: [] });
      project = null;
    } else if (NESTED_PROJECT_RE.test(line)) {
      if (!groups.length) groups.push({ header: [], intro: [], projects: [] });
      project = [line];
      groups.at(-1)!.projects.push(project);
    } else if (project) project.push(raw);
    else if (groups.length) groups.at(-1)!.intro.push(raw);
  }
  const experiences: DraftExperience[] = [];
  const projects: DraftProject[] = [];
  for (const g of groups) {
    const own = g.projects.map(parseNestedProject).filter((p): p is DraftProject => !!p);
    projects.push(...own);
    if (!g.header.length) continue;
    const [role] = parseExperience(g.header);
    if (!role) continue;
    const bullets = [...proseBullets(g.intro), ...own.flatMap((p) => p.bullets)];
    const skills = new Set([...role.skills, ...findSkillsInText(g.intro.join("\n")).map((s) => s.name), ...own.flatMap((p) => p.skills)]);
    experiences.push({ ...role, bullets: bullets.slice(0, 30), skills: [...skills].slice(0, 40) });
  }
  return { experiences, projects };
}

function parseProjects(lines: string[]): DraftProject[] {
  const out: DraftProject[] = [];
  for (const e of splitEntries(lines)) {
    const first = e.header[0] ?? e.body[0];
    if (!first) continue;
    // "Title | React, Node" or "Title (React, Node)" or "Title - short description"
    const tech = first.match(/\(([^)]+)\)\s*$/)?.[1] ?? first.split(/\s*\|\s*/).slice(1).join(", ");
    const title = clean(first.replace(/\(([^)]+)\)\s*$/, "").split(/\s*\|\s*|\s[-–—]\s/)[0]).replace(/[:]$/, "");
    if (!title || title.length > 120) continue;
    const text = [...e.header, ...e.body].join("\n");
    const links = urls(text);
    const body = (e.header.length ? e.body : e.body.slice(1)).filter((l) => !isUrlOnly(l) && !/^(github|gitlab|live|demo|link|url|website|repo)\s*:/i.test(l));
    const extraHeader = e.header.slice(1).filter((h) => !urls(h).length && !RANGE_RE.test(h));
    // A description is prose that isn't a bullet: the rest of the title line, extra header lines,
    // or (for paragraph-style resumes) a first body line that isn't a bullet.
    const firstIsProse = e.header.length > 0 && !e.bulletIdx.includes(0) && body.length > 1;
    const description = [first.split(/\s[-–—]\s/).slice(1).join(" - "), ...extraHeader].filter(Boolean).join(" ").slice(0, 2000);
    const skills = new Set([...findSkillsInText(text).map((s) => s.name), ...tech.split(/[,/]/).map((t) => lookupSkill(t)?.name).filter((x): x is string => !!x)]);
    out.push({
      title: title.slice(0, 160),
      description: description || (firstIsProse ? body[0].slice(0, 2000) : ""),
      bullets: (description || !firstIsProse ? body : body.slice(1)).map((b) => b.slice(0, 600)).slice(0, 30),
      skills: [...skills],
      githubUrl: links.find((u) => /github|gitlab/i.test(u)) ?? null,
      liveUrl: links.find((u) => !/github|gitlab|linkedin/i.test(u)) ?? null,
    });
  }
  return out;
}

function parseEducation(lines: string[]): DraftEducation[] {
  const out: DraftEducation[] = [];
  const blocks: string[][] = [];
  let cur: string[] = [];
  for (const raw of lines) {
    const l = stripBullet(raw);
    if (!l) continue;
    const startsNew = (DEGREE_RE.test(l) && cur.some((c) => DEGREE_RE.test(c))) || (INSTITUTION_RE.test(l) && cur.some((c) => INSTITUTION_RE.test(c)));
    if (startsNew) {
      blocks.push(cur);
      cur = [];
    }
    cur.push(l);
  }
  if (cur.length) blocks.push(cur);
  for (const b of blocks) {
    const text = b.join(" | ");
    const parts = splitParts(text.replace(RANGE_RE, " ").replace(/\b(19|20)\d{2}\b/g, " "))
      .map((p) => p.replace(/^[\s,;|()-]+|[\s,;|()-]+$/g, ""))
      .filter(Boolean);
    const degreePart = parts.find((p) => DEGREE_RE.test(p)) ?? "";
    const instPart = parts.find((p) => INSTITUTION_RE.test(p) && p !== degreePart) ?? "";
    if (!degreePart && !instPart) continue;
    const range = findRange(text);
    const years = [...text.matchAll(/\b(19|20)\d{2}\b/g)].map((m) => m[0]);
    // "Bachelor of Science in Computer Science" → degree "Bachelor of Science", field "Computer Science"
    const fieldMatch = degreePart.match(/\s(?:in)\s+([A-Za-z&,. ]{3,80})$/i);
    const grade = text.match(/\b(?:cgpa|gpa|grade|percentage|marks)\s*[:\-]?\s*([\d.]+(?:\s*\/\s*[\d.]+)?%?)/i)?.[1] ?? null;
    out.push({
      institution: instPart.slice(0, 200),
      degree: (fieldMatch ? degreePart.slice(0, fieldMatch.index) : degreePart).trim().slice(0, 160),
      field: fieldMatch?.[1]?.trim().slice(0, 160) ?? null,
      startDate: range?.start ?? (years.length > 1 ? `${years[0]}-01` : null),
      endDate: range ? range.end : years.length ? `${years.at(-1)}-01` : null,
      grade,
    });
  }
  return out;
}

function parseCertifications(lines: string[]): DraftCertification[] {
  const out: DraftCertification[] = [];
  for (const raw of lines) {
    const l = stripBullet(raw);
    if (l.length < 4 || l.length > 220) continue;
    const date = l.match(SINGLE_DATE_RE)?.[1];
    const noDate = clean(l.replace(date ?? "\u0000", "").replace(/[(),|–—-]+\s*$/, ""));
    // Prefer the strongest separator present: "|" beats dashes, which beat commas.
    const sep = [/\s*\|\s*/, /\s+(?:–|—|-)\s+/, /\s+(?:issued by|by|from)\s+/i, /,\s+/].find((re) => re.test(noDate));
    const m = sep ? noDate.match(new RegExp(`^(.*?)${sep.source}(.+?)(?:${sep.source}.*)?$`, sep.flags)) : null;
    const name = (m ? m[1] : noDate).replace(/[(),|]+$/, "").trim();
    const issuer = (m ? m[2] : "").replace(/[(),|]+$/, "").trim();
    if (name.length < 3) continue;
    out.push({ name: name.slice(0, 200), issuer: issuer.slice(0, 160), issueDate: date ? parseDate(date) : null });
  }
  return out;
}

function parseSkillsSection(lines: string[]): string[] {
  const out: string[] = [];
  for (const raw of lines) {
    // "Languages: Python, Go" or "Data, AI & Web3: PostgreSQL" → drop the label
    const l = stripBullet(raw).replace(/^[A-Za-z0-9 ,&/]{2,40}:\s*/, "");
    for (const item of l.split(/\s*[,;|•·]\s*|\s{2,}|\s\/\s/)) {
      // Trailing dots and stray brackets go; "JavaScript (ES6+)" keeps its own.
      let t = item.replace(/^(and|&)\s+/i, "").replace(/\.+$/, "").trim();
      while (t.endsWith("(") || (t.endsWith(")") && t.split(")").length > t.split("(").length)) t = t.slice(0, -1).trim();
      if (t.length < 1 || t.length > 40 || t.split(" ").length > 4) continue;
      out.push(lookupSkill(t)?.name ?? t);
    }
  }
  return out;
}

/* --------------------------------------------------------------- entry */

export function heuristicParseResume(text: string): { draft: ProfileDraft; warnings: string[] } {
  const lines = text.replace(/\r/g, "").split("\n");
  const sections: Record<Section, string[]> = { header: [], summary: [], experience: [], projects: [], education: [], skills: [], certifications: [], other: [] };
  let cur: Section = "header";
  for (const line of lines) {
    const h = headingOf(line);
    if (h) {
      cur = h;
      continue;
    }
    sections[cur].push(line);
  }

  const headerText = sections.header.join("\n");
  const all = text;
  const email = all.match(EMAIL_RE)?.[0] ?? null;
  const phone = headerText.match(PHONE_RE)?.[0]?.trim() ?? null;
  const links = urls(headerText + "\n" + all.slice(0, 1500));
  const headerLines = sections.header.map(clean).filter(Boolean);
  const nameLine = headerLines
    .slice(0, 5)
    .map((l) => l.split(/\s*[|,]\s*/)[0])
    .find((l) => /^[A-Za-z][A-Za-z.'-]+(?:\s+[A-Za-z][A-Za-z.'-]+){1,3}$/.test(l) && !ROLE_WORDS.test(l));
  // "Full-Stack Software Engineer | TypeScript | Next.js | …": only the first part has to look like a title.
  const titleLine = headerLines.slice(0, 6).find((l) => l !== nameLine && !EMAIL_RE.test(l) && ROLE_WORDS.test(l.split(/\s*[|•·]\s*/)[0]) && l.split(/\s*[|•·]\s*/)[0].length < 90);
  const locationLine = headerLines
    .flatMap((l) => l.split(/\s*[|•·]\s*/))
    .find((p) => /^[A-Z][a-zA-Z .]+,\s*[A-Z][a-zA-Z .]+$/.test(p.trim()) && !ROLE_WORDS.test(p));
  // Header text that isn't contact info and appears before any section is often the summary.
  const summaryText =
    sections.summary.map(clean).filter(Boolean).join(" ") ||
    headerLines.filter((l) => l.length > 120).join(" ");

  const nested = parseRolesWithProjects(sections.experience);
  const sectionSkills = parseSkillsSection(sections.skills);
  // A skill named only inside a product name ("Swift CRM") is not a skill the person used.
  const productNames = (nested?.projects ?? []).map((p) => p.title);
  const named = (skill: string) => new RegExp(`\\b${skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi");
  const onlyInProductNames = (skill: string) => {
    const inNames = productNames.reduce((n, t) => n + (t.match(named(skill))?.length ?? 0), 0);
    const inText = all.match(named(skill))?.length ?? 0;
    // Each product name usually appears twice: in its heading and in a bullet that names it.
    return inNames > 0 && inText <= inNames * 2;
  };
  const textSkills = findSkillsInText(all).map((s) => s.name).filter((n) => !onlyInProductNames(n));
  const seen = new Set<string>();
  const skills = [...sectionSkills, ...textSkills].filter((s) => {
    const k = (lookupSkill(s)?.slug ?? s.toLowerCase()).trim();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  const draft: ProfileDraft = {
    basics: {
      fullName: nameLine ?? null,
      email,
      phone,
      location: locationLine?.trim() ?? null,
      linkedinUrl: links.find((u) => /linkedin\.com/i.test(u)) ?? null,
      githubUrl: links.find((u) => /github\.com/i.test(u)) ?? null,
      portfolioUrl: links.find((u) => !/linkedin|github/i.test(u)) ?? null,
      currentTitle: titleLine?.split(/\s*[|•·]\s*/)[0]?.slice(0, 120) ?? null,
      summary: summaryText ? summaryText.slice(0, 2000) : null,
    },
    skills: skills.slice(0, 150),
    experiences: (nested?.experiences ?? parseExperience(sections.experience)).slice(0, 30),
    projects: [...(nested?.projects ?? []), ...parseProjects(sections.projects)].slice(0, 40),
    education: parseEducation(sections.education).slice(0, 15),
    certifications: parseCertifications(sections.certifications).slice(0, 40),
  };

  const warnings: string[] = [];
  if (!sections.experience.length && !sections.projects.length) warnings.push("No Experience or Projects heading was found. Check the items below.");
  const noDates = draft.experiences.filter((e) => !e.startDate).length;
  if (noDates) warnings.push(`${noDates} role${noDates > 1 ? "s have" : " has"} no start date. Add it before importing.`);
  return { draft, warnings };
}
