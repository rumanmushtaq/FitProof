import type { Metadata } from "next";
import { EducationManager } from "@/components/profile/education-manager";
import type { EducationItem } from "@/components/profile/types";
import { requireUserPage } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { listEducation } from "@/server/services/profile";

export const metadata: Metadata = { title: "Education" };

export default async function EducationPage() {
  const user = await requireUserPage();
  const db = await getDb();
  const rows = await listEducation(db, user.id);
  const items: EducationItem[] = rows.map((r) => ({
    id: r.id,
    institution: r.institution,
    degree: r.degree,
    field: r.field,
    startDate: r.startDate,
    endDate: r.endDate,
    grade: r.grade,
  }));
  return <EducationManager items={items} />;
}
