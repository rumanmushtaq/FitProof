import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/server/db";
import { helperAuthorized } from "@/server/services/claude-jobs";
import { recordRun } from "@/server/services/job-hunt";

export const runtime = "nodejs";

/** End of a job hunt run: per-source counts or errors, shown on the Job feed page. */
const Body = z.object({
  sources: z.record(z.string().max(40), z.union([z.number().int(), z.string().max(300)])),
  added: z.number().int().min(0),
  seen: z.number().int().min(0),
});

export async function POST(req: NextRequest) {
  if (!(await helperAuthorized(req.headers.get("authorization")))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Send { sources, added, seen }." }, { status: 400 });
  await recordRun(await getDb(), body.data);
  return NextResponse.json({ ok: true });
}
