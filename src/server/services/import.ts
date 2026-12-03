import { z } from "zod";
import type { Db } from "../db/client";
import * as t from "../db/schema";
import { AppError } from "@/lib/result";
import type { ImportPreview, ProfileDraft } from "@/lib/resume/schema";
import { certificationSchema, educationSchema, experienceSchema, projectSchema } from "@/lib/validation/profile";
import { mergeBullets, mergeDrafts, type ExistingProfile } from "../resume/merge";
import { ensureSkills, getFullProfile, saveCertification, saveEducation, saveExperience, saveProject, type FullProfile } from "./profile";

export function toExisting(p: FullProfile): ExistingProfile {
  return {
    basics: {
      fullName: p.profile?.fullName,
      email: p.profile?.professionalEmail,
      phone: p.profile?.phone,
      location: p.profile?.location,
      linkedinUrl: p.profile?.linkedinUrl,
      githubUrl: p.profile?.githubUrl,
      portfolioUrl: p.profile?.portfolioUrl,
      currentTitle: p.profile?.currentTitle,
      summary: p.profile?.summary,
    },
    skills: p.skills.map((s) => ({ slug: s.slug })),
    experiences: p.experiences.map((e) => ({ id: e.id, company: e.company, title: e.title, startDate: e.startDate, bullets: [...e.responsibilities, ...e.achievements] })),
    projects: p.projects.map((x) => ({ id: x.id, title: x.title, bullets: [...x.responsibilities, ...x.features, ...x.outcomes] })),
    education: p.education.map((e) => ({ id: e.id, institution: e.institution, degree: e.degree })),
    certifications: p.certifications.map((c) => ({ id: c.id, name: c.name })),
  };
}

export async function buildImportPreview(db: Db, userId: string, files: { name: string; draft: ProfileDraft }[]) {
  const existing = toExisting(await getFullProfile(db, userId));
  return mergeDrafts(files, existing);
}

const BASICS_COLUMN = {
  fullName: "fullName",
  email: "professionalEmail",
  phone: "phone",
  location: "location",
  linkedinUrl: "linkedinUrl",
  githubUrl: "githubUrl",
  portfolioUrl: "portfolioUrl",
  currentTitle: "currentTitle",
  summary: "summary",
} as const;
const urlOk = (v: string) => /^https?:\/\/[^\s]+\.[^\s]+/i.test(v);

function issues(e: unknown) {
  return e instanceof z.ZodError ? e.issues.map((i) => i.message).join("; ") : String(e);
}

/**
 * Write the items the user selected in review. Everything is validated first,
 * so either all writes are attempted or nothing is written and the user gets
 * a list of what to fix. Existing profile values are never overwritten: empty
 * fields are filled and new bullets/skills are appended to matching items.
 */
