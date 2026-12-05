import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/server/db";
import { claimJobs, hasWaitingJobs, helperAuthorized, helperEnabled } from "@/server/services/claude-jobs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The Claude Code helper asks for work. Auth: `Authorization: Bearer <CLAUDE_HELPER_SECRET or GitHub OIDC token>`. */
export async function GET(req: NextRequest) {
  if (!helperEnabled()) return NextResponse.json({ error: "The Claude helper is off." }, { status: 404 });
  if (!(await helperAuthorized(req.headers.get("authorization")))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const jobs = await claimJobs(await getDb());
  return NextResponse.json({ jobs }, { headers: { "cache-control": "no-store" } });
}

/** Cheap check before the workflow installs Claude Code: 200 when work is waiting, 204 when not. */
export async function HEAD(req: NextRequest) {
  if (!helperEnabled()) return new NextResponse(null, { status: 404 });
  if (!(await helperAuthorized(req.headers.get("authorization")))) return new NextResponse(null, { status: 401 });
  return new NextResponse(null, { status: (await hasWaitingJobs(await getDb())) ? 200 : 204 });
}
