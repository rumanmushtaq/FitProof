/**
 * Which model runs which AI task. This is the one place to change models.
 *
 * Resolution order for every task (first value that is set wins):
 *   1. AI_<TASK>_MODEL / AI_<TASK>_EFFORT      e.g. AI_RESUME_REWRITE_MODEL=claude-fable-5-2
 *   2. AI_DEFAULT_MODEL / AI_DEFAULT_EFFORT    one model for every task
 *   3. the task's default below
 *
 * The provider follows the model id: "claude-*" runs on Anthropic, anything
 * else (e.g. "gpt-4.1") runs on OpenAI. So one task can move to another vendor
 * by changing only its model variable, as long as that vendor's key is set.
 *
 * Pure module (no server-only import) so it can be unit tested.
 */
export const AI_TASKS = ["jd_extraction", "resume_extraction", "resume_rewrite"] as const;
export type AiTask = (typeof AI_TASKS)[number];

export const EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;
export type Effort = (typeof EFFORTS)[number];

export type ProviderName = "anthropic" | "openai";

interface TaskDefaults {
  label: string;
  model: string;
  /** Anthropic effort (thinking depth). Ignored for OpenAI models. */
  effort: Effort;
  /** Only sent to OpenAI models: current Claude models reject sampling settings. */
  openaiTemperature: number;
  maxTokens: number;
}

export const TASK_DEFAULTS: Record<AiTask, TaskDefaults> = {
  jd_extraction: { label: "Job description extraction", model: "claude-opus-5-5", effort: "medium", openaiTemperature: 0, maxTokens: 16000 },
  resume_extraction: { label: "Resume extraction", model: "claude-opus-5-5", effort: "medium", openaiTemperature: 0, maxTokens: 16000 },
  resume_rewrite: { label: "Tailored resume rewriting", model: "claude-opus-5-5", effort: "high", openaiTemperature: 0.2, maxTokens: 16000 },
};

export interface ResolvedTaskModel {
  task: AiTask;
  provider: ProviderName;
  model: string;
  effort: Effort;
  openaiTemperature: number;
  maxTokens: number;
}

type EnvLike = Record<string, string | undefined>;

const envKey = (task: AiTask, what: "MODEL" | "EFFORT") => `AI_${task.toUpperCase()}_${what}`;

export function providerForModel(model: string): ProviderName {
  return model.trim().toLowerCase().startsWith("claude") ? "anthropic" : "openai";
}

function pickEffort(value: string | undefined, name: string): Effort | undefined {
  const v = value?.trim().toLowerCase();
  if (!v) return undefined;
  if ((EFFORTS as readonly string[]).includes(v)) return v as Effort;
  throw new Error(`${name}="${value}" is not valid. Use one of: ${EFFORTS.join(", ")}.`);
}

export function resolveTaskModel(task: AiTask, e: EnvLike): ResolvedTaskModel {
  const d = TASK_DEFAULTS[task];
  const model = e[envKey(task, "MODEL")]?.trim() || e.AI_DEFAULT_MODEL?.trim() || d.model;
  const effort = pickEffort(e[envKey(task, "EFFORT")], envKey(task, "EFFORT")) ?? pickEffort(e.AI_DEFAULT_EFFORT, "AI_DEFAULT_EFFORT") ?? d.effort;
  return { task, provider: providerForModel(model), model, effort, openaiTemperature: d.openaiTemperature, maxTokens: d.maxTokens };
}

/** Validates every task's settings at once, so a typo fails at startup, not mid-request. */
export function resolveAllTaskModels(e: EnvLike): Record<AiTask, ResolvedTaskModel> {
  return Object.fromEntries(AI_TASKS.map((t) => [t, resolveTaskModel(t, e)])) as Record<AiTask, ResolvedTaskModel>;
}

export const KEY_ENV: Record<ProviderName, string> = { anthropic: "ANTHROPIC_API_KEY", openai: "OPENAI_API_KEY" };

/** What each task does when its model has no key. Every task keeps working without AI. */
export const TASK_FALLBACK: Record<AiTask, string> = {
  jd_extraction: "A rule-based parser reads skills and requirements from the job ad.",
  resume_extraction: "A rule-based parser reads roles, dates and skills from your resume.",
  resume_rewrite: "Tailored resumes keep your own wording, picked and ordered for the job.",
};

export interface TaskStatus extends ResolvedTaskModel {
  label: string;
  /** True when the task's provider has a key, so the task runs on AI. */
  ready: boolean;
  keyName: string;
  /** The setting that chose the model, or null for the built-in default. */
  modelSetBy: string | null;
  fallback: string;
}

/** Read-only status for the settings screen. Takes key presence only, never key values. */
export function taskStatuses(resolved: Record<AiTask, ResolvedTaskModel>, keys: Record<ProviderName, boolean>, e: EnvLike): TaskStatus[] {
  return AI_TASKS.map((task) => {
    const r = resolved[task];
    const own = envKey(task, "MODEL");
    return {
      ...r,
      label: TASK_DEFAULTS[task].label,
      ready: keys[r.provider],
      keyName: KEY_ENV[r.provider],
      modelSetBy: e[own]?.trim() ? own : e.AI_DEFAULT_MODEL?.trim() ? "AI_DEFAULT_MODEL" : null,
      fallback: TASK_FALLBACK[task],
    };
  });
}