export async function applyImport(db: Db, userId: string, preview: Omit<ImportPreview, "files">) {
  const current = await getFullProfile(db, userId);
  const problems: string[] = [];
  const label = (kind: string, name: string) => `${kind} "${name || "untitled"}"`;

  const exps = preview.experiences.filter((e) => e.selected);
  const expInputs = exps.map((e) => {
    try {
      if (e.existingId) {
        const ex = current.experiences.find((x) => x.id === e.existingId);
        if (!ex) throw new Error("no longer exists");
        return {
          id: ex.id,
          input: experienceSchema.parse({
            company: ex.company,
            title: ex.title,
            employmentType: ex.employmentType,
            location: ex.location ?? e.location,
            startDate: ex.startDate,
            endDate: ex.endDate,
            responsibilities: mergeBullets([...ex.responsibilities], e.bullets.filter((b) => !ex.achievements.includes(b))).slice(0, 30),
            achievements: ex.achievements,
            skills: [...new Set([...ex.skills, ...e.skills])].slice(0, 40),
          }),
        };
      }
      if (!e.startDate) throw new Error("add the start date");
      return {
        id: undefined,
        input: experienceSchema.parse({
          company: e.company,
          title: e.title,
          location: e.location ?? "",
          startDate: e.startDate,
          endDate: e.current ? null : e.endDate,
          responsibilities: e.bullets,
          achievements: [],
          skills: e.skills,
        }),
      };
    } catch (err) {
      problems.push(`${label("Role", e.title)}: ${issues(err)}`);
      return null;
    }
  });

  const projs = preview.projects.filter((p) => p.selected);
  const projInputs = projs.map((p) => {
    try {
      if (p.existingId) {
        const ex = current.projects.find((x) => x.id === p.existingId);
        if (!ex) throw new Error("no longer exists");
        const have = [...ex.responsibilities, ...ex.features, ...ex.outcomes];
        const added = mergeBullets(have, p.bullets).slice(have.length);
        return {
          id: ex.id,
          input: projectSchema.parse({
            ...ex,
            description: ex.description || p.description,
            responsibilities: [...ex.responsibilities, ...added].slice(0, 30),
            githubUrl: ex.githubUrl ?? p.githubUrl ?? "",
            liveUrl: ex.liveUrl ?? p.liveUrl ?? "",
            skills: [...new Set([...ex.skills, ...p.skills])].slice(0, 40),
          }),
        };
      }
      return {
        id: undefined,
        input: projectSchema.parse({
          title: p.title,
          description: p.description,
          responsibilities: p.bullets,
          githubUrl: p.githubUrl && urlOk(p.githubUrl) ? p.githubUrl : "",
          liveUrl: p.liveUrl && urlOk(p.liveUrl) ? p.liveUrl : "",
          status: "completed",
          skills: p.skills,
        }),
      };
    } catch (err) {
      problems.push(`${label("Project", p.title)}: ${issues(err)}`);
      return null;
    }
  });

  const eduInputs = preview.education
    .filter((e) => e.selected && !e.existingId)
    .map((e) => {
      try {
        return educationSchema.parse({ institution: e.institution, degree: e.degree, field: e.field ?? "", startDate: e.startDate, endDate: e.endDate, grade: e.grade ?? "" });
      } catch (err) {
        problems.push(`${label("Education", e.degree || e.institution)}: ${issues(err)}`);
        return null;
      }
    });
  const certInputs = preview.certifications
    .filter((c) => c.selected && !c.existingId)
    .map((c) => {
      try {
        return certificationSchema.parse({ name: c.name, issuer: c.issuer, issueDate: c.issueDate, expiryDate: null, credentialUrl: "" });
      } catch (err) {
        problems.push(`${label("Certification", c.name)}: ${issues(err)}`);
        return null;
      }
    });

  if (problems.length) throw new AppError("VALIDATION", `Fix these before importing: ${problems.join(" · ")}`);

  /* basics: fill empty fields only */
  const fill: Record<string, string> = {};
  for (const k of preview.basicsFillable as (keyof typeof BASICS_COLUMN)[]) {
    const col = BASICS_COLUMN[k];
    const v = preview.basics[k]?.trim();
    if (!col || !v || (current.profile as Record<string, unknown> | null)?.[col]) continue;
    if (k.endsWith("Url") && !urlOk(v)) continue;
    if (k === "email" && !z.string().email().safeParse(v).success) continue;
    fill[col] = v.slice(0, k === "summary" ? 2000 : 300);
  }
  if (Object.keys(fill).length) {
    await db
      .insert(t.userProfiles)
      .values({ userId, ...fill })
      .onConflictDoUpdate({ target: t.userProfiles.userId, set: { ...fill, updatedAt: new Date() } });
  }

  /* skills */
  const newSkills = preview.skills.filter((s) => s.selected && !s.existing).map((s) => s.name);
  if (newSkills.length) {
    const rows = await ensureSkills(db, newSkills);
    const have = new Set(current.skills.map((s) => s.skillId));
    const base = current.skills.length;
    const toAdd = rows.filter((r) => !have.has(r.id));
    if (toAdd.length) {
      await db
        .insert(t.userSkills)
        .values(toAdd.map((r, i) => ({ userId, skillId: r.id, proficiency: 3, position: base + i })))
        .onConflictDoNothing();
    }
  }

  const roles = expInputs.filter((x) => x !== null);
  for (const x of roles) await saveExperience(db, userId, x.input, x.id);
  const projects = projInputs.filter((x) => x !== null);
  for (const x of projects) await saveProject(db, userId, x.input, x.id);
  const education = eduInputs.filter((x) => x !== null);
  for (const x of education) await saveEducation(db, userId, x);
  const certifications = certInputs.filter((x) => x !== null);
  for (const x of certifications) await saveCertification(db, userId, x);

  return { basics: Object.keys(fill).length, skills: newSkills.length, roles: roles.length, projects: projects.length, education: education.length, certifications: certifications.length };
}

