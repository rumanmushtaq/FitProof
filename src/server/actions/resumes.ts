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
import { latestJob, queueResumeRewrite, rewakeIfStuck, rewriteViaHelper } from "../services/claude-jobs";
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
    // No API key: Claude Code on GitHub Actions rewords it shortly after.
    const claude = rewriteViaHelper();
    if (claude) await queueResumeRewrite(db, u.id, res.id, 1);
    revalidatePath("/dashboard/resumes");
    revalidatePath(`/dashboard/jobs/${jobId}`);
    return { ...res, claude };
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

/** Ask Claude Code (via the helper) to reword a tailored resume. Every change is fact-checked. */
export async function rewordWithClaudeAction(id: string) {
  return act(async () => {
    const u = await requireUser();
    if (!rewriteViaHelper()) throw new AppError("VALIDATION", "Claude rewording is not turned on for this site.");
    const r = await rateLimit(`claude:${u.id}`, 10, 86_400);
    if (!r.ok) throw new AppError("RATE_LIMITED", "You've asked Claude to reword 10 resumes today. Try again tomorrow.");
    const db = await getDb();
    const resume = await resumes.getResume(db, u.id, parse(idSchema, id));
    if (!resume.jobId) throw new AppError("VALIDATION", "Only resumes made for a job can be reworded.");
    await queueResumeRewrite(db, u.id, resume.id, resume.currentVersion);
    return latestJob(db, u.id, resume.id);
  });
}

export async function claudeJobStatusAction(id: string) {
  return act(async () => {
    const u = await requireUser();
    const job = await latestJob(await getDb(), u.id, parse(idSchema, id));
    await rewakeIfStuck(job);
    return job;
  });
}
