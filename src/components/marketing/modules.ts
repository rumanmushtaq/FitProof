import {
  BarChart3,
  ClipboardList,
  FileCheck2,
  FileText,
  Gauge,
  Lightbulb,
  MessagesSquare,
  ScanSearch,
  UserRound,
  Wand2,
  type LucideIcon,
} from "lucide-react";

export type ModuleStatus = "available" | "coming_soon";

export interface ProductModule {
  id: string;
  name: string;
  icon: LucideIcon;
  status: ModuleStatus;
  summary: string;
  points: string[];
}

/** Single source of truth for what the product does today vs. what is on the roadmap. */
export const MODULES: ProductModule[] = [
  {
    id: "profile",
    name: "Professional profile",
    icon: UserRound,
    status: "available",
    summary: "One structured record of your career that every other module reads from.",
    points: [
      "Import up to five existing resumes at once; roles, projects and skills are merged for you to review",
      "Work experience with responsibilities, achievements and the skills each role used",
      "Projects, education, certifications and a normalized skills list",
      "Skills are linked to the roles and projects that prove them, which is what makes matching explainable",
    ],
  },
  {
    id: "jobs",
    name: "Job descriptions",
    icon: ClipboardList,
    status: "available",
    summary: "Paste a posting or upload a PDF/DOCX and get its requirements as structured data.",
    points: [
      "Extracts skills, experience, education, certifications and responsibilities",
      "Marks each requirement as required or preferred",
      "Pasted text is treated strictly as data, never as instructions",
    ],
  },
  {
    id: "matching",
    name: "Match scoring with evidence",
    icon: Gauge,
    status: "available",
    summary: "A deterministic score that shows its work, requirement by requirement.",
    points: [
      "Every requirement gets a status and the evidence behind it",
      "Required items weigh more than preferred ones; component scores are shown separately",
      "The AI never sets the number. The same profile and job always produce the same score",
    ],
  },
  {
    id: "usage",
    name: "Plans and usage",
    icon: BarChart3,
    status: "available",
    summary: "See your plan, what it includes and how much you've used this month.",
    points: ["Clear monthly limits per feature", "No surprises: limits are checked before work starts"],
  },
  {
    id: "resume-studio",
    name: "Resume studio and export",
    icon: FileText,
    status: "available",
    summary: "Build a resume for a specific job from your profile, edit it, and export to PDF or Word.",
    points: ["Built only from facts in your profile; gaps are listed, never added", "Version history so you can compare and roll back"],
  },
  {
    id: "optimizer",
    name: "JD-specific optimizer",
    icon: Wand2,
    status: "coming_soon",
    summary: "Tailor a resume to a specific job with suggestions you accept or reject one by one.",
    points: ["Uses the job's own terminology", "A fact-check step rejects any new company, technology or number"],
  },
  {
    id: "projects",
    name: "Project recommendations",
    icon: Lightbulb,
    status: "available",
    summary: "Portfolio projects aimed at your actual gaps, tracked from idea to verified.",
    points: [
      "Only suggests projects that cover skills you're missing, built with skills you already have",
      "Step-by-step plan, from idea to planned, building and finished",
      "Counts as evidence only after you verify it with your repo and your own description",
    ],
  },
  {
    id: "ats",
    name: "Resume quality check",
    icon: ScanSearch,
    status: "available",
    summary: "A separate resume-quality score covering structure, dates, contact details and readability.",
    points: [
      "Eleven checks, from weak bullet openings and missing numbers to date gaps and emoji",
      "Updates live as you edit, with the exact bullet and how to fix it",
      "Kept separate from the job match score, never blended",
    ],
  },
  {
    id: "insights",
    name: "Career insights",
    icon: FileCheck2,
    status: "coming_soon",
    summary: "Patterns across the jobs you save: recurring gaps and where you're strongest.",
    points: ["Built from your own match history", "Advisory only, it never changes your scores"],
  },
  {
    id: "interview",
    name: "Interview prep",
    icon: MessagesSquare,
    status: "available",
    summary: "Questions grounded in the job's requirements and your real evidence.",
    points: [
      "Prepares you for the gaps an interviewer is likely to probe",
      "Talking points quote the roles and projects you can draw on",
      "Private notes per question and progress as you practice",
    ],
  },
];
