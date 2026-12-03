import type { Metadata } from "next";
import { ExperienceManager } from "@/components/profile/experience-manager";
import type { ExperienceItem } from "@/components/profile/types";
import { requireUserPage } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { listExperiences } from "@/server/services/profile";

export const metadata: Metadata = { title: "Experience" };

export default async function ExperiencePage() {
  const user = await requireUserPage();
  const db = await getDb();
  const rows = await listExperiences(db, user.id);
  const items: ExperienceItem[] = rows.map((r) => ({
    id: r.id,
    company: r.company,
    title: r.title,
    employmentType: r.employmentType,
    location: r.location,
    startDate: r.startDate,
    endDate: r.endDate,
    responsibilities: r.responsibilities,
    achievements: r.achievements,
    skills: r.skills,
  }));
  return <ExperienceManager items={items} />;
}
