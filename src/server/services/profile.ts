import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import type { z } from "zod";
import type { Db } from "../db/client";
import * as t from "../db/schema";
import { AppError } from "@/lib/result";
import { lookupSkill, slugify, type SkillCategory } from "@/lib/taxonomy";
import type {
  certificationSchema,
  educationSchema,
  experienceSchema,
  profileSchema,
  projectSchema,
  userSkillSchema,
} from "@/lib/validation/profile";

/* ---------------------------------------------------------------- catalog */

/** Resolve skill names to catalog rows, creating unknown skills. Returns ids in input order (deduped). */
export async function ensureSkills(db: Db, names: string[], category?: SkillCategory) {
  const wanted = new Map<string, { name: string; category: SkillCategory; aliases: string[] }>();
  for (const raw of names) {
    const n = raw.trim();
    if (!n) continue;
    const known = lookupSkill(n);
    const slug = known?.slug ?? slugify(n);
    if (!slug || wanted.has(slug)) continue;
    wanted.set(slug, { name: known?.name ?? n, category: known?.category ?? category ?? "other", aliases: known?.aliases ?? [] });
  }
  if (wanted.size === 0) return [] as { id: string; slug: string; name: string }[];
  await db
    .insert(t.skills)
    .values([...wanted].map(([slug, v]) => ({ slug, ...v })))
    .onConflictDoNothing({ target: t.skills.slug });
  const rows = await db.select({ id: t.skills.id, slug: t.skills.slug, name: t.skills.name }).from(t.skills).where(inArray(t.skills.slug, [...wanted.keys()]));
  const bySlug = new Map(rows.map((r) => [r.slug, r]));
  return [...wanted.keys()].map((s) => bySlug.get(s)!).filter(Boolean);
}

/* ---------------------------------------------------------------- profile */

export async function getProfile(db: Db, userId: string) {
  return (await db.query.userProfiles.findFirst({ where: eq(t.userProfiles.userId, userId) })) ?? null;
}

export async function updateProfile(db: Db, userId: string, input: z.output<typeof profileSchema>) {
  const [row] = await db
    .insert(t.userProfiles)
    .values({ userId, ...input })
    .onConflictDoUpdate({ target: t.userProfiles.userId, set: { ...input, updatedAt: new Date() } })
    .returning();
  return row;
}

/* ----------------------------------------------------------------- skills */

export async function listUserSkills(db: Db, userId: string) {
  return db
    .select({
      id: t.userSkills.id,
      skillId: t.skills.id,
      slug: t.skills.slug,
      name: t.skills.name,
      category: t.skills.category,
      proficiency: t.userSkills.proficiency,
      years: t.userSkills.years,
      position: t.userSkills.position,
    })
    .from(t.userSkills)
    .innerJoin(t.skills, eq(t.skills.id, t.userSkills.skillId))
    .where(eq(t.userSkills.userId, userId))
    .orderBy(asc(t.userSkills.position), asc(t.skills.name));
}

export async function upsertUserSkill(db: Db, userId: string, input: z.output<typeof userSkillSchema>) {
  const [skill] = await ensureSkills(db, [input.name], input.category);
  if (!skill) throw new AppError("VALIDATION", "Enter a skill name.");
  const [row] = await db
    .insert(t.userSkills)
    .values({ userId, skillId: skill.id, proficiency: input.proficiency, years: input.years ?? null })
    .onConflictDoUpdate({
      target: [t.userSkills.userId, t.userSkills.skillId],
      set: { proficiency: input.proficiency, years: input.years ?? null, updatedAt: new Date() },
    })
    .returning();
  return row;
}

export async function deleteUserSkill(db: Db, userId: string, id: string) {
  const res = await db.delete(t.userSkills).where(and(eq(t.userSkills.id, id), eq(t.userSkills.userId, userId))).returning({ id: t.userSkills.id });
  if (!res.length) throw new AppError("NOT_FOUND", "Skill not found.");
}

/* ------------------------------------------------------------ experiences */

async function setLinkedSkills(
  db: Db,
  table: typeof t.experienceSkills | typeof t.projectSkills,
  ownerCol: "experienceId" | "projectId",
  ownerId: string,
  names: string[],
) {
  const skills = await ensureSkills(db, names);
  if (ownerCol === "experienceId") {
    await db.delete(t.experienceSkills).where(eq(t.experienceSkills.experienceId, ownerId));
    if (skills.length) await db.insert(t.experienceSkills).values(skills.map((s) => ({ experienceId: ownerId, skillId: s.id })));
  } else {
    await db.delete(t.projectSkills).where(eq(t.projectSkills.projectId, ownerId));
    if (skills.length) await db.insert(t.projectSkills).values(skills.map((s) => ({ projectId: ownerId, skillId: s.id })));
  }
  void table;
}

