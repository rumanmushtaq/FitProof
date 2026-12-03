import { NextResponse } from "next/server";
import { getDb } from "@/server/db";
import { getCurrentUser } from "@/server/auth/session";
import { rateLimit } from "@/server/auth/rate-limit";
import { AppError, type ErrorCode } from "@/lib/result";
import { extractText, MAX_UPLOAD_BYTES } from "@/server/documents/parse";
import { extractResume } from "@/server/resume/extract";
import { buildImportPreview } from "@/server/services/import";
import type { ImportPreview } from "@/lib/resume/schema";

export const runtime = "nodejs";
const MAX_FILES = 5;
const status: Partial<Record<ErrorCode, number>> = { UNAUTHENTICATED: 401, RATE_LIMITED: 429, LIMIT_REACHED: 402, VALIDATION: 400 };

/**
 * Upload 1-5 resumes (PDF/DOCX). Returns a merged review preview; nothing is
 * saved to the profile until the user confirms it (applyImportAction).
 * Files are parsed in memory and not stored.
 */
export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) throw new AppError("UNAUTHENTICATED", "Please sign in again.");
    const rl = await rateLimit(`import:${user.id}`, 10, 600);
    if (!rl.ok) throw new AppError("RATE_LIMITED", "Too many uploads. Try again in a few minutes.");
    const len = Number(req.headers.get("content-length") ?? 0);
    if (len > MAX_FILES * MAX_UPLOAD_BYTES + 256 * 1024) throw new AppError("VALIDATION", `Upload up to ${MAX_FILES} files of 5 MB each.`);

    const form = await req.formData();
    const files = form.getAll("files").filter((f): f is File => f instanceof File);
    if (!files.length) throw new AppError("VALIDATION", "Choose at least one PDF or DOCX resume.");
    if (files.length > MAX_FILES) throw new AppError("VALIDATION", `Upload up to ${MAX_FILES} resumes at a time.`);

    const db = await getDb();
    const parsed: { name: string; draft: Awaited<ReturnType<typeof extractResume>>["draft"] }[] = [];
    const fileInfo: ImportPreview["files"] = [];
    for (const file of files) {
      const name = file.name.replace(/[^\w .()-]/g, "_").slice(0, 120) || "resume";
      if (file.size > MAX_UPLOAD_BYTES) {
        fileInfo.push({ name, mode: "rules", warnings: ["Skipped: larger than 5 MB."] });
        continue;
      }
      try {
        const { text } = await extractText(new Uint8Array(await file.arrayBuffer()));
        const { draft, mode, warnings } = await extractResume(db, user.id, text);
        parsed.push({ name, draft });
        fileInfo.push({ name, mode, warnings });
      } catch (e) {
        fileInfo.push({ name, mode: "rules", warnings: [`Skipped: ${e instanceof AppError ? e.message : "could not read this file."}`] });
      }
    }
    if (!parsed.length) throw new AppError("VALIDATION", fileInfo.map((f) => `${f.name}: ${f.warnings.join(" ")}`).join(" "));
    const preview = await buildImportPreview(db, user.id, parsed);
    return NextResponse.json({ ok: true, data: { ...preview, files: fileInfo } satisfies ImportPreview });
  } catch (e) {
    if (e instanceof AppError) return NextResponse.json({ ok: false, error: e.toJSON() }, { status: status[e.code] ?? 400 });
    console.error("[import]", e);
    return NextResponse.json({ ok: false, error: { code: "INTERNAL", message: "Import failed. Please try again." } }, { status: 500 });
  }
}
