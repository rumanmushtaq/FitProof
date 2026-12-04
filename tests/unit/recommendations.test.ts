import { describe, expect, it } from "vitest";
import { recommendProjects } from "@/server/recommendations/engine";
import { PROJECT_TEMPLATES } from "@/server/recommendations/catalog";
import { lookupSkill } from "@/lib/taxonomy";

describe("project recommendations", () => {
  it("only teaches catalog skills and every template is well formed", () => {
    for (const t of PROJECT_TEMPLATES) {
      for (const s of [...t.teaches, ...t.pairsWith]) expect(lookupSkill(s), `${t.id}: ${s}`).not.toBeNull();
      expect(t.phases.length).toBeGreaterThan(0);
      expect(t.evidence.length).toBeGreaterThan(0);
    }
    expect(new Set(PROJECT_TEMPLATES.map((t) => t.id)).size).toBe(PROJECT_TEMPLATES.length);
  });

  it("picks a project that closes the gap and uses skills the user has", () => {
    const ideas = recommendProjects([{ label: "Apache Kafka", slug: "kafka", importance: "required" }], ["nodejs", "postgresql", "docker"]);
    expect(ideas[0].templateId).toBe("order-events-pipeline");
    expect(ideas[0].plan.gapSkills.map((s) => s.slug)).toContain("kafka");
    expect(ideas[0].plan.knownSkills.map((s) => s.slug)).toEqual(expect.arrayContaining(["nodejs", "postgresql"]));
    expect(ideas[0].addressedRequirements).toEqual(["Apache Kafka"]);
  });

  it("never recommends a project for skills the user already has", () => {
    expect(recommendProjects([{ label: "Docker", slug: "docker", importance: "required" }], ["docker"])).toEqual([]);
  });

  it("spreads ideas across different gaps and puts required gaps first", () => {
    const ideas = recommendProjects(
      [
        { label: "Kubernetes", slug: "kubernetes", importance: "preferred" },
        { label: "Kafka", slug: "kafka", importance: "required" },
        { label: "Elasticsearch", slug: "elasticsearch", importance: "required" },
      ],
      ["nodejs"],
    );
    expect(ideas).toHaveLength(3);
    const covered = ideas.flatMap((i) => i.plan.gapSkills.map((s) => s.slug));
    expect(new Set(covered)).toEqual(new Set(["kafka", "elasticsearch", "kubernetes"]));
    expect(ideas[2].plan.gapSkills.map((s) => s.slug)).toContain("kubernetes");
  });

  it("ranks gaps with no evidence above weak ones", () => {
    const ideas = recommendProjects(
      [
        { label: "REST APIs", slug: "rest-api", importance: "required", severity: "weak" },
        { label: "Kafka", slug: "kafka", importance: "required", severity: "missing" },
      ],
      ["nodejs", "postgresql", "docker"],
    );
    expect(ideas[0].plan.gapSkills.map((s) => s.slug)).toContain("kafka");
  });

  it("skips soft skills and falls back to a simple project for uncovered skills", () => {
    const ideas = recommendProjects(
      [
        { label: "Leadership", slug: "leadership", importance: "required" },
        { label: "Salesforce", slug: "salesforce", importance: "required" },
        { label: "SAP ABAP", slug: null, importance: "preferred" },
      ],
      [],
    );
    expect(ideas.map((i) => i.templateId)).toEqual(["generic:salesforce", "generic:sap-abap"]);
    expect(ideas[0].title).toContain("Salesforce");
  });
});
