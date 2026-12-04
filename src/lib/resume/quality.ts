/**
 * Resume Quality (ATS) Score: deterministic checks on what will actually be
 * exported. Separate from the job match score and never combined with it.
 * Runs in the browser (live in the editor) and on the server.
 */
import type { ResumeDocument } from "./schema";

export const QUALITY_VERSION = "resume-quality@1.0.0";

export type CheckStatus = "pass" | "warn" | "fail";
export interface QualityIssue {
  where: string;
  text?: string;
  fix: string;
}
export interface QualityCheck {
  id: string;
  label: string;
  weight: number;
  status: CheckStatus;
  summary: string;
  issues: QualityIssue[];
}
export interface QualityReport {
  version: string;
  score: number;
  checks: QualityCheck[];
}

const CREDIT: Record<CheckStatus, number> = { pass: 1, warn: 0.5, fail: 0 };

const WEAK_OPENERS = [
  "responsible for",
  "worked on",
  "working on",
  "helped",
  "helping",
  "assisted",
  "involved in",
  "duties included",
  "tasked with",
  "in charge of",
  "participated in",
  "was part of",
  "handled",
];
const STOP = new Set(
  "a an and the of to in for on with by at from as or is are was were be been this that these those it its into over under using use used via per our their my your we i".split(" "),
);
const words = (s: string) => s.toLowerCase().match(/[a-z][a-z+#.-]*/g) ?? [];
const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const clip = (s: string, n = 90) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const HAS_NUMBER = /\d|\b(one|two|three|four|five|six|seven|eight|nine|ten|dozens?|hundreds?|thousands?|millions?)\b/i;
// Emoji, pictographs, decorative stars/arrows and box-drawing: risky for parsers.
const RISKY_CHARS = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2190}-\u{21FF}\u{2500}-\u{25FF}\u{2B00}-\u{2BFF}]/u;

interface VisibleBullet {
  where: string;
  text: string;
}

function visibleBullets(doc: ResumeDocument): VisibleBullet[] {
  const out: VisibleBullet[] = [];
  if (doc.experience.include) {
    for (const e of doc.experience.items) {
      if (!e.include) continue;
      for (const b of e.bullets) if (b.include && b.text.trim()) out.push({ where: `${e.title} · ${e.company}`, text: b.text.trim() });
    }
  }
  if (doc.projects.include) {
    for (const p of doc.projects.items) {
      if (!p.include) continue;
      for (const b of p.bullets) if (b.include && b.text.trim()) out.push({ where: `Project · ${p.title}`, text: b.text.trim() });
    }
  }
  return out;
}

function check(id: string, label: string, weight: number, issues: QualityIssue[], failWhen: (n: number) => boolean, okSummary: string, badSummary: (n: number) => string): QualityCheck {
  const n = issues.length;
  return { id, label, weight, status: n === 0 ? "pass" : failWhen(n) ? "fail" : "warn", summary: n === 0 ? okSummary : badSummary(n), issues };
}

