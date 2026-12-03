// End-to-end workflow in a real browser, as a brand-new user:
// register -> import 2 DOCX resumes -> profile check -> add JD -> match -> tailored resume
// -> export PDF + Word (content checked) -> re-import the exported PDF -> data export
// -> negative checks -> sign out / sign in -> delete account -> sign-in must fail.
// Usage: npm run test:e2e:flow   (creates and then deletes a throwaway account; exits 1 on any failure)
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";

const PROJECT = process.cwd();
const OUT = path.join(PROJECT, "test-results/e2e");
const req = createRequire(path.join(PROJECT, "package.json"));
const docx = req("docx");
const mammoth = req("mammoth");
const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3123";
// Uses the installed Google Chrome; set CHROME_PATH to use a different Chrome/Chromium binary.
const LAUNCH = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" };
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const step = async (name, fn) => {
  const t = Date.now();
  try {
    const note = await fn();
    results.push({ name, ok: true, note: note ?? "" });
    console.log(`PASS  ${name}${note ? "  — " + note : ""}  (${Date.now() - t}ms)`);
  } catch (e) {
    results.push({ name, ok: false, note: e.message.split("\n")[0] });
    console.log(`FAIL  ${name}  — ${e.message.split("\n").slice(0, 3).join(" ")}`);
    await page.screenshot({ path: `${OUT}/FAIL_${name.replace(/\W+/g, "_")}.png`, fullPage: true }).catch(() => {});
  }
};
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };

// --- fixtures: two real DOCX files built from the test resume texts
const src = fs.readFileSync(path.join(PROJECT, "tests/fixtures/resumes.ts"), "utf8");
const text = (n) => src.match(new RegExp(`export const ${n} = \`([\\s\\S]*?)\`;`))[1];
async function makeDocx(t, file) {
  const doc = new docx.Document({ sections: [{ children: t.split("\n").map((l) => new docx.Paragraph({ children: [new docx.TextRun(l)] })) }] });
  fs.writeFileSync(file, await docx.Packer.toBuffer(doc));
}
await makeDocx(text("RESUME_A"), OUT + "/sara-2024.docx");
await makeDocx(text("RESUME_B"), OUT + "/sara-2021.docx");
const MUST_NOT_APPEAR = ["Kafka", "Terraform"]; // asked for by the JD, absent from both resumes

const JD = `Senior Backend Engineer
Northwind Pay — Remote

About the role
We are hiring a Senior Backend Engineer to build our payments platform.

Requirements
- 5+ years of backend development experience
- Strong Node.js and TypeScript
- PostgreSQL and Redis in production
- Experience with AWS and Docker
- Kubernetes experience
- Kafka or other event streaming

Nice to have
- Terraform
- GraphQL

Responsibilities
- Design and build REST APIs
- Mentor engineers
- Improve latency and reliability of payment services`;

// test-only account, created on localhost; saved locally, never printed
const creds = { name: "E2E Tester", email: `e2e-${Date.now()}@example.test`, password: "Tst-" + crypto.randomBytes(9).toString("base64url") + "9a!" };
fs.writeFileSync(OUT + "/e2e-user.json", JSON.stringify(creds));

const browser = await chromium.launch(LAUNCH);
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage();
page.setDefaultTimeout(45000);
const consoleErrors = [];
page.on("console", (m) => m.type() === "error" && consoleErrors.push(`${page.url().replace(BASE, "")}: ${m.text().slice(0, 200)}`));
page.on("pageerror", (e) => consoleErrors.push(`PAGEERROR ${page.url().replace(BASE, "")}: ${e.message.slice(0, 200)}`));
const AXE = path.join(PROJECT, "node_modules/axe-core/axe.min.js");
const axeCheck = async () => {
  await page.addScriptTag({ path: AXE });
  const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }, resultTypes: ["violations"] })).violations.map((x) => `${x.id}x${x.nodes.length}: ${x.nodes[0].target.join(" ")} ${(x.nodes[0].failureSummary || "").split(String.fromCharCode(10))[1] || ""}`));
  return v;
};
const go = async (p) => { await page.goto(BASE + p, { waitUntil: "domcontentloaded", timeout: 90000 }); await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {}); };
const body = () => page.locator("body").innerText();
let jobUrl, resumeUrl, resumeId;

