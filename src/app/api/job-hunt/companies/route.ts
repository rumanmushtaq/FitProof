import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/server/db";
import { helperAuthorized } from "@/server/services/claude-jobs";
import { listCompanies } from "@/server/services/job-hunt";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Company career pages for the job hunt to read. */
export async function GET(req: NextRequest) {
  if (!(await helperAuthorized(req.headers.get("authorization")))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ companies: await listCompanies(await getDb()) }, { headers: { "cache-control": "no-store" } });
}
