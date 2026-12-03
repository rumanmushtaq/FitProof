import { describe, expect, it } from "vitest";
import { heuristicExtract } from "@/server/jd/heuristic";

const JD = `Senior Backend Engineer
Company: Acme Payments

About us
We build payments infrastructure. Our stack uses Kotlin.

What you'll do
- Design and build microservices that process millions of transactions
- Own CI/CD pipelines and production observability

Requirements
- 5+ years of professional software engineering experience
- Strong Node.js and NestJS
- PostgreSQL and Redis in production
- Bachelor's degree in Computer Science or equivalent

Nice to have
- AWS (ECS, Lambda), Docker, Kubernetes
- AWS Certified Solutions Architect certification

Benefits
- Free Python lessons`;

describe("heuristicExtract", () => {
  const out = heuristicExtract(JD);
  const skill = (n: string) => out.requirements.find((r) => r.kind === "skill" && r.text === n);

  it("gets title, company, seniority, years", () => {
    expect(out.title).toBe("Senior Backend Engineer");
    expect(out.company).toBe("Acme Payments");
    expect(out.seniority).toBe("senior");
    expect(out.minYears).toBe(5);
  });
  it("separates required and preferred skills", () => {
    expect(skill("Node.js")?.importance).toBe("required");
    expect(skill("PostgreSQL")?.importance).toBe("required");
    expect(skill("Docker")?.importance).toBe("preferred");
    expect(skill("Kubernetes")?.importance).toBe("preferred");
  });
  it("ignores about/benefits sections", () => {
    expect(skill("Kotlin")).toBeUndefined();
    expect(skill("Python")).toBeUndefined();
  });
  it("captures responsibilities, education, certification", () => {
    expect(out.requirements.some((r) => r.kind === "responsibility" && /microservices/.test(r.text))).toBe(true);
    expect(out.requirements.some((r) => r.kind === "education")).toBe(true);
    expect(out.requirements.some((r) => r.kind === "certification" && r.importance === "preferred")).toBe(true);
  });
});

describe("heuristicExtract company from the posting header", () => {
  const body = "\n\nRequirements\n- 3+ years of Node.js\n";
  it("reads 'Company — Location' on the line after the title", () => {
    expect(heuristicExtract("Senior Backend Engineer\nNorthwind Pay — Remote" + body).company).toBe("Northwind Pay");
    expect(heuristicExtract("Data Engineer\nAcme Corp | Berlin, Germany" + body).company).toBe("Acme Corp");
  });
  it("reads 'Title at Company'", () => {
    expect(heuristicExtract("Platform Engineer at Stripe" + body).company).toBe("Stripe");
  });
  it("does not guess from location-only or sentence lines", () => {
    expect(heuristicExtract("Backend Engineer\nRemote — Full time" + body).company).toBeNull();
    expect(heuristicExtract("Backend Engineer\nWe are looking for a great engineer to join us" + body).company).toBeNull();
  });
});
