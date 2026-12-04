/**
 * Plan entitlements are configuration. Prices are not defined here: they come
 * from the billing provider once one is configured.
 */
export type PlanId = "free" | "pro" | "premium";
export type Feature =
  | "jd_analysis"
  | "resume_generation"
  | "resume_optimization"
  | "project_recommendations"
  | "interview_prep"
  | "career_intelligence"
  | "saved_jobs"
  | "resumes";

/** null = unlimited, 0 = not included. Metered features are per calendar month; saved_jobs/resumes are totals. */
export const PLANS: Record<PlanId, { name: string; tagline: string; limits: Record<Feature, number | null>; templates: "basic" | "all" }> = {
  free: {
    name: "Free",
    tagline: "Build your profile and try job matching",
    templates: "basic",
    limits: { jd_analysis: 5, resume_generation: 3, resume_optimization: 0, project_recommendations: 3, interview_prep: 3, career_intelligence: 0, saved_jobs: 5, resumes: 3 },
  },
  pro: {
    name: "Pro",
    tagline: "Optimize for every application",
    templates: "all",
    limits: { jd_analysis: 100, resume_generation: 50, resume_optimization: 50, project_recommendations: 20, interview_prep: 20, career_intelligence: 0, saved_jobs: 200, resumes: 50 },
  },
  premium: {
    name: "Premium",
    tagline: "Full career intelligence",
    templates: "all",
    limits: { jd_analysis: null, resume_generation: null, resume_optimization: null, project_recommendations: null, interview_prep: null, career_intelligence: null, saved_jobs: null, resumes: null },
  },
};

export const FEATURE_LABEL: Record<Feature, string> = {
  jd_analysis: "Job match analyses / month",
  resume_generation: "AI resume generations / month",
  resume_optimization: "JD-specific optimizations / month",
  project_recommendations: "Project recommendation runs / month",
  interview_prep: "Interview prep sets / month",
  career_intelligence: "Career intelligence dashboard",
  saved_jobs: "Saved job descriptions",
  resumes: "Resumes",
};
