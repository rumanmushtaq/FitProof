#!/usr/bin/env node
// Claude helper: rewords tailored resumes with Claude Code, signed in with the site owner's Claude plan,
// so Fitproof needs no Claude API key. Two ways to run it:
//   - GitHub Actions runs `--once` with a token from `claude setup-token`, so no computer has to stay on:
//     this repository's claude-resume.yml, or a claude-fitproof.yml in another repository of yours that
//     already holds a Claude login (e.g. the one running claude-seo).
//   - On a laptop: `npm run claude-helper`, left open.
//
// `--once`: do every waiting job, then exit (non-zero when Fitproof cannot be reached or a job failed).
//
// It asks Fitproof for waiting jobs, runs `claude -p` with no tools (it can only answer), and sends the
// answer back. Fitproof fact-checks every change before saving it as a new resume version.
// Privacy: the repository may be public, so this script never prints resume text, only job ids.
//
// Settings (from .env.local or the environment):
//   HELPER_FITPROOF_URL  the site address, e.g. https://fitproof.vercel.app (default: APP_URL)
//   HELPER_SECRET        the site's CLAUDE_HELPER_SECRET (default: CLAUDE_HELPER_SECRET). On GitHub Actions
//                        with `permissions: id-token: write` it may be left out: the helper then signs in
//                        with GitHub's OIDC token, which Fitproof accepts when CLAUDE_HELPER_GITHUB_OWNER is set.
//   HELPER_MODEL         optional Claude model for `claude --model`

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

if (existsSync('.env.local')) process.loadEnvFile('.env.local');
const SITE = (process.env.HELPER_FITPROOF_URL || process.env.APP_URL || '').replace(/\/$/, '');
const SECRET = process.env.HELPER_SECRET || process.env.CLAUDE_HELPER_SECRET || '';
const MODEL = process.env.HELPER_MODEL || '';
const EVERY_MS = 60_000;
const ONCE = process.argv.includes('--once');
const ONCE_BUDGET_MS = 20 * 60_000; // a run stops taking new jobs after this; the next run continues
const CLAUDE_TIMEOUT_MS = 8 * 60_000;

const OIDC_URL = process.env.ACTIONS_ID_TOKEN_REQUEST_URL;
const OIDC_REQUEST_TOKEN = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
if (!SITE || (!SECRET && !OIDC_URL)) {
  console.error('Set HELPER_FITPROOF_URL and HELPER_SECRET (your Fitproof address and its CLAUDE_HELPER_SECRET).');
  process.exit(1);
}

/** The secret, or a fresh GitHub OIDC token (they expire after a few minutes). */
async function credential() {
  if (SECRET) return SECRET;
  const res = await fetch(`${OIDC_URL}&audience=fitproof-claude-helper`, { headers: { Authorization: `bearer ${OIDC_REQUEST_TOKEN}` } });
  if (!res.ok) throw new Error(`GitHub did not give an OIDC token (${res.status}). The workflow needs permissions: id-token: write.`);
  return (await res.json()).value;
}

const log = (...a) => console.log(new Date().toLocaleTimeString(), ...a);

async function site(pathname, init = {}) {
  const res = await fetch(`${SITE}${pathname}`, {
    ...init,
    headers: { Authorization: `Bearer ${await credential()}`, 'Content-Type': 'application/json', ...init.headers },
  });
  if (res.status === 401) {
    throw new Error(SECRET
      ? 'Fitproof refused the secret. HELPER_SECRET must match its CLAUDE_HELPER_SECRET.'
      : 'Fitproof refused this workflow. Set CLAUDE_HELPER_GITHUB_OWNER there to the owner of this repository; the workflow file must be claude-fitproof.yml or claude-resume.yml on main.');
  }
  if (res.status === 404 && pathname === '/api/claude-helper/jobs') throw new Error('The Claude helper is off on Fitproof. Set CLAUDE_HELPER_SECRET (32+ characters) or CLAUDE_HELPER_GITHUB_OWNER there and redeploy.');
  if (!res.ok) throw new Error(`Fitproof answered ${res.status}`);
  return res.json();
}