async function skillNamesFor(db: Db, kind: "experience" | "project", ids: string[]) {
  const map = new Map<string, string[]>();
  if (!ids.length) return map;
  const rows =
    kind === "experience"
      ? await db
          .select({ owner: t.experienceSkills.experienceId, name: t.skills.name, slug: t.skills.slug })
          .from(t.experienceSkills)
          .innerJoin(t.skills, eq(t.skills.id, t.experienceSkills.skillId))
          .where(inArray(t.experienceSkills.experienceId, ids))
      : await db
          .select({ owner: t.projectSkills.projectId, name: t.skills.name, slug: t.skills.slug })
          .from(t.projectSkills)
          .innerJoin(t.skills, eq(t.skills.id, t.projectSkills.skillId))
          .where(inArray(t.projectSkills.projectId, ids));
  for (const r of rows) map.set(r.owner, [...(map.get(r.owner) ?? []), r.name]);
  return map;
}

export async function listExperiences(db: Db, userId: string) {
  const rows = await db
    .select()
    .from(t.experiences)
    .where(and(eq(t.experiences.userId, userId), isNull(t.experiences.deletedAt)))
    .orderBy(asc(t.experiences.position));
  // most recent first within same position
  rows.sort((a, b) => a.position - b.position || (b.endDate ?? "9999").localeCompare(a.endDate ?? "9999") || b.startDate.localeCompare(a.startDate));
  const skills = await skillNamesFor(db, "experience", rows.map((r) => r.id));
  return rows.map((r) => ({ ...r, skills: skills.get(r.id) ?? [] }));
}

async function assertOwned(db: Db, table: "experiences" | "projects" | "education" | "certifications", userId: string, id: string) {
  const tbl = t[table];
  const row = await db.select({ id: tbl.id }).from(tbl).where(and(eq(tbl.id, id), eq(tbl.userId, userId))).limit(1);
  if (!row.length) throw new AppError("NOT_FOUND", "Not found.");
}

export async function saveExperience(db: Db, userId: string, input: z.output<typeof experienceSchema>, id?: string) {
  const { skills, ...data } = input;
  let rowId = id;
  if (id) {
    await assertOwned(db, "experiences", userId, id);
    await db.update(t.experiences).set(data).where(and(eq(t.experiences.id, id), eq(t.experiences.userId, userId)));
  } else {
    const [row] = await db.insert(t.experiences).values({ userId, ...data }).returning({ id: t.experiences.id });
    rowId = row.id;
  }
  await setLinkedSkills(db, t.experienceSkills, "experienceId", rowId!, skills);
  return rowId!;
}

export async function deleteExperience(db: Db, userId: string, id: string) {
  await assertOwned(db, "experiences", userId, id);
  await db.update(t.experiences).set({ deletedAt: new Date() }).where(and(eq(t.experiences.id, id), eq(t.experiences.userId, userId)));
}

/* --------------------------------------------------------------- projects */

export async function listProjects(db: Db, userId: string) {
  const rows = await db
    .select()
    .from(t.projects)
    .where(and(eq(t.projects.userId, userId), isNull(t.projects.deletedAt)))
    .orderBy(asc(t.projects.position), asc(t.projects.createdAt));
  const skills = await skillNamesFor(db, "project", rows.map((r) => r.id));
  return rows.map((r) => ({ ...r, skills: skills.get(r.id) ?? [] }));
}

/**
 * User-authored projects are evidence the user vouches for: completed ones are
 * "verified"; planned / in-progress ones are not, so they never count as
 * demonstrated skills and never appear on a resume as finished work.
 */
export async function saveProject(db: Db, userId: string, input: z.output<typeof projectSchema>, id?: string) {
  const { skills, ...data } = input;
  const verification = data.status === "completed" ? ("verified" as const) : ("unverified" as const);
  let rowId = id;
  if (id) {
    await assertOwned(db, "projects", userId, id);
    await db.update(t.projects).set({ ...data, verification }).where(and(eq(t.projects.id, id), eq(t.projects.userId, userId)));
  } else {
    const [row] = await db.insert(t.projects).values({ userId, ...data, verification }).returning({ id: t.projects.id });
    rowId = row.id;
  }
  await setLinkedSkills(db, t.projectSkills, "projectId", rowId!, skills);
  return rowId!;
}

