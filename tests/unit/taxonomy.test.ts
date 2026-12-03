import { describe, expect, it } from "vitest";
import { canonicalSlug, findSkillsInText, lookupSkill } from "@/lib/taxonomy";

describe("taxonomy", () => {
  it("normalizes aliases", () => {
    expect(lookupSkill("Postgres")?.slug).toBe("postgresql");
    expect(lookupSkill("node.js")?.slug).toBe("nodejs");
    expect(lookupSkill("K8s")?.slug).toBe("kubernetes");
    expect(canonicalSlug("Some Niche Tool")).toBe("some-niche-tool");
  });
  it("finds skills in prose including symbol names", () => {
    const slugs = findSkillsInText("Strong C++, C# and .NET; Node.js with NestJS on AWS. Docker a plus.").map((s) => s.slug);
    expect(slugs).toEqual(expect.arrayContaining(["cpp", "csharp", "dotnet", "nodejs", "nestjs", "aws", "docker"]));
  });
  it("does not match ambiguous short words in prose", () => {
    const slugs = findSkillsInText("We go above and beyond to deliver results").map((s) => s.slug);
    expect(slugs).not.toContain("go");
    expect(slugs).not.toContain("r");
  });
  it("matches Go in a list context", () => {
    expect(findSkillsInText("Languages: Python, Go, Rust").map((s) => s.slug)).toContain("go");
  });
});
