import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/server/db";
import { helperAuthorized } from "@/server/services/claude-jobs";
import { ingestListings, MAX_BATCH } from "@/server/services/job-hunt";

export const runtime = "nodejs";

/**
 * The job hunt (scripts/job-hunt.mjs) sends what it found. Same sign-in as the
 * Claude helper: CLAUDE_HELPER_SECRET, or GitHub's OIDC token from job-hunt.yml.
 * Each listing is checked on its own; bad ones are counted, not fatal.
 */
const Body = z.object({ listings: z.array(z.unknown()).max(MAX_BATCH) });

export async function POST(req: NextRequest) {
  if (!(await helperAuthorized(req.headers.get("authorization")))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: `Send { listings: [...] } with at most ${MAX_BATCH} items.` }, { status: 400 });
  return NextResponse.json(await ingestListings(await getDb(), body.data.listings as never[]));
}