await step("Signed-out /dashboard redirects to sign-in", async () => {
  await go("/dashboard/jobs");
  expect(/\/login/.test(page.url()), `ended on ${page.url()}`);
  return page.url().replace(BASE, "");
});

await step("Register validation blocks a weak password", async () => {
  await go("/register");
  await page.waitForTimeout(1200);
  await page.fill("#name", "x");
  await page.fill("#email", "not-an-email");
  await page.fill("#password", "short");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForTimeout(800);
  expect(/\/register/.test(page.url()), "should stay on /register");
  const invalid = await page.locator('[aria-invalid="true"]').count();
  expect(invalid >= 1, "no field marked invalid");
  return `${invalid} fields flagged`;
});

await step("Register a new account", async () => {
  await page.fill("#name", creds.name);
  await page.fill("#email", creds.email);
  await page.fill("#password", creds.password);
  await Promise.all([page.waitForURL(/\/dashboard|verify/, { timeout: 60000 }), page.getByRole("button", { name: "Create account" }).click()]);
  return page.url().replace(BASE, "");
});

await step("Welcome checklist shown for new user", async () => {
  await page.waitForLoadState("networkidle").catch(() => {});
  const t = await body();
  expect(/Welcome to Fitproof/.test(t), "no welcome title");
  expect(/Get set up in four steps/.test(t), "no checklist");
});

await step("Import rejects a non-resume file type", async () => {
  await go("/dashboard/import");
  fs.writeFileSync(OUT + "/notes.txt", "hello");
  await page.setInputFiles('input[aria-label="Choose resume files"]', OUT + "/notes.txt");
  await page.waitForTimeout(800);
  const readBtn = page.getByRole("button", { name: /^Read / });
  const disabled = await readBtn.isDisabled();
  const t = await body();
  expect(disabled || /PDF or DOCX|not supported|only/i.test(t), "txt file accepted silently");
  return disabled ? "Read button stays disabled" : "error shown";
});

await step("Import two DOCX resumes and review", async () => {
  await go("/dashboard/import");
  await page.setInputFiles('input[aria-label="Choose resume files"]', [OUT + "/sara-2024.docx", OUT + "/sara-2021.docx"]);
  await page.getByRole("button", { name: "Read 2 resumes" }).click();
  await page.getByRole("button", { name: "Import into profile" }).waitFor({ timeout: 90000 });
  const exps = await page.locator('input[type=checkbox][aria-label^="Import "][aria-label*=" at "]').count();
  const projs = await page.locator('input[type=checkbox][aria-label^="Import project"]').count();
  expect(exps >= 2, `only ${exps} roles found`);
  expect(projs >= 1, `only ${projs} projects found`);
  await page.screenshot({ path: OUT + "/import-review.png", fullPage: true });
  return `${exps} roles, ${projs} projects in review`;
});

await step("Confirm import into profile", async () => {
  const btn = page.getByRole("button", { name: "Import into profile" });
  expect(!(await btn.isDisabled()), "Import button disabled (missing dates?)");
  await btn.click();
  await page.getByText(/Imported into your profile|Add a job description/).first().waitFor({ timeout: 60000 });
});

await step("Profile pages show imported data", async () => {
  await go("/dashboard/experience");
  const e = await body();
  await go("/dashboard/projects");
  const p = await body();
  await go("/dashboard/skills");
  const s = await body();
  for (const [t, needle] of [[e, "Acme Payments"], [e, "Bolt Logistics"], [p, "Invoice OCR"], [s, "PostgreSQL"], [s, "Redis"]]) expect(t.includes(needle), `missing ${needle}`);
  for (const bad of MUST_NOT_APPEAR) expect(!s.includes(bad), `skills contain ${bad}`);
  return "roles, projects, skills present";
});

