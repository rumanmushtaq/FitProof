"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "../db";
import { requireUser } from "../auth/session";
import { assertEntitlement, recordUsage } from "../billing/entitlements";
import * as recs from "../services/recommendations";
import { statusChangeSchema, verifyProjectSchema } from "@/lib/validation/recommendations";
import { act, parse } from "./_act";

const idSchema = z.string().uuid();

export async function generateRecommendationsAction(analysisId: string) {
  return act(async () => {
    const u = await requireUser();
    const db = await getDb();
    await assertEntitlement(db, u.id, "project_recommendations");
    const res = await recs.generateRecommendations(db, u.id, parse(idSchema, analysisId));
    if (res.ids.length) await recordUsage(db, u.id, "project_recommendations");
    revalidatePath("/dashboard/recommendations");
    return res;
  });
}

export async function changeRecommendationStatusAction(id: string, input: unknown) {
  return act(async () => {
    const u = await requireUser();
    const status = await recs.changeStatus(await getDb(), u.id, parse(idSchema, id), parse(statusChangeSchema, input));
    revalidatePath("/dashboard/recommendations");
    revalidatePath(`/dashboard/recommendations/${id}`);
    return { status };
  });
}

export async function verifyRecommendationAction(id: string, input: unknown) {
  return act(async () => {
    const u = await requireUser();
    const res = await recs.verifyRecommendation(await getDb(), u.id, parse(idSchema, id), parse(verifyProjectSchema, input));
    revalidatePath("/dashboard/recommendations");
    revalidatePath(`/dashboard/recommendations/${id}`);
    revalidatePath("/dashboard/projects");
    return res;
  });
}

export async function deleteRecommendationAction(id: string) {
  return act(async () => {
    const u = await requireUser();
    await recs.deleteRecommendation(await getDb(), u.id, parse(idSchema, id));
    revalidatePath("/dashboard/recommendations");
    return { ok: true };
  });
}
