import { z } from "zod";

export const RECOMMENDATION_STATUSES = ["recommended", "planned", "in_progress", "completed", "verified"] as const;
export type RecommendationStatus = (typeof RECOMMENDATION_STATUSES)[number];

/** Statuses a user can move a recommendation to by hand. "verified" only comes from the verify form. */
export const MANUAL_STATUSES = ["recommended", "planned", "in_progress", "completed"] as const;

export const statusChangeSchema = z.object({
  status: z.enum(MANUAL_STATUSES),
  note: z.string().trim().max(500).optional(),
});

/**
 * What the user must supply before a recommended project becomes real profile
 * evidence. Everything here is the user's own words; nothing is copied from the
 * recommendation plan.
 */
export const verifyProjectSchema = z.object({
  githubUrl: z
    .string()
    .trim()
    .max(300)
    .regex(/^https?:\/\/[^\s]+\.[^\s]+/i, "Enter the full repository URL, starting with https://"),
  liveUrl: z
    .string()
    .trim()
    .max(300)
    .refine((v) => v === "" || /^https?:\/\/[^\s]+\.[^\s]+/i.test(v), "Enter a full URL starting with https://")
    .default(""),
  description: z.string().trim().min(40, "Describe what you built in at least 40 characters").max(2000),
  outcomes: z
    .array(z.string().trim().max(600))
    .max(30)
    .transform((a) => a.filter(Boolean))
    .refine((a) => a.length > 0, "Add at least one result or feature you finished"),
  skills: z.array(z.string().trim().min(1).max(80)).min(1, "Pick at least one skill you used").max(40),
});
export type VerifyProjectInput = z.input<typeof verifyProjectSchema>;
