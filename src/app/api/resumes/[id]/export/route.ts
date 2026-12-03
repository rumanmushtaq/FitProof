import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/server/db";
import { getCurrentUser } from "@/server/auth/session";
import { getResume } from "@/server/services/resumes";
import { AppError } from "@/lib/result";

export const runtime = "nodejs";

/**
 * Stream a PDF or DOCX of the user's own resume. Rendered on demand from the
 * stored content and returned only to its owner, so no file is stored and no
 * public URL exists.
 */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) throw new AppError("UNAUTHENTICATED", "Please sign in again.");
    const { id } = await ctx.params;
    const format = new URL(req.url).searchParams.get("format") === "docx" ? "docx" : "pdf";
    const resume = await getResume(await getDb(), user.id, z.string().uuid().parse(id));
    const doc = resume.content;
    const body =
      format === "pdf"
        ? await (await import("@/server/resume/render-pdf")).renderResumePdf(doc)
        : await (await import("@/server/resume/render-docx")).renderResumeDocx(doc);
    const base = `${doc.basics.name} ${resume.targetTitle ?? "Resume"}`.replace(/[^\w -]+/g, "").replace(/\s+/g, "_").slice(0, 80) || "resume";
    return new NextResponse(new Uint8Array(body), {
      headers: {
        "Content-Type": format === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${base}.${format}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    if (e instanceof AppError) return NextResponse.json({ ok: false, error: e.toJSON() }, { status: e.code === "NOT_FOUND" ? 404 : e.code === "UNAUTHENTICATED" ? 401 : 400 });
    if (e instanceof z.ZodError) return NextResponse.json({ ok: false, error: { code: "NOT_FOUND", message: "Resume not found." } }, { status: 404 });
    console.error("[export]", e);
    return NextResponse.json({ ok: false, error: { code: "INTERNAL", message: "Export failed. Please try again." } }, { status: 500 });
  }
}
