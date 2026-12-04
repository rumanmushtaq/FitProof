"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "../db";
import { requireUser } from "../auth/session";
import { assertEntitlement, recordUsage } from "../billing/entitlements";
import * as interviews from "../services/interviews";
import { interviewNotesSchema } from "@/lib/validation/interviews";
import { act, parse } from "./_act";

const idSchema = z.string().uuid();

export async function generateInterviewSetAction(jobId: string) {
  return act(async () => {
    const u = await requireUser();
    const db = await getDb();
    await assertEntitlement(db, u.id, "interview_prep");
    const res = await interviews.generateInterviewSet(db, u.id, parse(idSchema, jobId));
    await recordUsage(db, u.id, "interview_prep");
    revalidatePath("/dashboard/interviews");
    revalidatePath(`/dashboard/interviews/${jobId}`);
    return res;
  });
}

export async function saveInterviewNotesAction(id: string, input: unknown) {
  return act(async () => {
    const u = await requireUser();
    const row = await interviews.saveInterviewNotes(await getDb(), u.id, parse(idSchema, id), parse(interviewNotesSchema, input));
    revalidatePath("/dashboard/interviews");
    return row;
  });
}
