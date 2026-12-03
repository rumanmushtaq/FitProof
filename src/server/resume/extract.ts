import "server-only";
import type { Db } from "../db/client";
import { profileDraftSchema, type ProfileDraft } from "@/lib/resume/schema";
import { lookupSkill } from "@/lib/taxonomy";
import { aiAvailable } from "../ai/provider";
import { runStructured } from "../ai/run";
import { sanitizeDocument, wrapUntrusted } from "../ai/untrusted";
import { RESUME_EXTRACTION_PROMPT } from "../ai/prompts/resume-extraction";
import { heuristicParseResume } from "./heuristic-parse";

/**
 * Resume text -> ProfileDraft. Uses the AI provider when configured (with the
 * rule-based parser as a skills safety net), otherwise rules only. If the AI
 * call fails we fall back to rules instead of failing the upload.
 */
export async function extractResume(db: Db, userId: string, rawText: string): Promise<{ draft: ProfileDraft; mode: "ai" | "rules"; warnings: string[] }> {
  const text = sanitizeDocument(rawText);
  const rules = heuristicParseResume(text);
  if (!aiAvailable("resume_extraction")) return { draft: rules.draft, mode: "rules", warnings: rules.warnings };
  try {
    const draft = await runStructured({
      db,
      userId,
      task: "resume_extraction",
      workflow: "resume_extraction",
      promptVersion: RESUME_EXTRACTION_PROMPT.version,
      schema: profileDraftSchema,
      system: RESUME_EXTRACTION_PROMPT.system,
      user: `Extract the profile from this resume.\n\n${wrapUntrusted(text, "resume")}`,
    });
    // Recall safety net: catalog skills the rules found verbatim but the model missed.
    const have = new Set(draft.skills.map((s) => lookupSkill(s)?.slug ?? s.toLowerCase()));
    for (const s of rules.draft.skills) if (!have.has(lookupSkill(s)?.slug ?? s.toLowerCase())) draft.skills.push(s);
    // Fill contact fields the model left empty from deterministic regexes.
    for (const k of Object.keys(draft.basics) as (keyof ProfileDraft["basics"])[]) draft.basics[k] ??= rules.draft.basics[k];
    return { draft: profileDraftSchema.parse(draft), mode: "ai", warnings: [] };
  } catch {
    return { draft: rules.draft, mode: "rules", warnings: ["The AI provider didn't respond, so this file was read with rule-based parsing.", ...rules.warnings] };
  }
}
