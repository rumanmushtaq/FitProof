import "server-only";
import type { z } from "zod";
import type { Db } from "../db/client";
import * as t from "../db/schema";
import { AppError } from "@/lib/result";
import { getChatModel, type AiTask } from "./provider";

interface UsageMeta { input_tokens?: number; output_tokens?: number }

/**
 * Run one structured-output LLM call: provider abstraction -> schema-validated
 * output -> retry on validation failure -> ai_runs row with token usage and
 * prompt version. LangSmith tracing is automatic when LANGSMITH_TRACING=true.
 */
export async function runStructured<S extends z.ZodTypeAny>(opts: {
  db: Db;
  userId: string;
  /** Which configured model runs this call (see ai/models.ts). */
  task: AiTask;
  workflow: string;
  promptVersion: string;
  schema: S;
  system: string;
  user: string;
  attempts?: number;
}): Promise<z.output<S>> {
  const { model, provider, modelName } = await getChatModel(opts.task);
  // Anthropic: native structured outputs (output_config.format). Current Claude
  // models reject the forced tool call LangChain's default method relies on.
  const structured = model.withStructuredOutput(opts.schema, {
    name: opts.workflow.replace(/[^a-zA-Z0-9_]/g, "_"),
    includeRaw: true,
    ...(provider === "anthropic" ? { method: "jsonSchema" as const } : {}),
  });
  const attempts = opts.attempts ?? 2;
  const started = Date.now();
  let lastErr: unknown;
  let inTok = 0;
  let outTok = 0;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = (await structured.invoke(
        [
          ["system", opts.system],
          ["human", opts.user],
        ],
        { runName: opts.workflow, metadata: { promptVersion: opts.promptVersion }, tags: [opts.workflow] },
      )) as { raw: { usage_metadata?: UsageMeta }; parsed: unknown };
      inTok += res.raw.usage_metadata?.input_tokens ?? 0;
      outTok += res.raw.usage_metadata?.output_tokens ?? 0;
      const parsed = opts.schema.safeParse(res.parsed);
      if (!parsed.success) throw new Error(`Schema validation failed: ${parsed.error.issues[0]?.message}`);
      await log("ok");
      return parsed.data;
    } catch (e) {
      lastErr = e;
      if (e instanceof AppError) throw e;
      await new Promise((r) => setTimeout(r, 500 * 2 ** i));
    }
  }
  await log("error", lastErr instanceof Error ? lastErr.message : String(lastErr));
  throw new AppError("AI_FAILED", "The AI provider did not return a valid result. Please try again.");

  async function log(status: "ok" | "error", error?: string) {
    await opts.db
      .insert(t.aiRuns)
      .values({
        userId: opts.userId,
        workflow: opts.workflow,
        promptVersion: opts.promptVersion,
        provider,
        model: modelName,
        inputTokens: inTok,
        outputTokens: outTok,
        durationMs: Date.now() - started,
        status,
        error: error?.slice(0, 1000),
      })
      .catch(() => undefined);
  }
}
