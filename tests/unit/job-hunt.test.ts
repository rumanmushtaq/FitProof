import { describe, expect, it } from "vitest";
import { dupKeyOf, fitOf, listingSkills, regionOf, titleWordsOf } from "@/lib/job-hunt";
import { canonicalSlug } from "@/lib/taxonomy";
import { jobsFromAlert } from "../../scripts/job-hunt.mjs";

describe("regionOf", () => {
  it("knows who can apply from Pakistan", () => {
    expect(regionOf("Worldwide")).toEqual({ region: "Worldwide", openToPakistan: true });
    expect(regionOf("Anywhere in the World")).toEqual({ region: "Worldwide", openToPakistan: true });
    expect(regionOf("")).toEqual({ region: "Not stated", openToPakistan: true });
    expect(regionOf("Remote")).toEqual({ region: "Not stated", openToPakistan: true });
    expect(regionOf("EMEA").openToPakistan).toBe(true);
    expect(regionOf("Pakistan (Remote)").openToPakistan).toBe(true);
    expect(regionOf("Asia Only").openToPakistan).toBe(true);
    expect(regionOf("USA Only").openToPakistan).toBe(false);
    expect(regionOf("Remote, United States").openToPakistan).toBe(false);
    expect(regionOf("Worldwide, US residents only").openToPakistan).toBe(false);
  });
});

describe("duplicates and fit", () => {
  it("treats the same job on two boards as one", () => {
    expect(dupKeyOf("Acme Inc", "Senior Full-Stack Engineer (Remote)")).toBe(dupKeyOf("acme inc", "Senior Full Stack Engineer"));
    expect(dupKeyOf("Acme", "Backend Engineer")).not.toBe(dupKeyOf("Acme", "Frontend Engineer"));
  });

  it("scores by the listing's skills the profile has, plus the role", () => {
    const skills = listingSkills("Full Stack Engineer", "We use TypeScript, Next.js, NestJS, PostgreSQL and Kubernetes.");
    expect(skills).toEqual(expect.arrayContaining(["TypeScript", "Next.js", "NestJS", "PostgreSQL", "Kubernetes"]));
    const fit = { skillSlugs: new Set(["TypeScript", "Next.js", "NestJS", "PostgreSQL"].map(canonicalSlug)), titleWords: titleWordsOf(["Full-Stack Software Engineer"]) };
    const r = fitOf({ title: "Full Stack Engineer", skills }, fit);
    expect(r.missing).toContain("Kubernetes");
    expect(r.score).toBeGreaterThanOrEqual(80);
    expect(fitOf({ title: "Data Scientist", skills: ["Python", "PyTorch"] }, fit).score).toBe(0);
  });
});

describe("job alert emails", () => {
  // Shaped like LinkedIn's alert email: a linked title, then "Company · Location", plus extra links to the same job.
  const LINKEDIN = `<table><tr><td>
    <a href="https://www.linkedin.com/comm/jobs/view/4012345678/?trackingId=abc&amp;refId=x"><img alt="logo"></a>
    <a href="https://www.linkedin.com/comm/jobs/view/4012345678/?trackingId=abc">Senior Full Stack Engineer</a>
    <p>Acme Labs · Pakistan (Remote)</p>
    <a href="https://www.linkedin.com/comm/jobs/view/4012345678/">View job</a>
  </td></tr><tr><td>
    <a href="https://www.linkedin.com/comm/jobs/view/4099999999/?x=1">Node.js Developer</a>
    <p>Beta Soft · United States (Remote)</p>
  </td></tr>
  <a href="https://www.linkedin.com/comm/jobs/search?keywords=x">See all jobs</a></table>`;

  it("finds every job once, with title, company and location", () => {
    const jobs = jobsFromAlert(LINKEDIN, { source: "linkedin", from: "linkedin.com", id: /linkedin\.com\/(?:comm\/)?jobs\/view\/(\d+)/i, url: (id: string) => `https://www.linkedin.com/jobs/view/${id}/` });
    expect(jobs.map((j: { externalId: string; title: string; company: string; location: string; url: string }) => [j.externalId, j.title, j.company, j.location, j.url])).toEqual([
      ["4012345678", "Senior Full Stack Engineer", "Acme Labs", "Pakistan (Remote)", "https://www.linkedin.com/jobs/view/4012345678/"],
      ["4099999999", "Node.js Developer", "Beta Soft", "United States (Remote)", "https://www.linkedin.com/jobs/view/4099999999/"],
    ]);
  });
});
