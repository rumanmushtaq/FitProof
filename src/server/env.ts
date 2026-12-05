import "server-only";
import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_URL: z.string().url().default("http://localhost:3000"),
  DATABASE_URL: z.string().optional(),
  PGLITE_DIR: z.string().default(".data/pglite"),
  REDIS_URL: z.string().optional(),
  // AI keys. Which model runs which task is configured in src/server/ai/models.ts
  // (AI_DEFAULT_MODEL, AI_<TASK>_MODEL, AI_<TASK>_EFFORT), read and validated there.
  ANTHROPIC_API_KEY: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  // Claude Code helper (scripts/claude-helper.mjs on GitHub Actions): shared secret for
  // /api/claude-helper, at least 32 characters. Optional: GITHUB_ACTIONS_TOKEN starts the helper
  // workflow right away instead of on its schedule. GITHUB_REPO ("owner/name") defaults to the repo
  // Vercel deployed from (VERCEL_GIT_REPO_OWNER/VERCEL_GIT_REPO_SLUG).
  CLAUDE_HELPER_SECRET: z.string().optional(),
  // Or, without a shared secret: GitHub workflows of this account's repositories may call the helper
  // API with GitHub's OIDC token (src/server/services/github-oidc.ts), and CLAUDE_HELPER_WAKE_URL is
  // a URL that starts that workflow when sent this site's Vercel OIDC token.
  CLAUDE_HELPER_GITHUB_OWNER: z.string().optional(),
  CLAUDE_HELPER_WAKE_URL: z.string().url().optional(),
  GITHUB_ACTIONS_TOKEN: z.string().optional(),
  GITHUB_REPO: z.string().optional(),
  VERCEL_GIT_REPO_OWNER: z.string().optional(),
  VERCEL_GIT_REPO_SLUG: z.string().optional(),
  SMTP_URL: z.string().optional(),
  EMAIL_FROM: z.string().default("Fitproof <no-reply@fitproof.local>"),
  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().default("auto"),
  S3_BUCKET: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  LOCAL_STORAGE_DIR: z.string().default(".data/uploads"),
});

export const env = schema.parse(process.env);
/** Raw environment for settings that are validated by their own module (AI task models). */
export const rawEnv: Record<string, string | undefined> = process.env;
export type Env = typeof env;
