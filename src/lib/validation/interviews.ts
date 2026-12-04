import { z } from "zod";

export const interviewNotesSchema = z.object({
  notes: z.string().trim().max(4000, "Keep notes under 4,000 characters"),
  practiced: z.boolean(),
});
export type InterviewNotesInput = z.input<typeof interviewNotesSchema>;