export async function deleteProject(db: Db, userId: string, id: string) {
  await assertOwned(db, "projects", userId, id);
  await db.update(t.projects).set({ deletedAt: new Date() }).where(and(eq(t.projects.id, id), eq(t.projects.userId, userId)));
}

/* ------------------------------------------------- education / certs */

export const listEducation = (db: Db, userId: string) =>
  db.select().from(t.education).where(eq(t.education.userId, userId)).orderBy(asc(t.education.position), asc(t.education.startDate));

export async function saveEducation(db: Db, userId: string, input: z.output<typeof educationSchema>, id?: string) {
  if (id) {
    await assertOwned(db, "education", userId, id);
    await db.update(t.education).set(input).where(and(eq(t.education.id, id), eq(t.education.userId, userId)));
    return id;
  }
  const [row] = await db.insert(t.education).values({ userId, ...input }).returning({ id: t.education.id });
  return row.id;
}
export async function deleteEducation(db: Db, userId: string, id: string) {
  await assertOwned(db, "education", userId, id);
  await db.delete(t.education).where(and(eq(t.education.id, id), eq(t.education.userId, userId)));
}

export const listCertifications = (db: Db, userId: string) =>
  db.select().from(t.certifications).where(eq(t.certifications.userId, userId)).orderBy(asc(t.certifications.position), asc(t.certifications.issueDate));

export async function saveCertification(db: Db, userId: string, input: z.output<typeof certificationSchema>, id?: string) {
  if (id) {
    await assertOwned(db, "certifications", userId, id);
    await db.update(t.certifications).set(input).where(and(eq(t.certifications.id, id), eq(t.certifications.userId, userId)));
    return id;
  }
  const [row] = await db.insert(t.certifications).values({ userId, ...input }).returning({ id: t.certifications.id });
  return row.id;
}
export async function deleteCertification(db: Db, userId: string, id: string) {
  await assertOwned(db, "certifications", userId, id);
  await db.delete(t.certifications).where(and(eq(t.certifications.id, id), eq(t.certifications.userId, userId)));
}

/** Persist a user-chosen order for any orderable collection. Only rows owned by the user are touched. */
export async function reorder(db: Db, userId: string, table: "experiences" | "projects" | "education" | "certifications" | "userSkills", ids: string[]) {
  const tbl = t[table];
  await db.transaction(async (tx) => {
    for (const [i, id] of ids.entries()) {
      await tx.update(tbl).set({ position: i }).where(and(eq(tbl.id, id), eq(tbl.userId, userId)));
    }
  });
}

/* --------------------------------------------------------- full snapshot */

export async function getFullProfile(db: Db, userId: string) {
  const [profile, skills, experiences, projects, education, certifications] = await Promise.all([
    getProfile(db, userId),
    listUserSkills(db, userId),
    listExperiences(db, userId),
    listProjects(db, userId),
    listEducation(db, userId),
    listCertifications(db, userId),
  ]);
  return { profile, skills, experiences, projects, education, certifications };
}
export type FullProfile = Awaited<ReturnType<typeof getFullProfile>>;

/** Profile completeness, 0..100, with the missing items. Deterministic. */
export function profileCompleteness(p: FullProfile) {
  const checks: [boolean, string][] = [
    [!!p.profile?.fullName, "Full name"],
    [!!(p.profile?.professionalEmail || p.profile?.phone), "Contact details"],
    [!!p.profile?.currentTitle, "Current designation"],
    [!!p.profile?.summary || !!p.profile?.careerObjective, "Summary or objective"],
    [p.skills.length >= 5, "At least 5 skills"],
    [p.experiences.length > 0 || p.projects.length > 0, "Experience or a project"],
    [p.experiences.some((e) => e.skills.length > 0) || p.projects.some((x) => x.skills.length > 0), "Technologies linked to roles/projects"],
    [p.experiences.some((e) => e.achievements.length > 0) || p.projects.some((x) => x.outcomes.length > 0), "Measurable achievements"],
    [p.education.length > 0, "Education"],
  ];
  const done = checks.filter(([c]) => c).length;
  return { score: Math.round((done / checks.length) * 100), missing: checks.filter(([c]) => !c).map(([, l]) => l) };
}
