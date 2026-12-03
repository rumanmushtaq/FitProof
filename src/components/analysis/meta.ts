import { AlertTriangle, BadgeCheck, CircleHelp, FolderGit2, XCircle, type LucideIcon } from "lucide-react";
import type { MatchStatus, Weights } from "@/server/matching/engine";

export type Tone = "success" | "primary" | "warning" | "danger" | "info" | "neutral";

export const STATUS_ORDER: MatchStatus[] = ["demonstrated_employment", "demonstrated_project", "listed_only", "needs_verification", "missing"];

export const STATUS_META: Record<MatchStatus, { label: string; short: string; tone: Tone; icon: LucideIcon; advice: string }> = {
  demonstrated_employment: {
    label: "Proven in a role",
    short: "Proven (role)",
    tone: "success",
    icon: BadgeCheck,
    advice: "Strong evidence. Keep the role description specific so this stays visible.",
  },
  demonstrated_project: {
    label: "Proven in a project",
    short: "Proven (project)",
    tone: "info",
    icon: FolderGit2,
    advice: "Backed by a verified project. Using it in a professional role would make it even stronger.",
  },
  listed_only: {
    label: "Listed, no evidence",
    short: "Listed only",
    tone: "warning",
    icon: AlertTriangle,
    advice: "Add this skill to a role or completed project where you used it.",
  },
  needs_verification: {
    label: "Needs verification",
    short: "Verify",
    tone: "warning",
    icon: CircleHelp,
    advice: "Describe where you did this explicitly, or complete and verify the related project.",
  },
  missing: {
    label: "Missing",
    short: "Missing",
    tone: "danger",
    icon: XCircle,
    advice: "Consider a project to build evidence — project recommendations are coming soon.",
  },
};

export const COMPONENT_KEYS: (keyof Weights)[] = ["technical", "experience", "projects", "responsibilities", "education"];

export const COMPONENT_META: Record<keyof Weights, { label: string; description: string }> = {
  technical: { label: "Technical skills", description: "Skill requirements backed by roles, projects or your skills list." },
  experience: { label: "Experience", description: "Years and type of professional experience." },
  projects: { label: "Projects", description: "Technical requirements evidenced by a verified project." },
  responsibilities: { label: "Responsibilities", description: "How well your described work covers the JD's duties." },
  education: { label: "Education & certs", description: "Degrees and certifications the JD asks for." },
};

export const KIND_LABEL = {
  skill: "Skill",
  experience: "Experience",
  responsibility: "Responsibility",
  education: "Education",
  certification: "Certification",
} as const;

export const toneText: Record<Tone, string> = {
  success: "text-success",
  primary: "text-primary",
  warning: "text-warning-ink",
  danger: "text-danger",
  info: "text-info",
  neutral: "text-muted-foreground",
};
export const toneSoft: Record<Tone, string> = {
  success: "bg-success-soft text-success",
  primary: "bg-primary-soft text-primary-soft-foreground",
  warning: "bg-warning-soft text-warning-ink",
  danger: "bg-danger-soft text-danger",
  info: "bg-info-soft text-info",
  neutral: "bg-muted text-muted-foreground",
};

export const pct = (n: number) => `${Math.round(n)}%`;
