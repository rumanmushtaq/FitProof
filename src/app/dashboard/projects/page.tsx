import type { Metadata } from "next";
import { ProjectsManager } from "@/components/profile/projects-manager";
import type { ProjectItem } from "@/components/profile/types";
import { requireUserPage } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { listProjects } from "@/server/services/profile";

export const metadata: Metadata = { title: "Projects" };

export default async function ProjectsPage() {
  const user = await requireUserPage();
  const db = await getDb();
  const rows = await listProjects(db, user.id);
  const items: ProjectItem[] = rows.map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    problem: r.problem,
    architecture: r.architecture,
    responsibilities: r.responsibilities,
    features: r.features,
    outcomes: r.outcomes,
    githubUrl: r.githubUrl,
    liveUrl: r.liveUrl,
    status: r.status,
    verified: r.verification === "verified",
    startDate: r.startDate,
    endDate: r.endDate,
    skills: r.skills,
  }));
  return <ProjectsManager items={items} />;
}
