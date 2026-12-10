"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "../db";
import { requireUser } from "../auth/session";
import { rateLimit } from "../auth/rate-limit";
import { AppError } from "@/lib/result";
import * as hunt from "../services/job-hunt";
import { assertEntitlement, recordUsage } from "../billing/entitlements";
import * as resumes from "../services/resumes";
import { queueResumeRewrite, rewriteViaHelper } from "../services/claude-jobs";
import { act, parse } from "./_act";

const idSchema = z.string().uuid();
const stateSchema = z.enum(["saved", "hidden", "applied"]).nullable();

export async function setListingStateAction(id: string, status: unknown) {
  return act(async () => {
    const u = await requireUser();
    await hunt.setListingState(await getDb(), u.id, parse(idSchema, id), parse(stateSchema, status));
    revalidatePath("/dashboard/hunt");
    return { ok: true };
  });
}

/**
 * One click from the feed: saves the listing as a job description and builds a
 * resume tailored to it (Claude rewords it after, when the helper is on).
 * Returns the resume to open, or only the job when no resume could be built.
 */
export async function analyzeListingAction(id: string) {
  return act(async () => {
    const u = await requireUser();
    const r = await rateLimit(`ai:${u.id}`, 20, 600);
    if (!r.ok) throw new AppError("RATE_LIMITED", "You're going a little fast. Try again in a few minutes.");
    const db = await getDb();
    await assertEntitlement(db, u.id, "saved_jobs");
    const res = await hunt.analyzeListing(db, u.id, parse(idSchema, id));
    revalidatePath("/dashboard/jobs");
    revalidatePath("/dashboard/hunt");
    const existing = await resumes.latestResumeForJob(db, u.id, res.jobId);
    if (existing) return { ...res, resumeId: existing, claude: false };
    try {
      await assertEntitlement(db, u.id, "resumes");
      await assertEntitlement(db, u.id, "resume_generation");
      const resume = await resumes.createTailoredResume(db, u.id, res.jobId, { name: u.name, email: u.email });
      await recordUsage(db, u.id, "resume_generation");
      const claude = rewriteViaHelper();
      if (claude) await queueResumeRewrite(db, u.id, resume.id, 1);
      revalidatePath("/dashboard/resumes");
      return { ...res, resumeId: resume.id as string | null, claude };
    } catch (e) {
      // The job is saved either way; the user can build the resume from it (e.g. after adding a role).
      if (e instanceof AppError) return { ...res, resumeId: null, claude: false, warnings: [...res.warnings, e.message] };
      throw e;
    }
  });
}

const companySchema = z.object({
  ats: z.enum(["greenhouse", "ashby", "lever"]),
  token: z.string().trim().min(2).max(80).regex(/^[A-Za-z0-9._-]+$/, "Use the name from the careers page address, e.g. gitlab"),
  name: z.string().trim().min(2).max(80),
});

const ATS_URL = {
  greenhouse: (t: string) => `https://boards-api.greenhouse.io/v1/boards/${t}/jobs`,
  ashby: (t: string) => `https://api.ashbyhq.com/posting-api/job-board/${t}`,
  lever: (t: string) => `https://api.lever.co/v0/postings/${t}?mode=json`,
} as const;

/** Adds a company career page to the hunt after checking that the board answers. */
export async function addHuntCompanyAction(input: unknown) {
  return act(async () => {
    const u = await requireUser();
    const c = parse(companySchema, input);
    const res = await fetch(ATS_URL[c.ats](encodeURIComponent(c.token)), { signal: AbortSignal.timeout(10_000) }).catch(() => null);
    const data: unknown = res?.ok ? await res.json().catch(() => null) : null;
    const jobs = Array.isArray(data) ? data : (data as { jobs?: unknown[] } | null)?.jobs;
    if (!Array.isArray(jobs)) throw new AppError("VALIDATION", `No ${c.ats} job board called "${c.token}" was found. Check the name in the careers page address.`);
    await hunt.addCompany(await getDb(), u.id, c);
    revalidatePath("/dashboard/hunt");
    return { openJobs: jobs.length };
  });
}