/** Runs Claude Code in print mode with no tools, prompt on stdin. Resolves with its JSON output. */
function runClaude(job, dir) {
  return new Promise((resolve, reject) => {
    const args = ['-p', '--output-format', 'json', '--json-schema', JSON.stringify(job.schema), '--system-prompt', job.system, '--tools', '', '--no-session-persistence'];
    if (MODEL) args.push('--model', MODEL);
    const child = spawn('claude', args, { cwd: dir, shell: false, windowsHide: true });
    let out = '';
    let err = '';
    const timer = setTimeout(() => { child.kill(); reject(new Error('Claude took longer than 8 minutes')); }, CLAUDE_TIMEOUT_MS);
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', (e) => {
      clearTimeout(timer);
      reject(e.code === 'ENOENT' ? new Error('Claude Code is not installed. Install it and sign in with `claude` once.') : e);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      const parsed = (() => { try { return JSON.parse(out); } catch { return undefined; } })();
      if (code !== 0 || !parsed) {
        // Claude Code's `result` says why (e.g. an expired sign-in), else stderr's first line (a usage error).
        // Neither holds resume text, which goes in on stdin.
        const why = parsed?.is_error ? String(parsed.result ?? '') : err.trim().split('\n')[0];
        return reject(new Error(why.slice(0, 200) || `Claude Code exited with ${code}`));
      }
      resolve(parsed);
    });
    child.stdin.end(job.prompt);
  });
}

/** The answer object from Claude Code's JSON output: the structured answer, or JSON inside the text. */
function answerFrom(output) {
  if (output.is_error) throw new Error(String(output.result ?? 'Claude reported an error').slice(0, 200));
  if (output.structured_output && typeof output.structured_output === 'object') return output.structured_output;
  const text = String(output.result ?? '');
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('Claude did not answer with JSON');
  return JSON.parse(text.slice(start, end + 1));
}

async function work(job) {
  // An empty folder, so Claude Code picks up no project files or settings.
  const dir = await mkdtemp(path.join(os.tmpdir(), 'fitproof-claude-'));
  try {
    log(`Job ${job.id}: rewording…`);
    const output = answerFrom(await runClaude(job, dir));
    const { result } = await site(`/api/claude-helper/jobs/${job.id}`, { method: 'POST', body: JSON.stringify({ output }) });
    log(`Job ${job.id}: ${result === 'saved' ? 'saved' : `not saved (${result})`}`);
    return result === 'saved' || result === 'skipped';
  } catch (e) {
    log(`Job ${job.id}: failed: ${e.message}`);
    await site(`/api/claude-helper/jobs/${job.id}`, { method: 'POST', body: JSON.stringify({ error: e.message }) }).catch(() => undefined);
    return false;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

if (ONCE) {
  log(`Claude helper for ${SITE}, one run.`);
  const started = Date.now();
  let done = 0;
  let failed = 0;
  try {
    // Fitproof hands out two jobs at a time; ask again until none are left.
    while (Date.now() - started < ONCE_BUDGET_MS) {
      const { jobs } = await site('/api/claude-helper/jobs');
      if (!jobs.length) break;
      for (const job of jobs) { if (await work(job)) done++; else failed++; }
    }
  } catch (e) {
    log(e.message);
    process.exit(1);
  }
  if (!done && !failed) log('No resumes are waiting for Claude.');
  else log(`Done ${done}, failed ${failed}.`);
  process.exit(failed ? 1 : 0); // a red run on GitHub, so a failure is seen
}

log(`Claude helper for ${SITE}. Leave this window open; press Ctrl+C to stop.`);
for (;;) {
  try {
    const { jobs } = await site('/api/claude-helper/jobs');
    for (const job of jobs) await work(job);
  } catch (e) {
    log(e.message);
  }
  await new Promise((r) => setTimeout(r, EVERY_MS));
}
