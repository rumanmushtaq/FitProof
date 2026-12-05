import "server-only";
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { env, rawEnv } from "../env";
import { AppError } from "@/lib/result";
import { resolveAllTaskModels, taskStatuses, type AiTask, type ProviderName, type ResolvedTaskModel, type TaskStatus } from "./models";

export type { AiTask, ProviderName } from "./models";

function hasKey(provider: ProviderName): boolean {
  return provider === "anthropic" ? !!env.ANTHROPIC_API_KEY : !!env.OPENAI_API_KEY;
}

/**
 * Task -> model settings. Validated once; an invalid effort value fails here
 * with a clear message. If only an OpenAI key is set and no model is chosen,
 * tasks default to an OpenAI model instead of a Claude model they can't call.
 */
let cache: Record<AiTask, ResolvedTaskModel> | null = null;
export function taskModels(): Record<AiTask, ResolvedTaskModel> {
  if (cache) return cache;
  const onlyOpenAi = !env.ANTHROPIC_API_KEY && !!env.OPENAI_API_KEY;
  cache = resolveAllTaskModels({ ...rawEnv, AI_DEFAULT_MODEL: rawEnv.AI_DEFAULT_MODEL || (onlyOpenAi ? "gpt-4.1-mini" : undefined) });
  return cache;
}

/** True when this task's model has a key. Without a task: true when any task can run. */
export function aiAvailable(task?: AiTask): boolean {
  const all = taskModels();
  return task ? hasKey(all[task].provider) : Object.values(all).some((m) => hasKey(m.provider));
}

/** The helper's shared secret is long enough to be safe. */
export function helperSecretOk(): boolean {
  return (env.CLAUDE_HELPER_SECRET?.length ?? 0) >= 32;
}

/** The Claude Code helper is on with a safe shared secret, or for GitHub workflows of one account. */
export function helperEnabled(): boolean {
  return helperSecretOk() || !!env.CLAUDE_HELPER_GITHUB_OWNER;
}

/** The GitHub repository whose claude-resume workflow the site starts, or null when it cannot. */
export function helperStartRepo(): string | null {
  if (!env.GITHUB_ACTIONS_TOKEN) return null;
  if (env.GITHUB_REPO) return env.GITHUB_REPO;
  return env.VERCEL_GIT_REPO_OWNER && env.VERCEL_GIT_REPO_SLUG ? `${env.VERCEL_GIT_REPO_OWNER}/${env.VERCEL_GIT_REPO_SLUG}` : null;
}

/**
 * AI setup as the settings screen shows it: which keys are set (never their
 * values) and which model each task uses. A bad setting comes back as `error`
 * so the screen can explain it instead of failing.
 */
export function aiStatus(): {
  keys: Record<ProviderName, boolean>;
  /** Claude Code helper: on, or the reason it is off when its secret is set but unusable. */
  helper: { enabled: boolean; problem: string | null; startsRightAway: boolean; githubOwner: string | null };
  tasks: (TaskStatus & { viaHelper: boolean })[];
  error: string | null;
} {
  const keys = { anthropic: hasKey("anthropic"), openai: hasKey("openai") };
  const enabled = helperEnabled();
  const helper = {
    enabled,
    problem: !helperSecretOk() && env.CLAUDE_HELPER_SECRET ? "CLAUDE_HELPER_SECRET must be at least 32 characters." : null,
    startsRightAway: enabled && (helperStartRepo() !== null || !!env.CLAUDE_HELPER_WAKE_URL),
    githubOwner: env.CLAUDE_HELPER_GITHUB_OWNER ?? null,
  };
  try {
    // Only resume rewriting runs through the helper, and only when no API key covers it.
    const tasks = taskStatuses(taskModels(), keys, rawEnv).map((t) => ({ ...t, viaHelper: enabled && !t.ready && t.task === "resume_rewrite" }));
    return { keys, helper, tasks, error: null };
  } catch (e) {
    return { keys, helper, tasks: [], error: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * Provider abstraction. Callers ask for the model of a task; which vendor and
 * model back it is configuration (see models.ts). Throws AI_NOT_CONFIGURED,
 * never returns fake output.
 */
export async function getChatModel(task: AiTask): Promise<{ model: BaseChatModel; provider: ProviderName; modelName: string }> {
  const cfg = taskModels()[task];
  if (!hasKey(cfg.provider)) {
    const key = cfg.provider === "anthropic" ? "ANTHROPIC_API_KEY" : "OPENAI_API_KEY";
    throw new AppError("AI_NOT_CONFIGURED", `${cfg.model} needs ${key} in .env.local.`);
  }
  if (cfg.provider === "anthropic") {
    const { ChatAnthropic } = await import("@langchain/anthropic");
    return {
      provider: "anthropic",
      modelName: cfg.model,
      // No temperature/top_p: current Claude models reject sampling settings.
      // Thinking depth is set with effort instead.
      model: new ChatAnthropic({ apiKey: env.ANTHROPIC_API_KEY, model: cfg.model, maxTokens: cfg.maxTokens, maxRetries: 2, outputConfig: { effort: cfg.effort } }),
    };
  }
  const { ChatOpenAI } = await import("@langchain/openai");
  return {
    provider: "openai",
    modelName: cfg.model,
    model: new ChatOpenAI({ apiKey: env.OPENAI_API_KEY, model: cfg.model, temperature: cfg.openaiTemperature, maxTokens: cfg.maxTokens, maxRetries: 2 }),
  };
}
