"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "../db";
import { requireUser } from "../auth/session";
import * as svc from "../services/profile";
import {
  certificationSchema,
  educationSchema,
  experienceSchema,
  profileSchema,
  projectSchema,
  reorderSchema,
  userSkillSchema,
} from "@/lib/validation/profile";
import { act, parse } from "./_act";

const idSchema = z.string().uuid();
const touch = (...paths: string[]) => paths.forEach((p) => revalidatePath(p));

export async function updateProfileAction(input: unknown) {
  return act(async () => {
    const u = await requireUser();
    await svc.updateProfile(await getDb(), u.id, parse(profileSchema, input));
    touch("/dashboard", "/dashboard/profile");
    return { ok: true };
  });
}

export async function upsertSkillAction(input: unknown) {
  return act(async () => {
    const u = await requireUser();
    const row = await svc.upsertUserSkill(await getDb(), u.id, parse(userSkillSchema, input));
    touch("/dashboard/skills", "/dashboard");
    return { id: row.id };
  });
}
export async function deleteSkillAction(id: string) {
  return act(async () => {
    const u = await requireUser();
    await svc.deleteUserSkill(await getDb(), u.id, parse(idSchema, id));
    touch("/dashboard/skills", "/dashboard");
    return { ok: true };
  });
}

export async function saveExperienceAction(input: unknown, id?: string) {
  return act(async () => {
    const u = await requireUser();
    const rid = await svc.saveExperience(await getDb(), u.id, parse(experienceSchema, input), id ? parse(idSchema, id) : undefined);
    touch("/dashboard/experience", "/dashboard");
    return { id: rid };
  });
}
export async function deleteExperienceAction(id: string) {
  return act(async () => {
    const u = await requireUser();
    await svc.deleteExperience(await getDb(), u.id, parse(idSchema, id));
    touch("/dashboard/experience", "/dashboard");
    return { ok: true };
  });
}

export async function saveProjectAction(input: unknown, id?: string) {
  return act(async () => {
    const u = await requireUser();
    const rid = await svc.saveProject(await getDb(), u.id, parse(projectSchema, input), id ? parse(idSchema, id) : undefined);
    touch("/dashboard/projects", "/dashboard");
    return { id: rid };
  });
}
export async function deleteProjectAction(id: string) {
  return act(async () => {
    const u = await requireUser();
    await svc.deleteProject(await getDb(), u.id, parse(idSchema, id));
    touch("/dashboard/projects", "/dashboard");
    return { ok: true };
  });
}

export async function saveEducationAction(input: unknown, id?: string) {
  return act(async () => {
    const u = await requireUser();
    const rid = await svc.saveEducation(await getDb(), u.id, parse(educationSchema, input), id ? parse(idSchema, id) : undefined);
    touch("/dashboard/education");
    return { id: rid };
  });
}
export async function deleteEducationAction(id: string) {
  return act(async () => {
    const u = await requireUser();
    await svc.deleteEducation(await getDb(), u.id, parse(idSchema, id));
    touch("/dashboard/education");
    return { ok: true };
  });
}

export async function saveCertificationAction(input: unknown, id?: string) {
  return act(async () => {
    const u = await requireUser();
    const rid = await svc.saveCertification(await getDb(), u.id, parse(certificationSchema, input), id ? parse(idSchema, id) : undefined);
    touch("/dashboard/certifications");
    return { id: rid };
  });
}
export async function deleteCertificationAction(id: string) {
  return act(async () => {
    const u = await requireUser();
    await svc.deleteCertification(await getDb(), u.id, parse(idSchema, id));
    touch("/dashboard/certifications");
    return { ok: true };
  });
}

const reorderTables = z.enum(["experiences", "projects", "education", "certifications", "userSkills"]);
export async function reorderAction(table: string, input: unknown) {
  return act(async () => {
    const u = await requireUser();
    const tbl = parse(reorderTables, table);
    await svc.reorder(await getDb(), u.id, tbl, parse(reorderSchema, input).ids);
    touch("/dashboard/experience", "/dashboard/projects", "/dashboard/education", "/dashboard/certifications", "/dashboard/skills");
    return { ok: true };
  });
}
