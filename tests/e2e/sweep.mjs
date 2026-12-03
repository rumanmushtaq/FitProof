// Page sweep: every route x {desktop, phone} x {light, dark}.
// Records HTTP status, console/page errors, horizontal overflow (and the culprit elements),
// and axe-core WCAG 2.1 AA violations. Writes test-results/e2e/sweep-results.json and screenshots.
// Usage: npm run test:e2e:pages [-- "<route regex>"]   (exits 1 if any page has a problem)
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const PROJECT = process.cwd();
const OUT = path.join(PROJECT, "test-results/e2e");
const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3123";
// Uses the installed Google Chrome; set CHROME_PATH to use a different Chrome/Chromium binary.
const LAUNCH = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" };
const AXE = path.join(PROJECT, "node_modules/axe-core/axe.min.js");
const user = JSON.parse(fs.readFileSync(path.join(PROJECT, "tests/fixtures/dev-user.json"), "utf8"));
const ONLY = process.argv[2] ? new RegExp(process.argv[2]) : null;
fs.mkdirSync(path.join(OUT, "shots"), { recursive: true });

const PUBLIC = ["/", "/features", "/pricing", "/login", "/register", "/forgot-password", "/reset-password?token=invalid-token", "/verify-email?token=invalid-token"];
const VIEWPORTS = { desktop: { width: 1280, height: 800 }, phone: { width: 375, height: 812 } };
const THEMES = ["light", "dark"];

async function login(browser) {
  const ctx = await browser.newContext({ viewport: VIEWPORTS.desktop });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector("#email");
  await page.waitForTimeout(1500); // hydration
  await page.fill("#email", user.email);
  await page.fill("#password", user.password);
  await Promise.all([page.waitForURL(/\/dashboard/, { timeout: 30000 }), page.click('button[type="submit"]')]);
  const state = await ctx.storageState();
  // discover dynamic ids
  const ids = await page.evaluate(async () => {
    const grab = async (u, re) => [...(await (await fetch(u)).text()).matchAll(re)].map((m) => m[1]);
    const jobs = await grab("/dashboard/jobs", /href="(\/dashboard\/jobs\/[0-9a-f-]{36})"/g);
    const res = await grab("/dashboard/resumes", /href="(\/dashboard\/resumes\/[0-9a-f-]{36})"/g);
    const an = await grab("/dashboard", /href="(\/dashboard\/analysis\/[0-9a-f-]{36})"/g);
    return [...new Set([jobs[0], res[0], an[0]].filter(Boolean))];
  });
  await ctx.close();
  return { state, ids };
}

async function check(browser, route, vpName, theme, storageState) {
  const ctx = await browser.newContext({ viewport: VIEWPORTS[vpName], colorScheme: theme, storageState, reducedMotion: "reduce" });
  await ctx.addInitScript((t) => localStorage.setItem("cl-ui", JSON.stringify({ state: { theme: t }, version: 0 })), theme);
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 300)));
  page.on("pageerror", (e) => errors.push("PAGEERROR " + e.message.slice(0, 300)));
  page.on("response", (r) => r.status() >= 500 && errors.push(`HTTP ${r.status()} ${r.url()}`));
  let status = 0;
  try {
    const resp = await page.goto(BASE + route, { waitUntil: "domcontentloaded", timeout: 90000 });
    status = resp?.status() ?? 0;
    await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
  } catch (e) {
    errors.push("NAV " + e.message.slice(0, 200));
  }
  await page.waitForTimeout(400);
  const finalUrl = page.url().replace(BASE, "");
  const overflow = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const sw = document.documentElement.scrollWidth;
    const culprits = [];
    if (sw > vw + 1) {
      for (const el of document.querySelectorAll("body *")) {
        const r = el.getBoundingClientRect();
        if (r.right > vw + 1 && r.width > 0 && getComputedStyle(el).position !== "fixed") {
          culprits.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 80)} right=${Math.round(r.right)}`);
          if (culprits.length >= 5) break;
        }
      }
    }
    return { vw, sw, culprits };
  });
  await page.addScriptTag({ path: AXE });
  const axe = await page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }, resultTypes: ["violations"] });
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, sample: v.nodes.slice(0, 3).map((n) => ({ t: n.target.join(" "), s: (n.failureSummary || "").split("\n").slice(1, 2).join(" ").slice(0, 160) })) }));
  });
  const shot = `${OUT}/shots/${(route.replace(/[^a-z0-9]+/gi, "_") || "home").slice(0, 60)}_${vpName}_${theme}.png`;
  await page.screenshot({ path: shot, fullPage: true });
  await ctx.close();
  return { route, vp: vpName, theme, status, finalUrl, errors, overflow: overflow.sw > overflow.vw + 1 ? overflow : null, axe, shot };
}

const browser = await chromium.launch(LAUNCH);
const { state, ids } = await login(browser);
const APP = [
  "/dashboard", "/dashboard/profile", "/dashboard/skills", "/dashboard/experience", "/dashboard/projects", "/dashboard/education",
  "/dashboard/certifications", "/dashboard/import", "/dashboard/jobs", "/dashboard/jobs/new", "/dashboard/resumes", "/dashboard/settings", "/dashboard/billing",
  ...ids,
];
const jobs = [...PUBLIC.map((r) => [r, undefined]), ...APP.map((r) => [r, state])].filter(([r]) => !ONLY || ONLY.test(r));
const results = [];
for (const [route, st] of jobs) for (const vp of Object.keys(VIEWPORTS)) for (const th of THEMES) {
  const r = await check(browser, route, vp, th, st);
  results.push(r);
  const flag = [r.status >= 400 ? `status ${r.status}` : "", r.errors.length ? `${r.errors.length} err` : "", r.overflow ? "OVERFLOW" : "", r.axe.length ? `axe:${r.axe.map((a) => a.id + "x" + a.n).join(",")}` : ""].filter(Boolean).join(" | ");
  console.log(`${route.padEnd(52)} ${vp.padEnd(7)} ${th.padEnd(5)} ${r.status} ${flag || "ok"}`);
}
fs.writeFileSync(path.join(OUT, "sweep-results.json"), JSON.stringify(results, null, 2));
await browser.close();
const bad = results.filter((r) => r.status !== 200 || r.errors.length || r.overflow || r.axe.length);
console.log(`
${results.length - bad.length}/${results.length} page loads clean`);
process.exit(bad.length ? 1 : 0);
