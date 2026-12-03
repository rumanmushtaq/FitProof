# Development progress

_Last updated: 2026-12-03_

Architecture decision: **Next.js only** (no separate Python/FastAPI service). Server logic lives
in `src/server` (services, matching engine, AI workflows) behind thin server actions and route
handlers. LangChain.js + LangGraph.js replace the Python AI stack; Drizzle + Postgres replace
SQLAlchemy/Alembic.

## Status by phase

| Phase | Scope | Status |
|---|---|---|
| 1 | Architecture, design system, DB schema (28 tables), migrations | ✅ Done |
| 2 | Auth (register, login, logout, verify email, forgot/reset, change password, sessions, rate limits, delete account, data export) | ✅ Backend done + tested; UI see below |
| 3 | Profile: personal info, skills, experience, projects, education, certifications | ✅ Backend done + tested; UI see below |
| 4 | Resume import, resume editor, templates, versions, PDF/DOCX export | ✅ Import from up to 5 PDF/DOCX resumes (merge + review), editor with live preview, 2 ATS-safe templates (Classic, Modern), versions + restore, PDF/DOCX export. Tested. |
| 5 | JD paste/upload (PDF/DOCX), extraction (LLM via LangGraph, rule-based fallback), editable requirements | ✅ Backend done + tested; UI see below |
| 6 | Deterministic match engine, persisted analyses, evidence, gaps, keyword coverage, configurable weights | ✅ Done + tested |
| 7 | JD-specific resume optimizer | 🟡 Deterministic tailoring done + tested (selects/orders real roles, bullets, projects, skills per job; gaps reported, never added). Optional AI rewording behind a deterministic fact gate is written and unit-tested, **not yet run against a real AI provider** (no key on this machine). |
| 8 | Project recommendation engine + progress lifecycle | ⏳ Not started (schema in place) |
| 9 | ATS quality checker, career intelligence | ⏳ Not started |
| 10 | Interview preparation | ⏳ Not started (schema in place) |
| 11 | Subscriptions | 🟡 Plans/limits/usage metering done; no billing provider integration (by design: none assumed) |
| 12 | E2E tests, security review, perf, deploy | 🟡 Dockerfile + compose written, not yet run (Docker daemon unavailable on dev machine) |

## UI routes

Built: `/`, `/features`, `/pricing`, `/login`, `/register`, `/forgot-password`, `/reset-password`,
`/verify-email`, `/dashboard`, `/dashboard/{profile,skills,experience,projects,education,certifications}`,
`/dashboard/jobs`, `/dashboard/jobs/new`, `/dashboard/jobs/[id]`, `/dashboard/analysis/[id]`,
`/dashboard/settings`, `/dashboard/billing`.

Added: `/dashboard/import`, `/dashboard/resumes`, `/dashboard/resumes/[id]`; API `/api/import/parse`,
`/api/resumes/[id]/export?format=pdf|docx`. The job page has a "Resume for this job" card.

Not built yet (shown disabled as "Soon" in the sidebar, no placeholder pages): recommendations,
career, interviews.

## Environment requirements

- Node 20+. Nothing else for local dev (embedded PGlite database).
- Optional: `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` (LLM extraction), `SMTP_URL`, `REDIS_URL`,
  `S3_*`, `LANGSMITH_*`. See `.env.example`.
- AI models are set per task, no code change needed: `AI_DEFAULT_MODEL` / `AI_DEFAULT_EFFORT`, and
  `AI_JD_EXTRACTION_*`, `AI_RESUME_EXTRACTION_*`, `AI_RESUME_REWRITE_*` (`_MODEL`, `_EFFORT`).
  Default for all three: `claude-opus-5-5` (effort medium / medium / high). The vendor follows the
  model id (`claude-*` → Anthropic, otherwise OpenAI). Table in `docs/ARCHITECTURE.md` §6;
  defaults in `src/server/ai/models.ts`.
- Production: Postgres 15+ with `pgvector`.

## Test status (2026-12-03)

- `npm test`: **60/60 passing** (8 files). New (2026-12-03, later): per-task model resolution,
  invalid effort rejected, and the actual Claude request body checked through a stubbed fetch
  (no temperature, no forced tool choice, effort + native structured output present).
