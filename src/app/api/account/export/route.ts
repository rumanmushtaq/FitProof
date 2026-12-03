import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, t } from "@/server/db";
import { getCurrentUser } from "@/server/auth/session";
import { getFullProfile } from "@/server/services/profile";
import { listJobs } from "@/server/services/jobs";
import { listAnalyses } from "@/server/services/analysis";

export const runtime = "nodejs";

/** GDPR-style export of everything the user has stored. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: { code: "UNAUTHENTICATED", message: "Sign in required" } }, { status: 401 });
  const db = await getDb();
  const [profile, jobs, analyses, resumes] = await Promise.all([
    getFullProfile(db, user.id),
    listJobs(db, user.id),
    listAnalyses(db, user.id, 1000),
    db.select().from(t.resumes).where(eq(t.resumes.userId, user.id)),
  ]);
  const body = JSON.stringify({ exportedAt: new Date().toISOString(), account: user, ...profile, jobs, analyses, resumes }, null, 2);
  return new NextResponse(body, {
    headers: {
      "content-type": "application/json",
      "content-disposition": `attachment; filename="fitproof-export-${new Date().toISOString().slice(0, 10)}.json"`,
      "cache-control": "no-store",
    },
  });
}
