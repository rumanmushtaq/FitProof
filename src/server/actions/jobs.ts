"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "../db";
import { requireUser } from "../auth/session";
import { rateLimit } from "../auth/rate-limit";
import { AppError } from "@/lib/result";
import * as jobs from "../services/jobs";
import * as analysis from "../services/analysis";
import { assertEntitlement, recordUsage } from "../billing/entitlements";
import { createJobSchema, updateJobSchema, weightsSchema } from "@/lib/validation/jobs";
import { act, parse } from "./_act";

const idSchema = z.string().uuid();

async function aiLimit(userId: string) {
  const r = await rateLimit(`ai:${userId}`, 20, 600);
  if (!r.ok) throw new AppError("RATE_LIMITED", "You're going a little fast. Try again in a few minutes.");
}

export async function createJobAction(input: unknown) {
  return act(async () => {
    const u = await requireUser();
    const data = parse(createJobSchema, input);
    const db = await getDb();
    await assertEntitlement(db, u.id, "saved_jobs");
    await aiLimit(u.id);
    const { job, warnings } = await jobs.createJob(db, u.id, { ...data, source: "paste" });
    revalidatePath("/dashboard/jobs");
    return { id: job.id, warnings };
  });
}

export async function updateJobAction(id: string, input: unknown) {
  return act(async () => {
    const u = await requireUser();
    await jobs.updateJob(await getDb(), u.id, parse(idSchema, id), parse(updateJobSchema, input));
    revalidatePath(`/dashboard/jobs/${id}`);
    return { ok: true };
  });
}

export async function reextractJobAction(id: string) {
  return act(async () => {
    const u = await requireUser();
    await aiLimit(u.id);
    const res = await jobs.reextractJob(await getDb(), u.id, parse(idSchema, id));
    revalidatePath(`/dashboard/jobs/${id}`);
    return res;
  });
}

export async function deleteJobAction(id: string) {
  return act(async () => {
    const u = await requireUser();
    await jobs.deleteJob(await getDb(), u.id, parse(idSchema, id));
    revalidatePath("/dashboard/jobs");
    return { ok: true };
  });
}

export async function runAnalysisAction(jobId: string, opts: { resumeId?: string | null; weights?: unknown } = {}) {
  return act(async () => {
    const u = await requireUser();
    const db = await getDb();
    await assertEntitlement(db, u.id, "jd_analysis");
    const weights = opts.weights ? parse(weightsSchema, opts.weights) : undefined;
    if (weights && Object.values(weights).every((w) => w === 0)) throw new AppError("VALIDATION", "At least one weight must be above 0.");
    const { analysis: a } = await analysis.runAnalysis(db, u.id, parse(idSchema, jobId), {
      resumeId: opts.resumeId ? parse(idSchema, opts.resumeId) : null,
      weights,
    });
    await recordUsage(db, u.id, "jd_analysis");
    revalidatePath(`/dashboard/jobs/${jobId}`);
    revalidatePath("/dashboard");
    return { id: a.id };
  });
}