- Earlier the same day: resume parser (contact, roles, dates, projects,
  education, certifications, paragraph-style resumes, link lines), multi-resume merge + dedupe,
  re-import adds nothing, import validation, tailoring uses only verbatim profile bullets,
  gaps never on the resume, fact gate, versions/restore, PDF + DOCX render, PDF text read-back,
  resume isolation between users.
- Previously: 35 tests Unit: matching engine, taxonomy, heuristic JD extractor,
  upload sniffing, prompt-injection sanitizer, validation schemas. Integration (real Postgres semantics
  via in-memory PGlite): register/login/sessions, email verification, password reset + session
  revocation, profile CRUD, JD extraction → scored analysis, cross-user isolation, soft delete,
  plan limits, account deletion cascade.
- `tsc --noEmit`: clean. `eslint src tests`: clean. `next build`: passes (25 routes).
- Manual browser pass (localhost, dev mode): register → login → add skill → add role → paste JD →
  rule-based extraction → run analysis → report; mobile width checked for overflow on the report.
  Not manually exercised yet: PDF/DOCX upload, password reset/verify-email links, settings
  (change password, export, delete account), billing page, education/certifications/projects forms.
- No Playwright E2E suite yet.

- Manual browser pass 2 (localhost): uploaded a PDF + a DOCX resume of the same person → merged review
  (1 role with bullets from both files, 17 skills, 2 projects) → import → paste JD → "Create tailored
  resume" → editor (job fit 9/10 keywords, Kafka listed as a gap) → hide bullet, switch template,
  save (v2) → PDF and DOCX downloads (200, correct type). Exported PDFs inspected visually.
- `next build` was not re-run after this round (the dev server was using `.next`).

### Bugs found in the browser pass and fixed
- Registration failed when SMTP was unset in production mode (user created, no session). Email
  delivery is now non-fatal for signup.
- PGlite didn't create its parent data folder, and a failed DB init was cached forever. Both fixed.
- Stale/expired session cookie caused a /login ↔ /dashboard redirect loop (middleware trusted cookie
  presence). Signed-in redirect now happens server-side after validating the session.
- "Add item" in bullet lists didn't move focus to the new row, so typed text was lost.
- Hydration mismatch in the requirements editor (random field-array ids used as element ids).
- Keyword coverage ignored technologies linked to roles/projects and didn't normalize aliases.
- Skills mentioned in a role's description but not tagged were scored "missing"; now
  "needs verification" with the role as evidence (engine 1.1.0).
- Cramped layouts at 1024px (page headers, add-skill row).
- PDF upload failed on Node 20: unpdf's bundled PDF.js needs Node 22's global `Iterator`. Switched to
  the pdfjs-dist v4 legacy build (eval and font loading disabled).
- Education "Bachelor of Science in Computer Science, 2018" kept the year in the degree.
- Education/certification dates known only by year were displayed as "Jan YYYY"; now year only.
- PDF name overlapped the headline.

## Known issues / limitations

- AI calls are still untested against the real Anthropic API (no key on this machine). The request
  shape is tested; what is not verified: that our Zod schemas are accepted by Claude's structured
  outputs, and real output quality. Fixed before any real run: the old code sent `temperature: 0.2`
  and a forced tool call, which LangChain/the API reject for Sonnet 5.5 and Opus 5.5, so the AI
  path could not have worked on the previous default.
- Design refresh (2026-12-03): new tokens (cool paper base, spruce primary, marker-yellow highlight
  reserved for matched evidence and the active page), Bricolage Grotesque + IBM Plex Sans, dark ink
  sidebar, new logo mark, landing hero/steps/CTA rewritten for the resume workflow. Checked in the
  browser on landing, overview and resume editor (light, dark, 375px).