await step("Add a job description", async () => {
  await go("/dashboard/jobs/new");
  await page.waitForTimeout(1500);
  for (let i = 0; i < 3; i++) {
    await page.fill("#rawText", JD);
    await page.waitForTimeout(300);
    if (/^[1-9]/.test((await page.locator("#rawText-hint").innerText()).trim())) break;
  }
  await Promise.all([page.waitForURL(/\/dashboard\/jobs\/[0-9a-f-]{36}/, { timeout: 90000 }), page.getByRole("button", { name: "Save & extract" }).click()]);
  jobUrl = page.url();
  await page.getByRole("heading", { level: 1, name: "Senior Backend Engineer" }).waitFor({ timeout: 30000 });
  await page.getByRole("button", { name: "Run match analysis" }).waitFor();
  const company = await page.locator("#job-company").inputValue().catch(() => "");
  expect(company === "Northwind Pay", `company detected as "${company}"`);
  const vals = (await page.locator("input").evaluateAll((els) => els.map((e) => e.value))).join(" | ");
  expect(/Kafka/.test(vals) && /Kubernetes/.test(vals) && /PostgreSQL/.test(vals), "requirements not extracted: " + vals.slice(0, 200));
  return `company "${company}", requirements include Kafka, Kubernetes, PostgreSQL`;
});

