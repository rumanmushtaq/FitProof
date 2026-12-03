import "server-only";
import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import type { Db } from "../../db/client";
import { jdExtractionSchema, type JdExtraction } from "@/lib/jd-schema";
import { lookupSkill } from "@/lib/taxonomy";
import { heuristicExtract } from "../../jd/heuristic";
import { JD_EXTRACTION_PROMPT } from "../prompts/jd-extraction";
import { aiAvailable } from "../provider";
import { runStructured } from "../run";
import { sanitizeDocument, wrapUntrusted } from "../untrusted";

/**
 * JD extraction graph:
 *   sanitize -> (llm_extract | heuristic_extract) -> normalize -> validate
 * The LLM branch is used when a provider is configured; heuristic otherwise.
 * normalize maps skills to the catalog and merges in skills the heuristic
 * found verbatim in the text that the LLM missed (as a recall safety net).
 */
const State = Annotation.Root({
  userId: Annotation<string>,
  raw: Annotation<string>,
  text: Annotation<string>,
  mode: Annotation<"llm" | "heuristic">,
  extraction: Annotation<JdExtraction | null>,
  warnings: Annotation<string[]>({ reducer: (a, b) => a.concat(b), default: () => [] }),
});

export function buildJdExtractionGraph(db: Db) {
  return new StateGraph(State)
    .addNode("sanitize", (s) => ({ text: sanitizeDocument(s.raw), mode: aiAvailable("jd_extraction") ? ("llm" as const) : ("heuristic" as const) }))
    .addNode("llm_extract", async (s) => ({
      extraction: await runStructured({
        db,
        userId: s.userId,
        task: "jd_extraction",
        workflow: "jd_extraction",
        promptVersion: JD_EXTRACTION_PROMPT.version,
        schema: jdExtractionSchema,
        system: JD_EXTRACTION_PROMPT.system,
        user: `Extract the requirements from this job description.\n\n${wrapUntrusted(s.text, "job_description")}`,
      }),
    }))
    .addNode("heuristic_extract", (s) => ({
      extraction: heuristicExtract(s.text),
      warnings: ["Extracted with rule-based parsing (no AI provider configured). Review the requirements below."],
    }))
    .addNode("normalize", (s) => {
      const ex = s.extraction!;
      const reqs = ex.requirements.map((r) => {
        if (r.kind !== "skill") return r;
        const hit = lookupSkill(r.skill ?? r.text);
        return hit ? { ...r, skill: hit.name, text: r.text === r.skill || !r.skill ? hit.name : r.text } : r;
      });
      if (s.mode === "llm") {
        const have = new Set(reqs.filter((r) => r.kind === "skill").map((r) => (lookupSkill(r.skill ?? r.text)?.slug ?? r.text).toLowerCase()));
        for (const h of heuristicExtract(s.text).requirements) {
          if (h.kind !== "skill") continue;
          const slug = lookupSkill(h.text)?.slug;
          if (slug && !have.has(slug)) {
            reqs.push(h);
            have.add(slug);
          }
        }
      }
      return { extraction: { ...ex, requirements: reqs } };
    })
    .addNode("validate", (s) => {
      const parsed = jdExtractionSchema.safeParse(s.extraction);
      if (!parsed.success) throw new Error("Extraction failed validation");
      const warnings = parsed.data.requirements.length === 0 ? ["No requirements were found. Add them manually."] : [];
      return { extraction: parsed.data, warnings };
    })
    .addEdge(START, "sanitize")
    .addConditionalEdges("sanitize", (s) => (s.mode === "llm" ? "llm_extract" : "heuristic_extract"))
    .addEdge("llm_extract", "normalize")
    .addEdge("heuristic_extract", "normalize")
    .addEdge("normalize", "validate")
    .addEdge("validate", END)
    .compile();
}

export async function extractJobDescription(db: Db, userId: string, raw: string) {
  const out = await buildJdExtractionGraph(db).invoke({ userId, raw });
  return { extraction: out.extraction!, mode: out.mode, warnings: out.warnings };
}
