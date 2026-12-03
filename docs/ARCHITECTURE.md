# Fitproof — Architecture

AI career-intelligence SaaS built as a **single Next.js application** (App Router).
There is no separate backend service: server logic lives in Route Handlers, Server
Actions and a framework-agnostic `src/server` layer that can be extracted later.

## 1. Stack

| Concern | Choice | Notes |
|---|---|---|
| Framework | Next.js 15 App Router, React 19, TypeScript strict | |
| UI | Tailwind v4, shadcn-style primitives on Radix, Lucide icons | tokens in `src/app/globals.css` |
| Client state | Zustand (UI state only), TanStack Query (server state) | |
| Forms | React Hook Form + Zod | the **same Zod schema** validates client and server |
| DB | PostgreSQL via Drizzle ORM | `DATABASE_URL` set → `pg` pool; unset → embedded **PGlite** (real Postgres in WASM) at `.data/pglite` |
| Vectors | pgvector (`@electric-sql/pglite-pgvector` locally) | used for semantic requirement ↔ evidence matching when an embedding provider is configured |
| Migrations | drizzle-kit (`drizzle/` folder, SQL committed) | |
| Cache / rate limit | Redis (`REDIS_URL`), in-memory fallback for single-instance dev | |
| Object storage | S3-compatible (`S3_*`), local-disk fallback in dev | signed URLs for downloads |
| AI | LangChain.js + LangGraph.js, LangSmith tracing via env | provider abstraction in `src/server/ai/provider.ts` |
| Auth | Own implementation: argon2id hashes, opaque DB-backed sessions in httpOnly cookies | no third-party auth dependency |
| Docs | `@react-pdf/renderer` (PDF), `docx` (DOCX) | |
| Tests | Vitest (unit + integration against PGlite) | Playwright E2E planned |

## 2. Code layout

```
src/
  app/                    routes (public, (auth), dashboard/...)
    api/                  route handlers (uploads, exports, AI jobs)
  components/ui/          design-system primitives
  components/<feature>/   feature components
  lib/                    client-safe utils, zod schemas (shared contracts)
  server/                 server-only code ("server-only" import guard)
    db/                   drizzle schema, client, migrations runner
    auth/                 passwords, sessions, rate limit, guards
    services/             business logic per module (pure functions where possible)
    matching/             deterministic scoring engine (no LLM)
    ai/                   provider abstraction, prompts (versioned), LangGraph workflows
    storage/ email/ billing/
```

Rule: **business logic lives only in `src/server/services` and `src/server/matching`.**
Server actions and route handlers are thin: authenticate → validate (Zod) → call service → map result.

## 3. Data isolation

Every user-owned table has `user_id` (FK → users, `on delete cascade`). Services
never accept a row id without the session's `userId`; every query filters by both.
The helper `requireUser()` is the only way to obtain a `userId`.

## 4. Database schema

UUID PKs (`gen_random_uuid()`), `created_at`/`updated_at` on every table,
`deleted_at` soft-delete on user-facing content (resumes, jobs, projects, experiences,
recommendations). Indexes on every FK and on `(user_id, deleted_at)`.

```mermaid
erDiagram
  users ||--o| user_profiles : has
  users ||--o{ sessions : has
  users ||--o{ auth_tokens : "verify/reset"
  users ||--o{ user_skills : has
  skills ||--o{ user_skills : "catalog"
  users ||--o{ experiences : has
  experiences ||--o{ experience_skills : uses
  skills ||--o{ experience_skills : ""
  users ||--o{ projects : has
  projects ||--o{ project_skills : uses
  skills ||--o{ project_skills : ""
  users ||--o{ education : has
  users ||--o{ certifications : has
  users ||--o{ resumes : owns
  resumes ||--o{ resume_sections : contains
  resumes ||--o{ resume_versions : snapshots
  job_descriptions ||--o{ resumes : "targets (optional)"
  users ||--o{ job_descriptions : saves
  job_descriptions ||--o{ jd_requirements : "extracted into"
  resume_analyses }o--|| job_descriptions : for
  resume_analyses }o--o| resumes : "against (optional)"
  resume_analyses ||--o{ match_results : "per requirement"
  jd_requirements ||--o{ match_results : ""
  resume_analyses ||--o{ skill_gaps : finds
  users ||--o{ project_recommendations : receives
  project_recommendations ||--o{ recommendation_skills : addresses
  project_recommendations ||--o{ project_progress : "status history"
  project_recommendations |o--o| projects : "becomes (once verified)"
  users ||--o{ generated_documents : exports
  job_descriptions ||--o{ interview_questions : generates
  users ||--o| subscriptions : has
  users ||--o{ usage_records : meters
  users ||--o{ ai_runs : "token/trace log"
```

Key relationships and constraints:

- `skills` is a shared, normalized catalog (`slug` unique, `category`, `aliases[]`).
  `user_skills (user_id, skill_id)` unique, with `proficiency` (1–5) and `years`.
- `experience_skills` / `project_skills` link evidence to catalog skills. This is what
  makes matching explainable: "PostgreSQL" is demonstrated *by experience X* or *by project Y*.
- `projects.verification_status`: `unverified | verified`. Only verified projects
  (or user-authored portfolio projects) count as evidence.
