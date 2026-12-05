import { NextResponse, type NextRequest } from "next/server";
import { AppError } from "@/lib/result";
import { getDb } from "@/server/db";
import { completeJob, completeSchema, helperAuthorized, helperEnabled } from "@/server/services/claude-jobs";

export const runtime = "nodejs";

/** The helper sends Claude's answer (`{ output }`) or what went wrong (`{ error }`). */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!helperEnabled()) return NextResponse.json({ error: "The Claude helper is off." }, { status: 404 });
  if (!(await helperAuthorized(req.headers.get("authorization")))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const body = completeSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Send { output } or { error }." }, { status: 400 });
  try {
    return NextResponse.json(await completeJob(await getDb(), id, body.data));
  } catch (e) {
    if (e instanceof AppError && e.code === "NOT_FOUND") return NextResponse.json({ error: "Not found" }, { status: 404 });
    throw e;
  }
}
