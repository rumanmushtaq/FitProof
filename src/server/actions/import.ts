"use server";
import { revalidatePath } from "next/cache";
import { getDb } from "../db";
import { requireUser } from "../auth/session";
import { importPreviewSchema } from "@/lib/resume/schema";
import { applyImport } from "../services/import";
import { act, parse } from "./_act";

const applySchema = importPreviewSchema.omit({ files: true });

export async function applyImportAction(input: unknown) {
  return act(async () => {
    const u = await requireUser();
    const res = await applyImport(await getDb(), u.id, parse(applySchema, input));
    for (const p of ["/dashboard", "/dashboard/profile", "/dashboard/skills", "/dashboard/experience", "/dashboard/projects", "/dashboard/education", "/dashboard/certifications"]) revalidatePath(p);
    return res;
  });
}
