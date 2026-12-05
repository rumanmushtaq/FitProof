import {
  Award,
  BarChart3,
  Briefcase,
  CreditCard,
  FileText,
  FolderGit2,
  GraduationCap,
  LayoutDashboard,
  Lightbulb,
  MessagesSquare,
  Radar,
  Settings,
  Sparkles,
  Target,
  Upload,
  User,
  type LucideIcon,
} from "lucide-react";

export interface NavItem { href: string; label: string; icon: LucideIcon; soon?: boolean }
export interface NavGroup { label: string; items: NavItem[] }

/** `soon` items are modules not built yet: rendered disabled with a "Soon" tag, never as fake pages. */
export const NAV: NavGroup[] = [
  { label: "", items: [{ href: "/dashboard", label: "Overview", icon: LayoutDashboard }] },
  {
    label: "Profile",
    items: [
      { href: "/dashboard/import", label: "Import resumes", icon: Upload },
      { href: "/dashboard/profile", label: "Personal info", icon: User },
      { href: "/dashboard/skills", label: "Skills", icon: Sparkles },
      { href: "/dashboard/experience", label: "Experience", icon: Briefcase },
      { href: "/dashboard/projects", label: "Projects", icon: FolderGit2 },
      { href: "/dashboard/education", label: "Education", icon: GraduationCap },
      { href: "/dashboard/certifications", label: "Certifications", icon: Award },
    ],
  },
  {
    label: "Applications",
    items: [
      { href: "/dashboard/hunt", label: "Job feed", icon: Radar },
      { href: "/dashboard/jobs", label: "Jobs & matching", icon: Target },
      { href: "/dashboard/resumes", label: "Resumes", icon: FileText },
      { href: "/dashboard/recommendations", label: "Project ideas", icon: Lightbulb },
      { href: "/dashboard/interviews", label: "Interview prep", icon: MessagesSquare },
      { href: "/dashboard/career", label: "Career insights", icon: BarChart3, soon: true },
    ],
  },
  {
    label: "Account",
    items: [
      { href: "/dashboard/settings", label: "Settings", icon: Settings },
      { href: "/dashboard/billing", label: "Plan & usage", icon: CreditCard },
    ],
  },
];
