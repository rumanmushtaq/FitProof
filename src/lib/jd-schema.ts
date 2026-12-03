import { z } from "zod";

export const requirementSchema = z.object({
  kind: z.enum(["skill", "experience", "education", "certification", "responsibility"]),
  importance: z.enum(["required", "preferred"]),
  text: z.string().min(1).max(500),
  skill: z.string().max(80).nullable().optional().describe("Canonical skill name if kind=skill"),
  minYears: z.number().min(0).max(40).nullable().optional(),
});
export type ExtractedRequirement = z.infer<typeof requirementSchema>;

export const jdExtractionSchema = z.object({
  title: z.string().max(200),
  company: z.string().max(200).nullable(),
  seniority: z.enum(["intern", "junior", "mid", "senior", "lead", "principal", "manager", "unknown"]),
  minYears: z.number().min(0).max(40).nullable(),
  summary: z.string().max(1200),
  requirements: z.array(requirementSchema).max(80),
  keywords: z.array(z.string().max(60)).max(60),
});
export type JdExtraction = z.infer<typeof jdExtractionSchema>;
