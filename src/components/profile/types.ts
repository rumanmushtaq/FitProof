/** Plain, serializable view models passed from server pages to client components. */

export type EmploymentType = "full_time" | "part_time" | "contract" | "freelance" | "internship" | "apprenticeship";
export type ProjectStatus = "planned" | "in_progress" | "completed" | "archived";
export type SkillCategory = "language" | "framework" | "database" | "cloud" | "tool" | "practice" | "soft" | "domain" | "other";

export interface ExperienceItem {
  id: string;
  company: string;
  title: string;
  employmentType: EmploymentType;
  location: string | null;
  startDate: string;
  endDate: string | null;
  responsibilities: string[];
  achievements: string[];
  skills: string[];
}

export interface ProjectItem {
  id: string;
  title: string;
  description: string;
  problem: string | null;
  architecture: string | null;
  responsibilities: string[];
  features: string[];
  outcomes: string[];
  githubUrl: string | null;
  liveUrl: string | null;
  status: ProjectStatus;
  verified: boolean;
  startDate: string | null;
  endDate: string | null;
  skills: string[];
}

export interface EducationItem {
  id: string;
  institution: string;
  degree: string;
  field: string | null;
  startDate: string | null;
  endDate: string | null;
  grade: string | null;
}

export interface CertificationItem {
  id: string;
  name: string;
  issuer: string;
  issueDate: string | null;
  expiryDate: string | null;
  credentialUrl: string | null;
  /** Computed on the server against today's date to avoid hydration drift. */
  expiry: "none" | "valid" | "soon" | "expired";
}

export interface SkillItem {
  id: string;
  slug: string;
  name: string;
  category: SkillCategory;
  proficiency: number;
  years: number | null;
  evidence: {
    /** "Title at Company" for each role that lists this skill. */
    roles: string[];
    /** Completed (verified) projects that use this skill. */
    projects: string[];
    /** Planned / in-progress / archived projects: not counted as evidence. */
    unverifiedProjects: string[];
  };
}

export const EMPLOYMENT_TYPE_LABEL: Record<EmploymentType, string> = {
  full_time: "Full-time",
  part_time: "Part-time",
  contract: "Contract",
  freelance: "Freelance",
  internship: "Internship",
  apprenticeship: "Apprenticeship",
};

export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = {
  planned: "Planned",
  in_progress: "In progress",
  completed: "Completed",
  archived: "Archived",
};

export const SKILL_CATEGORY_LABEL: Record<SkillCategory, string> = {
  language: "Languages",
  framework: "Frameworks & libraries",
  database: "Databases",
  cloud: "Cloud & infrastructure",
  tool: "Tools",
  practice: "Practices",
  soft: "Soft skills",
  domain: "Domain knowledge",
  other: "Other",
};

export const SKILL_CATEGORY_ORDER: SkillCategory[] = ["language", "framework", "database", "cloud", "tool", "practice", "domain", "soft", "other"];