await step("Run match analysis", async () => {
  await Promise.all([page.waitForURL(/\/dashboard\/analysis\//, { timeout: 90000 }), page.getByRole("button", { name: "Run match analysis" }).click()]);

  await page.getByText("Job match").first().waitFor({ timeout: 30000 });
  const t = await body();
  const score = t.match(/\n(\d{1,3})\nJob match/);
  expect(score, "no score shown");
  expect(/Kafka/.test(t), "gap for Kafka not listed");
  await page.screenshot({ path: OUT + "/match-report.png", fullPage: true });
  const v = await axeCheck();
  expect(v.length === 0, "a11y: " + v.join(" ; "));
  return `score ${score[1]}, no a11y violations`;
});

await step("Same inputs give the same score (deterministic)", async () => {
  const first = (await body()).match(/\n(\d{1,3})\nJob match/)[1];
  await page.goto(jobUrl);
  await Promise.all([page.waitForURL(/\/dashboard\/analysis\//, { timeout: 90000 }), page.getByRole("button", { name: "Run match analysis" }).click()]);
  await page.getByText("Job match").first().waitFor({ timeout: 30000 });
  const second = (await body()).match(/\n(\d{1,3})\nJob match/)[1];
  expect(first === second, `${first} vs ${second}`);
  return `${first} = ${second}`;
});

await step("Create tailored resume", async () => {
  await page.goto(jobUrl);
  await Promise.all([page.waitForURL(/\/dashboard\/resumes\/[0-9a-f-]{36}/, { timeout: 120000 }), page.getByRole("button", { name: "Create tailored resume" }).first().click()]);
  resumeUrl = page.url();
  resumeId = resumeUrl.match(/resumes\/([0-9a-f-]{36})/)[1];
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(1000);
  const t = await body();
  expect(t.includes("Acme Payments"), "resume lacks real employer");
  await page.screenshot({ path: OUT + "/resume-editor.png", fullPage: true });
  const v = await axeCheck();
  expect(v.length === 0, "a11y: " + v.join(" ; "));
  return "no a11y violations";
});

let pdfBuf;
await step("Export PDF", async () => {
  const r = await page.request.get(`${BASE}/api/resumes/${resumeId}/export?format=pdf`);
  expect(r.status() === 200, `status ${r.status()}`);
  pdfBuf = await r.body();
  expect(pdfBuf.subarray(0, 4).toString() === "%PDF", "not a PDF");
  fs.writeFileSync(OUT + "/tailored.pdf", pdfBuf);
  return `${r.headers()["content-type"]}, ${(pdfBuf.length / 1024).toFixed(1)} KB`;
});

await step("Export Word and check content is real", async () => {
  const r = await page.request.get(`${BASE}/api/resumes/${resumeId}/export?format=docx`);
  expect(r.status() === 200, `status ${r.status()}`);
  const buf = await r.body();
  fs.writeFileSync(OUT + "/tailored.docx", buf);
  const { value } = await mammoth.extractRawText({ buffer: buf });
  expect(value.includes(creds.name) && value.includes("Acme Payments") && value.includes("Invoice OCR"), "docx lacks name/employer/project");
  for (const bad of MUST_NOT_APPEAR) expect(!value.includes(bad), `docx invents ${bad}`);
  return `${(buf.length / 1024).toFixed(1)} KB, no invented skills`;
});

await step("Exported PDF can be read back by the importer", async () => {
  await go("/dashboard/import");
  await page.setInputFiles('input[aria-label="Choose resume files"]', OUT + "/tailored.pdf");
  await page.getByRole("button", { name: "Read resume" }).click();
  await page.getByRole("button", { name: "Import into profile" }).waitFor({ timeout: 90000 });
  const t = await body();
  expect(t.includes("Acme Payments"), "PDF parse lost employer");
  return "parsed; not imported";
});

await step("Other user's resume is not accessible", async () => {
  const r = await page.request.get(`${BASE}/api/resumes/00000000-0000-4000-8000-000000000000/export?format=pdf`);
  expect([401, 403, 404].includes(r.status()), `status ${r.status()}`);
  return `status ${r.status()}`;
});

await step("Data export returns my data", async () => {
  const r = await page.request.get(`${BASE}/api/account/export`);
  expect(r.status() === 200, `status ${r.status()}`);
  const j = JSON.stringify(await r.json());
  expect(j.includes("Acme Payments") && j.includes(creds.email), "export incomplete");
  expect(!/passwordHash|password_hash|argon2/i.test(j), "export leaks password hash");
  return `${(j.length / 1024).toFixed(1)} KB JSON, no password hash`;
});

await step("Sign out, wrong password rejected, sign back in", async () => {
  await ctx.clearCookies();
  await go("/login");
  await page.waitForTimeout(1200);
  await page.fill("#email", creds.email);
  await page.fill("#password", creds.password + "x");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForTimeout(2500);
  expect(/\/login/.test(page.url()), "wrong password let me in");
  await page.fill("#password", creds.password);
  await Promise.all([page.waitForURL(/\/dashboard/), page.getByRole("button", { name: "Sign in" }).click()]);
});

await step("Keyboard: Tab reaches controls with a visible focus ring", async () => {
  await go("/dashboard");
  const seen = [];
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    seen.push(await page.evaluate(() => {
      const el = document.activeElement;
      const cs = getComputedStyle(el);
      const visible = (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) || (cs.boxShadow && cs.boxShadow !== "none");
      return { tag: el.tagName, name: (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 30), visible };
    }));
  }
  const invisible = seen.filter((s) => s.tag !== "BODY" && !s.visible);
  expect(invisible.length === 0, `no visible focus on: ${invisible.map((s) => s.name).join(", ")}`);
  return `${seen.length} stops, all with focus ring`;
});

await step("Delete account", async () => {
  await go("/dashboard/settings");
  await page.getByRole("button", { name: "Delete account" }).click();
  await page.fill("#delete-password", creds.password);
  await page.fill("#delete-confirm", "DELETE");
  await Promise.all([page.waitForURL((u) => !/\/dashboard/.test(u.pathname), { timeout: 60000 }), page.getByRole("button", { name: "Permanently delete" }).click()]);
  return `now on ${page.url().replace(BASE, "")}`;
});

await step("Deleted account can't sign in", async () => {
  await go("/login");
  await page.waitForTimeout(1200);
  await page.fill("#email", creds.email);
  await page.fill("#password", creds.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForTimeout(2500);
  expect(/\/login/.test(page.url()), "deleted account signed in");
});

console.log(`\n${results.filter((r) => r.ok).length}/${results.length} steps passed`);
console.log(`Console errors during flow: ${consoleErrors.length}`);
for (const e of consoleErrors.slice(0, 15)) console.log("  " + e);
fs.writeFileSync(OUT + "/flow-results.json", JSON.stringify({ results, consoleErrors }, null, 2));
await browser.close();
process.exit(results.every((r) => r.ok) ? 0 : 1);
