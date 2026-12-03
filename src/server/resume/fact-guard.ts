/**
 * Deterministic fact gate for AI rewrites. A rewrite is rejected (the
 * original text is kept) if it introduces a number, a technology or a proper
 * name that the source text doesn't contain.
 */
import { findSkillsInText } from "@/lib/taxonomy";

const NUM_RE = /\d+(?:[.,]\d+)?\s*%?/g;
const numbers = (s: string) => new Set((s.match(NUM_RE) ?? []).map((n) => n.replace(/[\s,]/g, "")));

export function factCheck(source: string, rewritten: string, allowed: { skillSlugs?: Iterable<string>; extraText?: string } = {}): string[] {
  const ref = `${source}\n${allowed.extraText ?? ""}`;
  const refLower = ref.toLowerCase();
  const problems: string[] = [];

  const srcNums = numbers(ref);
  for (const n of numbers(rewritten)) if (!srcNums.has(n)) problems.push(`added the number "${n}"`);

  const okSkills = new Set([...findSkillsInText(ref).map((s) => s.slug), ...(allowed.skillSlugs ?? [])]);
  const addedSkills = findSkillsInText(rewritten).filter((s) => !okSkills.has(s.slug));
  for (const s of addedSkills) problems.push(`added "${s.name}"`);

  // Capitalised words/acronyms that aren't at the start of a sentence and aren't in the source.
  const skillWords = new Set(addedSkills.map((s) => s.name.toLowerCase()));
  for (const m of rewritten.matchAll(/(?<=[^.!?:;]\s)([A-Z][A-Za-z0-9&+#.-]{1,})/g)) {
    const w = m[1].replace(/[.]+$/, "");
    if (w.length < 2 || refLower.includes(w.toLowerCase()) || skillWords.has(w.toLowerCase())) continue;
    problems.push(`added "${w}"`);
  }
  return [...new Set(problems)].slice(0, 5);
}
