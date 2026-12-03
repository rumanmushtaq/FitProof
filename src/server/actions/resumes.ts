"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "../db";
import { requireUser } from "../auth/session";
import { rateLimit } from "../auth/rate-limit";
import { AppError } from "@/lib/result";
import { resumeDocumentSchema } from "@/lib/resume/schema";
import { assertEntitlement, recordUsage } from "../billing/entitlements";
import * as resumes from "../services/resumes";
import { act, parse } from "./_act";

const idSchema = z.string().uuid();

export async function createTailoredResumeAction(jobId: string) {
  return act(async () => {
    const u = await requireUser();
    const db = await getDb();
    const r = await rateLimit(`ai:${u.id}`, 20, 600);
    if (!r.ok) throw new AppError("RATE_LIMITED", "You're going a little fast. Try again in a few minutes.");
    await assertEntitlement(db, u.id, "resumes");
    await assertEntitlement(db, u.id, "resume_generation");
    const res = await resumes.createTailoredResume(db, u.id, parse(idSchema, jobId), { name: u.name, email: u.email });
    await recordUsage(db, u.id, "resume_generation");
    revalidatePath("/dashboard/resumes");
    revalidatePath(`/dashboard/jobs/${jobId}`);
    return res;
  });
}

const saveSchema = z.object({ name: z.string().trim().min(1).max(160).optional(), content: resumeDocumentSchema, note: z.string().max(200).optional() });

export async function saveResumeAction(id: string, input: unknown) {
  return act(async () => {
    const u = await requireUser();
    const res = await resumes.saveResume(await getDb(), u.id, parse(idSchema, id), parse(saveSchema, input));
    revalidatePath(`/dashboard/resumes/${id}`);
    revalidatePath("/dashboard/resumes");
    return res;
  });
}

export async function restoreResumeVersionAction(id: string, version: number) {
  return act(async () => {
    const u = await requireUser();
    const res = await resumes.restoreVersion(await getDb(), u.id, parse(idSchema, id), parse(z.number().int().min(1), version));
    revalidatePath(`/dashboard/resumes/${id}`);
    return res;
  });
}

export async function deleteResumeAction(id: string) {
  return act(async () => {
    const u = await requireUser();
    await resumes.deleteResume(await getDb(), u.id, parse(idSchema, id));
    revalidatePath("/dashboard/resumes");
    return { ok: true };
  });
}
