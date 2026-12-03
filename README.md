# Fitproof

Evidence-based career intelligence. Build a verified professional profile once,
match it against any job description, see exactly which requirements you meet,
how you meet them, and what's missing.

A single **Next.js 15** application: UI, server actions, route handlers, Drizzle/Postgres,
LangChain.js/LangGraph AI workflows. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
and [DEVELOPMENT_PROGRESS.md](DEVELOPMENT_PROGRESS.md).

## Quick start (no Docker, no database setup)

```bash
npm install
cp .env.example .env.local     # optional: add ANTHROPIC_API_KEY or OPENAI_API_KEY
npm run dev                    # http://localhost:3000
```

With `DATABASE_URL` empty the app uses **embedded PGlite** (real Postgres + pgvector compiled
to WASM), stored in `.data/pglite` and migrated automatically on first request.
Without SMTP, verification and password-reset links are printed to the dev server log.
Without an AI key, JD extraction uses the rule-based extractor and says so in the UI.

## Full stack with Docker

```bash
docker compose up -d db redis minio mailpit   # infra only, then run `npm run dev` with DATABASE_URL set
docker compose --profile full up --build      # everything, app on :3000, Mailpit UI on :8025
```

For a standalone Postgres: `DATABASE_URL=postgres://… npm run db:migrate`.

## Scripts

| Script | Purpose |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm test` | Vitest unit + integration tests (integration runs against in-memory PGlite) |
| `npm run test:e2e:flow` | Browser test of the whole workflow as a new user (see below) |
| `npm run test:e2e:pages` | Browser check of every page: desktop + phone, light + dark (see below) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run db:generate` | Generate a SQL migration from `src/server/db/schema.ts` |
| `npm run db:migrate` | Apply migrations to `DATABASE_URL` |

## Browser tests

Two scripts in `tests/e2e/` drive a real Chrome against a running app (default
`http://localhost:3123`; set `E2E_BASE_URL` to change it). They use the installed Google Chrome;
set `CHROME_PATH` to point at another Chrome/Chromium binary. Start the app first (`npm run dev`,
or `npm run build && npm start` for a production check, which is much faster).

- `npm run test:e2e:flow` registers a throwaway account, imports two DOCX resumes built from
  `tests/fixtures/resumes.ts`, adds a job description, runs a match (twice, to check the score is
  repeatable), builds a tailored resume, exports PDF and Word (and checks the Word text contains
  only real experience), re-imports the PDF, checks data export, access control, keyboard focus
  and sign-in, then deletes the account. Exits 1 if any step fails.
- `npm run test:e2e:pages` signs in as the dev user in `tests/fixtures/dev-user.json` and loads
  every page at 1280px and 375px in light and dark mode. It flags non-200 responses, console
  errors, horizontal overflow and axe-core WCAG 2.1 A/AA violations. Pass a route regex to check
  only some pages, e.g. `npm run test:e2e:pages -- "^/dashboard"`. Exits 1 on any problem.

Screenshots, exported files and JSON results go to `test-results/e2e/` (git-ignored).

## Principles

- The profile is the single source of truth. Nothing is fabricated: AI output may only
  rephrase verified facts, and in-progress or recommended projects never count as evidence.
- Scores are computed by deterministic code (`src/server/matching/engine.ts`), never by an LLM.
  Every requirement carries evidence and an explanation.
- Job Match Score and Resume Quality Score are separate and never combined.
- Uploaded documents are untrusted data, never instructions.
