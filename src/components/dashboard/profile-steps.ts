/** Maps profileCompleteness() "missing" labels to the profile page that fixes them. */
const STEP_HREF: Record<string, string> = {
  "Full name": "/dashboard/profile",
  "Contact details": "/dashboard/profile",
  "Current designation": "/dashboard/profile",
  "Summary or objective": "/dashboard/profile",
  "At least 5 skills": "/dashboard/skills",
  "Experience or a project": "/dashboard/experience",
  "Technologies linked to roles/projects": "/dashboard/experience",
  "Measurable achievements": "/dashboard/experience",
  Education: "/dashboard/education",
};

const STEP_HINT: Record<string, string> = {
  "Full name": "Shown on your resumes.",
  "Contact details": "A professional email or phone number.",
  "Current designation": "Your current or most recent job title.",
  "Summary or objective": "Two or three sentences about what you do.",
  "At least 5 skills": "Skills are the backbone of job matching.",
  "Experience or a project": "Evidence is what turns a listed skill into a proven one.",
  "Technologies linked to roles/projects": "Tag the tools you used in each role or project.",
  "Measurable achievements": "Outcomes with numbers make your evidence credible.",
  Education: "Degrees are matched against education requirements.",
};

export const stepHref = (label: string) => STEP_HREF[label] ?? "/dashboard/profile";
export const stepHint = (label: string) => STEP_HINT[label] ?? "";
