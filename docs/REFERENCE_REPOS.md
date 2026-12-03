# Open-source reference study (2026-12-03)

Nine open-source projects close to Fitproof were studied from their source code (GitHub API +
raw files). Key claims were spot-checked against the actual files. UI quality was judged from
component/style code, not screenshots.

## Verdict

**No single repo is "perfect" for Fitproof.** Each one excels at one layer:

| Layer | Best reference | License | Why |
|---|---|---|---|
| Scoring + safe tailoring | **srbhr/Resume-Matcher** (29.5k★) | Apache-2.0 | Deterministic weighted ATS score with weight redistribution; LLM edits only via path-addressed diffs that must quote the original; identity fields locked; novel-number + low-similarity grounding flags; PDF text read-back. Closest in philosophy and stack. |
| Resume editor, templates, export, engineering | **reactive-resume/reactive-resume** (46.3k★) | MIT | 18 templates from shared primitives; one render path for preview and export; typed version snapshots; AI prompt forbids scores ("the deterministic report carries the only number"); deterministic JD matcher; ~630 tests + Playwright CI. Code can be reused. |
| Evidence model + explainability | **career-ops-hq/career-ops** (86.2k★) | MIT | Requirement → verbatim JD quote → CV evidence table; evidence tiers (stated / structural / inferred); importance decided from the JD *before* reading the CV; deterministic fact gate on every generated document; "score levers" UI. Score itself is LLM-judged (we won't copy that). |
| Profile → tailored resume without fabrication | **AienTech/dossier** (5.6k★) | AGPL-3.0 | Tailoring returns bullets keyed to existing profile IDs, each tagged with the requirement it serves; post-generation fact guard flags unsourced numbers/names/credentials as "check this". Ideas only (AGPL). |
| Resume import parser | xitanggg/open-resume (9k★) | AGPL-3.0 | Offline feature-scoring PDF parser; same components rendered as HTML preview and react-pdf export. Dormant since 2024. Ideas only. |
| Process ideas | ai-job-search-dev/ai-job-search (74.4k★) | MIT | Reviewer pass that can only propose profile-backed edits; "echo traps" (reuse hard keywords, never copy the posting's voice); skill-gap heatmap across saved JDs. |
| SaaS plumbing | DaKheera47/job-ops (4.2k★) | AGPL + Commons Clause | Multi-user auth, quotas, per-purpose model overrides. **License forbids reuse in a paid product.** Ideas only. |
| Weaker references | JadeAI (2k★), Gsync/jobsync (1.6k★) | Apache / MIT | LLM-generated scores (opposite of our design); JadeAI duplicates every template for preview vs export. jobsync's promptfoo eval suites are worth copying. |

**Ranking for Fitproof:** 1. Resume-Matcher · 2. Reactive Resume · 3. career-ops · 4. Dossier ·
5. ai-job-search · 6. open-resume · 7. job-ops · 8. jobsync · 9. JadeAI.

Fitproof's own position: none of these combine (a) a multi-user SaaS, (b) a deterministic,
evidence-classified score (employment vs project vs listed vs needs-verification vs missing), and
(c) structurally non-fabricating generation. That combination is our differentiator.

## Ideas to adopt, mapped to Fitproof phases

| # | Idea | Source | Phase |
|---|---|---|---|
| 1 | Show verbatim JD quote next to the profile evidence for every requirement; sort unmet before met within importance band | career-ops | 6 (now) |
| 2 | "Score levers" panel: holding you back / close / strengths / verify, plus a methodology explainer | career-ops | 6 (now) |
| 3 | Decide requirement importance from the JD alone, before matching; tag stated / inferred | career-ops | 5 |
| 4 | Must-have caps on the overall score (one required item missing caps the score), shown with the reason | Dossier | 6 |
| 5 | Resume schema: section-ID arrays per column/page, `hidden` flags, Zod `.describe()` reused as the LLM JSON schema | Reactive Resume | 4 |
| 6 | Templates as thin layouts over shared primitives, one render path for preview and export, "ATS-safe" tag | Reactive Resume | 4 |
| 7 | Typed version snapshots (auto / named / ai / sent / before-restore) | Reactive Resume | 4 |
| 8 | Tailoring returns only references: bullets keyed to profile item IDs + the requirement each serves; skills filtered to the profile | Dossier | 7 |
| 9 | LLM edits as path-addressed diffs that must quote the original; allowlisted paths; identity fields locked | Resume-Matcher | 7 |
| 10 | Fact gate after generation: unsourced numbers, years, names, credentials → "check this" chips | Dossier, career-ops, Resume-Matcher | 7 |
| 11 | ATS check runs on the exported PDF's re-extracted text ("what the ATS reads") | Reactive Resume, Resume-Matcher | 9 |
| 12 | Skill-gap heatmap across all saved JDs, feeding project recommendations | ai-job-search | 8 |
| 13 | Prompt eval suites with adversarial fixtures (injection, fabrication bait) in CI | jobsync | 12 |
| 14 | Playwright + typecheck + tests in GitHub Actions CI | Reactive Resume | 12 |

## "Which one actually works best?" (evidence, 2026-12-03)

Judged on evidence of working software, not stack: last 30 completed CI runs, open bug-labelled
issues, release cadence, and test depth from the code study. None of the apps were run locally
(running third-party code from the internet was out of scope).

| Repo | CI health (recent runs) | Open bugs | Releases | Tests gating releases | Workflow coverage vs Fitproof |
|---|---|---|---|---|---|
| Reactive Resume | Green on main (CI, Docker, mobile) | 1 | v6.1.2, every ~2 weeks | ~630 test files + Playwright (Chromium, WebKit) in CI | Resume editor, export, versions, JD keyword check, tracker |
| Dossier | Releases/images green; docs site failing 6/22 | 5 | v1.15.x, several per week | ~376 test files, vitest + Playwright | **Full loop**: profile → JD → requirement scoring → tailored resume + cover letter → fact check → versions → tracker |
| jobsync | 20/21 CI green | 0 | v1.2.x, every ~2 weeks | ~440 test files | Tracker + basic resume + LLM job match |
| Resume-Matcher | Docker publish failing 5 of 8 | 6 | v1.4.0, every ~6 weeks | Tests only in a local pre-push hook, not CI | Upload → tailor → diff review → PDF |
| career-ops | Green (triage/CodeQL/web) | **54** | Frequent | Sharded test suite | JD evaluation → tailored PDF → tracker (CLI-driven) |

**Most reliable product:** Reactive Resume. **Best working workflow to replicate:** Dossier —
it is the only one that implements Fitproof's whole loop end to end and ships tested releases
several times a week. Use Reactive Resume as the quality bar for the resume editor and export.
