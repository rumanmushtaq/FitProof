import type { Metadata } from "next";
import { SkillsManager } from "@/components/profile/skills-manager";
import type { SkillItem } from "@/components/profile/types";
import { canonicalSlug } from "@/lib/taxonomy";
import { requireUserPage } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { listExperiences, listProjects, listUserSkills } from "@/server/services/profile";

export const metadata: Metadata = { title: "Skills" };

/** slug → labels of the sources that use it. */
function index(sources: { label: string; skills: string[] }[]) {
  const m = new Map<string, string[]>();
  for (const s of sources) {
    for (const slug of new Set(s.skills.map(canonicalSlug))) m.set(slug, [...(m.get(slug) ?? []), s.label]);
  }
  return m;
}

export default async function SkillsPage() {
  const user = await requireUserPage();
  const db = await getDb();
  const [skills, experiences, projects] = await Promise.all([listUserSkills(db, user.id), listExperiences(db, user.id), listProjects(db, user.id)]);

  // Evidence: mirrors the matching engine. Roles = employment evidence; only verified (completed) projects count.
  const roles = index(experiences.map((e) => ({ label: `${e.title} at ${e.company}`, skills: e.skills })));
  const verified = index(projects.filter((p) => p.verification === "verified").map((p) => ({ label: p.title, skills: p.skills })));
  const unverified = index(projects.filter((p) => p.verification !== "verified").map((p) => ({ label: p.title, skills: p.skills })));

  const items: SkillItem[] = skills.map((s) => {
    const slug = s.slug || canonicalSlug(s.name);
    return {
      id: s.id,
      slug,
      name: s.name,
      category: s.category,
      proficiency: s.proficiency,
      years: s.years,
      evidence: { roles: roles.get(slug) ?? [], projects: verified.get(slug) ?? [], unverifiedProjects: unverified.get(slug) ?? [] },
    };
  });

  return <SkillsManager items={items} />;
}
