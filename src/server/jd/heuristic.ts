import { findSkillsInText } from "@/lib/taxonomy";
import type { ExtractedRequirement, JdExtraction } from "@/lib/jd-schema";

/**
 * Rule-based JD extraction. Used when no LLM provider is configured, and as a
 * cross-check for LLM output. The UI labels results from this path as
 * "heuristic" so users know to review them.
 */

type Section = "required" | "preferred" | "responsibilities" | "about" | "benefits" | "other";

const HEADINGS: [RegExp, Section][] = [
  [/(nice[- ]to[- ]have|preferred|bonus|plus(es)?|good to have|desirable)/i, "preferred"],
  [/(requirements?|qualifications?|must[- ]have|what you('ll)? (need|bring)|skills|who you are|you have)/i, "required"],
  [/(responsibilit|what you('ll)? do|the role|duties|day[- ]to[- ]day|you will)/i, "responsibilities"],
  [/(benefits|perks|we offer|compensation|salary)/i, "benefits"],
  [/(about (us|the company)|who we are|our mission)/i, "about"],
];

function headingOf(line: string): Section | null {
  const l = line.trim().replace(/[:#*]+$/g, "").replace(/^[#*\s]+/, "");
  if (l.length === 0 || l.length > 60) return null;
  if (/^[-•*·▪●]/.test(line.trim())) return null;
  for (const [re, s] of HEADINGS) if (re.test(l)) return s;
  return null;
}

const YEARS_RE = /(\d{1,2})\s*\+?\s*(?:-|–|to)?\s*(?:\d{1,2})?\s*\+?\s*(?:years?|yrs?)/i;
const DEGREE_RE = /\b(bachelor'?s?|master'?s?|ph\.?d|degree|b\.?s\.?c?|m\.?s\.?c?|b\.?tech|m\.?tech|mba|diploma)\b/i;
const CERT_RE = /\b(certifi(ed|cation)|certificate)\b/i;

const SENIORITY: [RegExp, JdExtraction["seniority"]][] = [
  [/\bintern(ship)?\b/i, "intern"],
  [/\b(junior|jr\.?|entry[- ]level|graduate)\b/i, "junior"],
  [/\bprincipal\b/i, "principal"],
  [/\b(staff|lead|tech lead)\b/i, "lead"],
  [/\b(senior|sr\.?)\b/i, "senior"],
  [/\b(manager|head of|director)\b/i, "manager"],
  [/\b(mid[- ]level|intermediate)\b/i, "mid"],
];

function clean(line: string) {
  return line.replace(/^[\s\-•*·▪●\d.)]+/, "").replace(/\s+/g, " ").trim();
}

const LOCATION_WORD = /^(remote|hybrid|on-?site|onsite|full[- ]time|part[- ]time|contract)\b/i;

/**
 * Postings often open with "Title" then "Company — Location" (or "Title at Company").
 * Only short, capitalised names next to a location-style separator are taken; otherwise null.
 */
function companyFromHeader(nonEmpty: string[], title: string): string | null {
  const at = title.match(/\s(?:at|@)\s+([A-Z][\w&.' -]{1,48})$/);
  if (at) return at[1].trim();
  const i = nonEmpty.indexOf(title);
  const next = i >= 0 ? nonEmpty[i + 1] : undefined;
  if (!next || headingOf(next) || next.length > 80) return null;
  const parts = next.split(/\s+[—–|·]\s+|\s+-\s+/);
  if (parts.length < 2) return null;
  const name = parts[0].trim();
  const rest = parts.slice(1).join(" ");
  const looksLikeName = /^[A-Z][\w&.'-]*(\s+[A-Z&][\w&.'-]*){0,4}$/.test(name) && !/\d/.test(name) && !LOCATION_WORD.test(name);
  const restLooksLikeLocation = LOCATION_WORD.test(rest) || /^[A-Z][a-z]+(,\s*[A-Z][\w ]+)?/.test(rest);
  return looksLikeName && restLooksLikeLocation ? name : null;
}

export function heuristicExtract(raw: string): JdExtraction {
  const lines = raw.split(/\r?\n/).map((l) => l.trimEnd());
  const nonEmpty = lines.map(clean).filter(Boolean);

  // Title: explicit "Title:"/"Position:" or first short line.
  let title =
    raw.match(/^(?:job\s*title|title|position|role)\s*[:\-]\s*(.+)$/im)?.[1]?.trim() ??
    nonEmpty.find((l) => l.length <= 80 && !headingOf(l) && !/[.!?]$/.test(l)) ??
    "Untitled role";
  title = title.slice(0, 200);
  const company = raw.match(/^(?:company|employer|organi[sz]ation)\s*[:\-]\s*(.+)$/im)?.[1]?.trim() ?? companyFromHeader(nonEmpty, title);

  let seniority: JdExtraction["seniority"] = "unknown";
  for (const [re, s] of SENIORITY) if (re.test(title)) { seniority = s; break; }

  const requirements: ExtractedRequirement[] = [];
  const seenSkill = new Map<string, ExtractedRequirement>();
  let section: Section = "other";
  let globalMinYears: number | null = null;

  for (const rawLine of lines) {
    const h = headingOf(rawLine);
    if (h) { section = h; continue; }
    const line = clean(rawLine);
    if (!line || section === "benefits" || section === "about") continue;

    const importance = section === "preferred" || /\b(nice to have|preferred|a plus|bonus|ideally)\b/i.test(line) ? "preferred" : "required";
    const yrs = line.match(YEARS_RE);
    const years = yrs ? Number(yrs[1]) : null;
    const skillsHere = findSkillsInText(line);

    if (years !== null && /experience/i.test(line) && skillsHere.length === 0) {
      requirements.push({ kind: "experience", importance, text: line, minYears: years });
      if (importance === "required") globalMinYears = Math.max(globalMinYears ?? 0, years);
      continue;
    }
    if (DEGREE_RE.test(line) && section !== "responsibilities") {
      requirements.push({ kind: "education", importance, text: line });
      continue;
    }
    if (CERT_RE.test(line)) {
      requirements.push({ kind: "certification", importance, text: line });
    }

    for (const s of skillsHere) {
      const existing = seenSkill.get(s.slug);
      if (existing) {
        // upgrade preferred -> required if seen in a required context; keep the max years
        if (importance === "required") existing.importance = "required";
        if (years !== null && skillsHere.length <= 2) existing.minYears = Math.max(existing.minYears ?? 0, years);
        continue;
      }
      const req: ExtractedRequirement = {
        kind: "skill",
        importance: section === "responsibilities" ? "required" : importance,
        text: s.name,
        skill: s.name,
        minYears: years !== null && skillsHere.length <= 2 ? years : null,
      };
      seenSkill.set(s.slug, req);
      requirements.push(req);
    }

    if (section === "responsibilities" && line.length >= 20 && line.length <= 300) {
      requirements.push({ kind: "responsibility", importance: "required", text: line });
    }
  }

  if (globalMinYears === null) {
    const m = raw.match(new RegExp(`${YEARS_RE.source}[^.\n]{0,40}experience`, "i"));
    if (m) {
      globalMinYears = Number(m[1]);
      requirements.unshift({ kind: "experience", importance: "required", text: m[0].trim(), minYears: globalMinYears });
    }
  }

  const keywords = [...seenSkill.values()].map((r) => r.text);
  const summary = nonEmpty.slice(0, 4).join(" ").slice(0, 600);

  return {
    title,
    company,
    seniority,
    minYears: globalMinYears,
    summary,
    requirements: requirements.slice(0, 80),
    keywords: keywords.slice(0, 60),
  };
}
