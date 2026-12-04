import type { RecommendationStatus } from "@/lib/validation/recommendations";

export const REC_STATUS: Record<RecommendationStatus, { label: string; tone: "neutral" | "primary" | "info" | "warning" | "success" }> = {
  recommended: { label: "Idea", tone: "neutral" },
  planned: { label: "Planned", tone: "info" },
  in_progress: { label: "Building", tone: "primary" },
  completed: { label: "Finished", tone: "warning" },
  verified: { label: "Verified", tone: "success" },
};

/** The forward path a project idea moves along. */
export const REC_STEPS: RecommendationStatus[] = ["recommended", "planned", "in_progress", "completed", "verified"];

export const DIFFICULTY_LABEL = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" } as const;

export const weeksLabel = (w: number | null) => (w == null ? null : w < 1.25 ? "About 1 week" : `About ${w % 1 ? w.toFixed(1) : w} weeks`);
