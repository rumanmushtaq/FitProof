import { NextResponse } from "next/server";
import { getDb } from "@/server/db";
import { getCurrentUser } from "@/server/auth/session";
import { rateLimit } from "@/server/auth/rate-limit";
import { extractText, MAX_UPLOAD_BYTES } from "@/server/documents/parse";
import { assertEntitlement } from "@/server/billing/entitlements";
import { createJob } from "@/server/services/jobs";
import { AppError } from "@/lib/result";

export const runtime = "nodejs";

const status: Record<string, number> = { VALIDATION: 400, UNAUTHENTICATED: 401, NOT_FOUND: 404, RATE_LIMITED: 429, LIMIT_REACHED: 402, AI_NOT_CONFIGURED: 503, AI_FAILED: 502 };

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) throw new AppError("UNAUTHENTICATED", "Please sign in again.");
    const rl = await rateLimit(`ai:${user.id}`, 20, 600);
    if (!rl.ok) throw new AppError("RATE_LIMITED", "Too many requests. Try again in a few minutes.");
    const len = Number(req.headers.get("content-length") ?? 0);
    if (len > MAX_UPLOAD_BYTES + 64 * 1024) throw new AppError("VALIDATION", "File is larger than 5 MB.");

    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new AppError("VALIDATION", "Choose a PDF or DOCX file.");
    if (file.size > MAX_UPLOAD_BYTES) throw new AppError("VALIDATION", "File is larger than 5 MB.");

    const db = await getDb();
    await assertEntitlement(db, user.id, "saved_jobs");
    const { kind, text } = await extractText(new Uint8Array(await file.arrayBuffer()));
    const { job, warnings } = await createJob(db, user.id, { rawText: text.slice(0, 30_000), source: kind });
    return NextResponse.json({ ok: true, data: { id: job.id, warnings } });
  } catch (e) {
    if (e instanceof AppError) return NextResponse.json({ ok: false, error: e.toJSON() }, { status: status[e.code] ?? 400 });
    console.error("[upload]", e);
    return NextResponse.json({ ok: false, error: { code: "INTERNAL", message: "Upload failed. Please try again." } }, { status: 500 });
  }
}