- Design pass 2 (2026-12-03): every page reviewed in the browser (marketing, auth, profile,
  import, jobs, match report, resumes, settings, billing). Changes: split sign-in layout with an
  illustrative evidence panel; uppercase card labels and the repeated "Profile" page label
  removed; found keywords on the match report use the highlighter style; redundant component bar
  chart removed (the bars beside it show the same numbers); page-header buttons now wrap on phones
  (the match report's buttons overflowed at 375px); job picker widened; education shows years
  only; Features/Pricing no longer call resume generation "coming soon". No horizontal overflow
  at 375px on the pages checked. Not reviewed: register/login/reset/verify pages while signed out
  (they share the auth layout checked on forgot-password).
- Aurora redesign (2026-12-03): violet/indigo palette with a lime highlighter, gradient primary
  buttons, input borders raised to 3:1 contrast. Sign-in, register, forgot/reset password now sit
  on a dark aurora background with a glass form card and (desktop only) an illustrative resume
  card. Landing hero and the dashboard welcome header use the same aurora band. Checked: auth at
  1440px and 375px, landing at 1440px (light and dark), dashboard at desktop and 375px. tsc, eslint
  and 57/57 tests pass.
- Aurora polish (2026-12-03): profile, skills, import, jobs list, job detail, match report,
  resumes list, resume editor and billing reviewed in the browser. Match report score card now
  uses the aurora band; import drop zone has a violet tint and gradient icon; the app content area
  has a faint violet glow at the top. Checked in light and dark, and at 375px (no horizontal
  overflow on match report and import). Not individually reviewed: experience, projects,
  education, certifications, settings (same components as the pages above).
- Full browser test (2026-12-03), run against a production build (`next build` + `next start`):
  - Page sweep: 23 routes (8 public, 15 signed-in incl. a job, a match report) x desktop 1280px /
    phone 375px x light / dark = 92 loads. Result: all HTTP 200, 0 console errors, 0 horizontal
    overflow, 0 axe-core WCAG 2.1 A/AA violations.
  - Workflow, as a brand-new user: 21/21 steps passed, 0 console errors. Covers sign-up
    validation, register, import two DOCX resumes, profile check, add JD, match analysis (same
    score on re-run), tailored resume, PDF + Word export (Word text checked: real employer and
    projects present, JD-only skills Kafka/Terraform absent), exported PDF re-imported, another
    user's resume returns 404, data export (no password hash), wrong password rejected, keyboard
    focus visible, account delete, deleted account can't sign in.
  - Fixed from the findings: status text colours raised to 4.5:1 (new warning-ink token), toast
    text colours, links on dark surfaces, danger button in dark mode, unlabelled progress bars,
    account menu name, file input nested inside the drop zone, focusable hidden chart, resume
    preview scroll region focusable, disabled upgrade control role. Rule-based JD parsing now reads
    the company from "Company — Location" or "Title at Company" (3 new unit tests; 60 total).
  - Seen only on the dev server under heavy load: an occasional hydration-attribute warning. Not
    reproducible in 40 clean dev loads and absent in production.
  - Not covered: the real AI path (no API key; rule-based fallback used throughout), email delivery
    (verify / reset links), Safari and Firefox, screen-reader testing by a person. The scripts are
    in `tests/e2e/` (`npm run test:e2e:flow`, `npm run test:e2e:pages`; see README).

- Rule-based JD extraction is good on structured JDs (headed sections, bullets) and weaker on
  prose-only JDs; configure an AI provider for best results. Users can always edit requirements.
- Responsibility matching is lexical (token coverage). Semantic matching with pgvector embeddings
  is designed (column exists) but not wired up yet.
- In-memory rate limiting is per-process; set `REDIS_URL` for multi-instance deployments.
- `npm audit` reports advisories in transitive dev dependencies from the scaffold; not yet triaged.
- esbuild's postinstall is blocked on this Windows machine; dev deps were installed with `--ignore-scripts`
  (esbuild still works). A normal `npm install` elsewhere is unaffected.
- Skills can't be renamed or re-categorised after creation (upsert keys on the skill).
- Rule-based resume parsing needs section headings; unusual layouts (two-column PDFs, tables,
  scanned images) parse poorly. Configure an AI provider for those; the review step catches errors.
- A role dated by year only ("2019 – 2021") is stored as January of that year; the review screen
  shows the month so the user can correct it.
- Tailored resumes include only completed projects; the "add a project" path for gaps links to the
  Projects page (Phase 8 recommendations not built yet).

## Next implementation steps

1. Run the AI path (resume extraction + tailoring rewrite) against a real provider key and add
   eval fixtures (fabrication bait, injection) for both prompts.
2. Per-change accept/reject for AI rewrites (today: rewrites that pass the fact gate are applied;
   the user can revert any bullet to its original wording).
3. Phase 8: recommendation workflow driven by `skill_gaps`, lifecycle with verification gate, re-score on verify.
4. Playwright E2E for auth → profile → JD → analysis.
5. Embedding-based requirement ↔ evidence matching (pgvector).