export function checkResumeQuality(doc: ResumeDocument, now = new Date()): QualityReport {
  const bullets = visibleBullets(doc);
  const roles = doc.experience.include ? doc.experience.items.filter((e) => e.include) : [];
  const projects = doc.projects.include ? doc.projects.items.filter((p) => p.include) : [];
  const summaryText = doc.summary.include ? doc.summary.text.trim() : "";
  const checks: QualityCheck[] = [];

  /* contact ------------------------------------------------------------- */
  {
    const b = doc.basics;
    const issues: QualityIssue[] = [];
    if (!b.name.trim()) issues.push({ where: "Header", fix: "Add your full name." });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email.trim())) issues.push({ where: "Header", fix: "Add a valid email address so recruiters can reach you." });
    if (!b.phone.trim()) issues.push({ where: "Header", fix: "Add a phone number." });
    if (!b.location.trim()) issues.push({ where: "Header", fix: "Add your city and country; many recruiters filter by location." });
    const critical = !b.name.trim() || !b.email.trim();
    checks.push({ ...check("contact", "Contact details", 10, issues, () => critical, "Name, email, phone and location are all present.", (n) => `${n} contact detail${n > 1 ? "s" : ""} missing.`) });
  }

  /* sections ------------------------------------------------------------ */
  {
    const issues: QualityIssue[] = [];
    if (!roles.length && !projects.length) issues.push({ where: "Resume", fix: "Show at least one role or project. Recruiters and parsers look for an Experience section first." });
    if (!(doc.skills.include && doc.skills.groups.some((g) => g.items.some((i) => i.include)))) issues.push({ where: "Skills", fix: "Turn on the Skills section; parsers match keywords there." });
    if (!(doc.education.include && doc.education.items.some((i) => i.include))) issues.push({ where: "Education", fix: "Add an Education section if you have any degree, diploma or course." });
    checks.push(check("sections", "Standard sections", 10, issues, () => !roles.length && !projects.length, "Experience, skills and education are all present.", (n) => `${n} standard section${n > 1 ? "s" : ""} missing.`));
  }

  /* dates --------------------------------------------------------------- */
  {
    const issues: QualityIssue[] = [];
    const nowYm = now.toISOString().slice(0, 7);
    for (const r of roles) {
      const where = `${r.title} · ${r.company}`;
      if (!r.startDate) issues.push({ where, fix: "Add a start date. Missing dates make parsers guess your experience." });
      else if (r.startDate.slice(0, 7) > nowYm) issues.push({ where, fix: "The start date is in the future." });
      if (r.startDate && r.endDate && r.endDate < r.startDate) issues.push({ where, fix: "The end date is before the start date." });
    }
    const dated = roles.filter((r) => r.startDate).map((r) => ({ r, s: r.startDate.slice(0, 7), e: (r.endDate || nowYm).slice(0, 7) })).sort((a, b) => (a.s < b.s ? -1 : 1));
    for (let i = 1; i < dated.length; i++) {
      const prevEnd = dated.slice(0, i).reduce((m, d) => (d.e > m ? d.e : m), dated[0].e);
      const months = (Number(dated[i].s.slice(0, 4)) - Number(prevEnd.slice(0, 4))) * 12 + Number(dated[i].s.slice(5, 7)) - Number(prevEnd.slice(5, 7));
      if (months > 6) issues.push({ where: `${dated[i].r.title} · ${dated[i].r.company}`, fix: `There is a ${months}-month gap before this role. Be ready to explain it, or show a project from that time.` });
    }
    const hard = issues.some((i) => !i.fix.startsWith("There is"));
    checks.push(check("dates", "Dates", 10, issues, () => hard, roles.length ? "Every role has clean dates and no long gaps." : "No roles shown, nothing to check.", (n) => `${n} date issue${n > 1 ? "s" : ""}.`));
  }

  /* bullet length ------------------------------------------------------- */
  {
    const issues: QualityIssue[] = [];
    for (const b of bullets) {
      const n = wordCount(b.text);
      if (n < 6) issues.push({ where: b.where, text: b.text, fix: "Too short to show impact. Say what you did and what changed because of it." });
      else if (n > 40) issues.push({ where: b.where, text: clip(b.text), fix: `${n} words. Split it or cut it to under 30 words; long bullets get skimmed.` });
    }
    for (const r of roles) {
      const shown = r.bullets.filter((b) => b.include && b.text.trim()).length;
      if (shown > 8) issues.push({ where: `${r.title} · ${r.company}`, fix: `${shown} bullets. Keep the 4–6 most relevant to this job.` });
      if (shown === 0) issues.push({ where: `${r.title} · ${r.company}`, fix: "No bullets shown for this role. Add at least two." });
    }
    checks.push(check("bullet-length", "Bullet length", 10, issues, (n) => bullets.length > 0 && n > bullets.length / 2, "Bullets are a readable length.", (n) => `${n} bullet${n > 1 ? "s" : ""} or role${n > 1 ? "s" : ""} to tighten.`));
  }

  /* strong openings ----------------------------------------------------- */
  {
    const issues: QualityIssue[] = [];
    for (const b of bullets) {
      const lower = b.text.toLowerCase();
      const weak = WEAK_OPENERS.find((w) => lower.startsWith(w));
      if (weak) issues.push({ where: b.where, text: clip(b.text), fix: `Starts with “${weak}”. Open with what you did: Built, Led, Cut, Designed, Shipped…` });
      else if (/^(i|we|my|our)\b/i.test(b.text)) issues.push({ where: b.where, text: clip(b.text), fix: "Drop the pronoun and start with the action verb." });
    }
    checks.push(check("openings", "Strong openings", 15, issues, (n) => bullets.length > 0 && n >= bullets.length / 2, "Bullets open with action verbs.", (n) => `${n} bullet${n > 1 ? "s" : ""} open weakly.`));
  }

  /* measurable results -------------------------------------------------- */
  {
    const withNum = bullets.filter((b) => HAS_NUMBER.test(b.text)).length;
    const share = bullets.length ? withNum / bullets.length : 0;
    const issues: QualityIssue[] = share >= 0.3 ? [] : bullets.filter((b) => !HAS_NUMBER.test(b.text)).slice(0, 5).map((b) => ({ where: b.where, text: clip(b.text), fix: "Add a real number if you have one: users, time saved, %, requests, team size." }));
    checks.push({
      id: "numbers",
      label: "Measurable results",
      weight: 15,
      status: !bullets.length ? "warn" : share >= 0.3 ? "pass" : share > 0 ? "warn" : "fail",
      summary: bullets.length ? `${withNum} of ${bullets.length} bullets include a number (aim for at least 30%).` : "No bullets to measure.",
      issues,
    });
  }

  /* repetition ---------------------------------------------------------- */
  {
    const issues: QualityIssue[] = [];
    const firsts = new Map<string, number>();
    for (const b of bullets) {
      const w = words(b.text)[0];
      if (w) firsts.set(w, (firsts.get(w) ?? 0) + 1);
    }
    for (const [w, n] of firsts) if (n >= 3) issues.push({ where: "Bullets", fix: `${n} bullets start with “${w}”. Vary the verbs.` });
    const counts = new Map<string, number>();
    for (const b of bullets) for (const w of words(b.text)) if (w.length > 3 && !STOP.has(w)) counts.set(w, (counts.get(w) ?? 0) + 1);
    const limit = Math.max(4, Math.ceil(bullets.length / 2));
    for (const [w, n] of [...counts].sort((a, b) => b[1] - a[1]).slice(0, 3)) if (n > limit) issues.push({ where: "Bullets", fix: `“${w}” appears ${n} times. Use it where it matters most.` });
    checks.push(check("repetition", "Repetition", 5, issues, () => false, "Wording is varied.", (n) => `${n} repeated pattern${n > 1 ? "s" : ""}.`));
  }

  /* length -------------------------------------------------------------- */
  {
    const all = [summaryText, ...bullets.map((b) => b.text), ...projects.map((p) => p.description)].join(" ");
    const n = wordCount(all);
    const issues: QualityIssue[] = [];
    if (n < 150) issues.push({ where: "Resume", fix: `About ${n} words of content. Add bullets or a project so the resume shows enough evidence.` });
    if (n > 850) issues.push({ where: "Resume", fix: `About ${n} words, likely over two pages. Hide the least relevant bullets.` });
    checks.push(check("length", "Length", 10, issues, () => n < 60, `About ${n} words: a good length.`, () => (n < 150 ? "Too thin." : "Too long.")));
  }

  /* summary ------------------------------------------------------------- */
  {
    const n = wordCount(summaryText);
    const issues: QualityIssue[] = [];
    if (!summaryText) issues.push({ where: "Summary", fix: "Add a 2–3 sentence summary of who you are and what you're best at." });
    else if (n < 20) issues.push({ where: "Summary", fix: `${n} words. Expand to 30–70 words.` });
    else if (n > 90) issues.push({ where: "Summary", fix: `${n} words. Cut it to under 70; details belong in the bullets.` });
    checks.push(check("summary", "Summary", 5, issues, () => false, `${n} words: a good length.`, () => (summaryText ? "Summary length needs work." : "No summary.")));
  }

  /* formatting ---------------------------------------------------------- */
  {
    const issues: QualityIssue[] = [];
    const texts = [{ where: "Summary", text: summaryText }, ...bullets, ...projects.map((p) => ({ where: `Project · ${p.title}`, text: p.description }))];
    for (const t of texts) {
      if (RISKY_CHARS.test(t.text)) issues.push({ where: t.where, text: clip(t.text), fix: "Remove emoji or symbols; some applicant tracking systems drop or garble them." });
      const letters = t.text.replace(/[^a-z]/gi, "");
      if (letters.length > 20 && letters === letters.toUpperCase()) issues.push({ where: t.where, text: clip(t.text), fix: "Avoid ALL CAPS sentences." });
    }
    checks.push(check("formatting", "ATS-safe text", 5, issues, (n) => n > 3, "No emoji, symbols or all-caps text.", (n) => `${n} formatting issue${n > 1 ? "s" : ""}.`));
  }

  /* grammar basics ------------------------------------------------------ */
  {
    const issues: QualityIssue[] = [];
    const texts = [{ where: "Summary", text: summaryText }, ...bullets];
    for (const t of texts) {
      if (!t.text) continue;
      const rep = t.text.match(/\b(\w+)\s+\1\b/i);
      if (rep && !/^\d+$/.test(rep[1])) issues.push({ where: t.where, text: clip(t.text), fix: `Repeated word “${rep[1]} ${rep[1]}”.` });
      if (/ {2,}/.test(t.text)) issues.push({ where: t.where, text: clip(t.text), fix: "Double space." });
      if (/^[a-z]/.test(t.text)) issues.push({ where: t.where, text: clip(t.text), fix: "Start with a capital letter." });
      if (/(^|\s)i(\s|')/.test(t.text)) issues.push({ where: t.where, text: clip(t.text), fix: "Capitalise “I”." });
      if (/\s[,.;:]/.test(t.text)) issues.push({ where: t.where, text: clip(t.text), fix: "Remove the space before punctuation." });
    }
    const ended = bullets.filter((b) => /[.!]$/.test(b.text)).length;
    if (bullets.length >= 4 && ended > 0 && ended < bullets.length) issues.push({ where: "Bullets", fix: `${ended} of ${bullets.length} bullets end with a full stop. Pick one style for all.` });
    checks.push(check("grammar", "Spelling and grammar basics", 5, issues, (n) => n > 5, "No basic grammar problems found.", (n) => `${n} small fix${n > 1 ? "es" : ""}.`));
  }

  const total = checks.reduce((a, c) => a + c.weight, 0);
  const score = Math.round((checks.reduce((a, c) => a + c.weight * CREDIT[c.status], 0) / total) * 100);
  return { version: QUALITY_VERSION, score, checks };
}
