import { z } from "zod";
import { requirementSchema } from "../jd-schema";

export const createJobSchema = z.object({
  rawText: z.string().trim().min(80, "Paste the full job description (at least a few lines)").max(30_000, "Job description is too long (30,000 characters max)"),
  title: z.string().trim().max(200).optional(),
  company: z.string().trim().max(200).optional(),
});

export const updateJobSchema = z.object({
  title: z.string().trim().min(1).max(200),
  company: z.string().trim().max(200).nullable(),
  seniority: z.string().max(40).nullable(),
  minYears: z.coerce.number().min(0).max(40).nullable(),
  requirements: z.array(requirementSchema).max(80),
});
export type UpdateJobInput = z.input<typeof updateJobSchema>;

export const weightsSchema = z.object({
  technical: z.coerce.number().min(0).max(100),
  experience: z.coerce.number().min(0).max(100),
  projects: z.coerce.number().min(0).max(100),
  responsibilities: z.coerce.number().min(0).max(100),
  education: z.coerce.number().min(0).max(100),
});
