import { describe, expect, it } from "vitest";
import { ChatAnthropic } from "@langchain/anthropic";
import { z } from "zod";
import { AI_TASKS, providerForModel, resolveAllTaskModels, resolveTaskModel, TASK_DEFAULTS, taskStatuses } from "@/server/ai/models";

describe("AI task model configuration", () => {
  it("uses each task's default when nothing is set", () => {
    for (const t of AI_TASKS) {
      const r = resolveTaskModel(t, {});
      expect(r.model).toBe(TASK_DEFAULTS[t].model);
      expect(r.effort).toBe(TASK_DEFAULTS[t].effort);
      expect(r.provider).toBe("anthropic");
    }
    expect(resolveTaskModel("resume_rewrite", {}).effort).toBe("high");
  });

  it("AI_DEFAULT_MODEL applies to every task; a task setting wins over it", () => {
    const env = { AI_DEFAULT_MODEL: "claude-sonnet-5-5", AI_RESUME_REWRITE_MODEL: "claude-fable-5-2", AI_DEFAULT_EFFORT: "low", AI_RESUME_REWRITE_EFFORT: "xhigh" };
    const all = resolveAllTaskModels(env);
    expect(all.jd_extraction.model).toBe("claude-sonnet-5-5");
    expect(all.resume_extraction.effort).toBe("low");
    expect(all.resume_rewrite.model).toBe("claude-fable-5-2");
    expect(all.resume_rewrite.effort).toBe("xhigh");
  });

  it("picks the vendor from the model id, so one task can move to OpenAI", () => {
    expect(providerForModel("claude-haiku-5-5")).toBe("anthropic");
    expect(providerForModel("gpt-4.1")).toBe("openai");
    const r = resolveTaskModel("resume_extraction", { AI_RESUME_EXTRACTION_MODEL: "gpt-4.1-mini" });
    expect(r.provider).toBe("openai");
    expect(resolveTaskModel("jd_extraction", { AI_RESUME_EXTRACTION_MODEL: "gpt-4.1-mini" }).provider).toBe("anthropic");
  });

  it("treats empty values as unset and rejects an invalid effort", () => {
    expect(resolveTaskModel("jd_extraction", { AI_JD_EXTRACTION_MODEL: "  ", AI_JD_EXTRACTION_EFFORT: "" }).model).toBe("claude-opus-5-5");
    expect(() => resolveAllTaskModels({ AI_RESUME_REWRITE_EFFORT: "ultra" })).toThrow(/AI_RESUME_REWRITE_EFFORT="ultra" is not valid/);
  });

  it("sends a Claude request without temperature or forced tool choice, with effort and native structured output", async () => {
    // Same settings as provider.ts; a stub fetch captures the real HTTP body instead of calling the API.
    let body: Record<string, unknown> = {};
    const fetchStub = async (_url: unknown, init?: { body?: unknown }) => {
      body = JSON.parse(String(init?.body));
      const msg = { id: "msg_test", type: "message", role: "assistant", model: "claude-opus-5-5", content: [{ type: "text", text: '{"a":"ok"}' }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 5 } };
      return new Response(JSON.stringify(msg), { status: 200, headers: { "content-type": "application/json" } });
    };
    const llm = new ChatAnthropic({ apiKey: "test-key-not-used", model: "claude-opus-5-5", maxTokens: 16000, maxRetries: 0, outputConfig: { effort: "high" }, clientOptions: { fetch: fetchStub as typeof fetch } });
    const structured = llm.withStructuredOutput(z.object({ a: z.string() }), { name: "t", includeRaw: true, method: "jsonSchema" });
    const res = (await structured.invoke([["human", "hi"]])) as { parsed: unknown };
    expect(res.parsed).toEqual({ a: "ok" });
    expect(body.model).toBe("claude-opus-5-5");
    expect(body.temperature).toBeUndefined();
    expect(body.tool_choice).toBeUndefined();
    expect(body.thinking).toBeUndefined();
    expect(body.output_config).toMatchObject({ effort: "high", format: { type: "json_schema" } });
  });

  it("reports per-task status from key presence and names the setting that chose the model", () => {
    const env = { AI_DEFAULT_MODEL: "claude-sonnet-5-5", AI_RESUME_EXTRACTION_MODEL: "gpt-4.1-mini" };
    const status = taskStatuses(resolveAllTaskModels(env), { anthropic: true, openai: false }, env);
    const by = Object.fromEntries(status.map((s) => [s.task, s]));
    expect(by.jd_extraction).toMatchObject({ ready: true, modelSetBy: "AI_DEFAULT_MODEL", keyName: "ANTHROPIC_API_KEY" });
    expect(by.resume_extraction).toMatchObject({ ready: false, modelSetBy: "AI_RESUME_EXTRACTION_MODEL", keyName: "OPENAI_API_KEY" });
    expect(by.resume_extraction.fallback).toMatch(/rule-based/i);
    const none = taskStatuses(resolveAllTaskModels({}), { anthropic: false, openai: false }, {});
    expect(none.every((s) => !s.ready && s.modelSetBy === null)).toBe(true);
  });
});