- `project_recommendations.status`: `recommended → planned → in_progress → completed → verified`.
  `project_progress` records every transition. A recommendation is converted into a
  `projects` row **only** on `verified`, after the user supplies real implementation details.
- `jd_requirements`: `kind` (skill/experience/education/certification/responsibility),
  `importance` (`required|preferred`), optional `skill_id`, `min_years`, `embedding vector(1536)`.
- `resume_analyses` stores a snapshot of weights and component scores; `match_results`
  stores one row per requirement with `status` and JSON `evidence`.
- `resume_versions` stores the full rendered resume JSON for each save → diff/compare.
- `usage_records (user_id, feature, period)` + `subscriptions.plan` drive entitlements.

## 5. Matching engine (deterministic)

The LLM never produces the score. For each `jd_requirement` the engine collects
evidence from the profile and assigns a status:

| Status | Meaning | Credit |
|---|---|---|
| `demonstrated_employment` | skill linked to an experience | 1.0 (scaled by years vs required) |
| `demonstrated_project` | skill linked to a verified project | 0.85 |
| `listed_only` | present in skills list, no supporting evidence ("poorly represented") | 0.5 |
| `needs_verification` | only semantic/alias match, or unverified project | 0.3 |
| `missing` | no evidence | 0 |

Required requirements weigh 2× preferred. Component scores (technical skills,
experience, projects, responsibilities, education/certifications, keywords) are
weighted averages; the overall score is `Σ weight_i × component_i` with
**configurable weights** (default 35/25/20/10/10). Every match result carries its
evidence list (source type, source id, label, years). Keyword coverage is reported
separately and does not change the job match score.

Job Match Score and Resume Quality (ATS) Score are separate and never combined.

## 6. AI workflows

Provider abstraction: `getChatModel(task)` returns a LangChain `BaseChatModel`
for one AI task. Each task has its own model, set in `src/server/ai/models.ts`
and overridable from the environment without code changes:

| Task | Env vars | Default |
|---|---|---|
| `jd_extraction` | `AI_JD_EXTRACTION_MODEL`, `AI_JD_EXTRACTION_EFFORT` | `claude-opus-5-5`, medium |
| `resume_extraction` | `AI_RESUME_EXTRACTION_MODEL`, `AI_RESUME_EXTRACTION_EFFORT` | `claude-opus-5-5`, medium |
| `resume_rewrite` | `AI_RESUME_REWRITE_MODEL`, `AI_RESUME_REWRITE_EFFORT` | `claude-opus-5-5`, high |

`AI_DEFAULT_MODEL` / `AI_DEFAULT_EFFORT` apply to every task without its own
setting. The vendor follows the model id (`claude-*` → Anthropic, otherwise
OpenAI). Claude calls send no temperature (current models reject it), use
`effort` for thinking depth, and use native structured outputs
(`output_config.format`) instead of a forced tool call. An invalid effort value
fails with a clear error. To add a task: add it to `AI_TASKS`/`TASK_DEFAULTS`
and pass `task` to `runStructured`. If the task's model has no key, AI
features return a typed `AI_NOT_CONFIGURED` error and the UI says so (or falls
back to rule-based parsing where one exists). No fake output.

Workflows (each a small LangGraph graph, independently testable):

1. **JD extraction** — sanitize → extract (structured output, Zod) → normalize skills against catalog → validate.
2. **Profile analysis** — summarize strengths, infer seniority (advisory only).
3. **Skill matching** — deterministic engine; LLM optional only for responsibility ↔ achievement semantic pairing, which can only *propose* `needs_verification`.
4. **Resume generation** — select content → rewrite bullets with a "no new facts" constraint → fact-check node diffs entities (companies, technologies, numbers) against profile and rejects additions.
5. **Resume optimization** — same as 4 plus JD terminology; output is a list of per-change suggestions the user accepts/rejects.
6. **Project recommendation** — takes gaps from the engine, generates projects, rejects any that only cover skills the user already has.
7. **ATS evaluation** — deterministic checks (structure, dates, contact, verbs, repetition, extractability) + optional LLM grammar pass.
8. **Interview prep** — questions grounded in JD requirements and the user's actual evidence.

Cross-cutting: prompts are versioned (`prompts/<name>.v<N>.ts`, version stored on
each `ai_runs` row), retries with backoff, token usage recorded, LangSmith tracing
enabled by `LANGSMITH_TRACING=true`.

**Prompt-injection defence:** uploaded/pasted JD text is wrapped in delimited
`<untrusted_document>` blocks, the system prompt states it is data only, control
sequences are stripped, output is schema-validated, and extracted output can only
populate fields — it never triggers tool calls.

## 7. Security

argon2id hashing; opaque 256-bit session tokens, only SHA-256 hash stored; httpOnly,
SameSite=Lax, Secure in prod cookies; rate limiting on auth and AI endpoints;
single-use, expiring, hashed email verification and reset tokens; uploads limited to
PDF/DOCX by magic bytes + size cap (5 MB); signed download URLs; GDPR-style export and
account deletion; secrets only via env.

## 8. Subscriptions

Plans and limits live in `src/server/billing/plans.ts` (config, not hard-coded
prices). `assertEntitlement(userId, feature)` checks plan + `usage_records`.
Billing provider is an interface (`BillingProvider`); none is assumed. Until one is
configured, the billing page shows the current plan and says checkout is not configured.
