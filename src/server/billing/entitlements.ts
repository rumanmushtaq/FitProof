import { and, count, eq, isNull, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import * as t from "../db/schema";
import { AppError } from "@/lib/result";
import { FEATURE_LABEL, PLANS, type Feature, type PlanId } from "./plans";

const period = (d = new Date()) => d.toISOString().slice(0, 7);
const TOTAL_FEATURES: Feature[] = ["saved_jobs", "resumes"];

export async function getPlan(db: Db, userId: string): Promise<PlanId> {
  const sub = await db.query.subscriptions.findFirst({ where: eq(t.subscriptions.userId, userId) });
  return (sub?.status === "active" ? sub.plan : "free") as PlanId;
}

async function used(db: Db, userId: string, feature: Feature) {
  if (feature === "saved_jobs") {
    const [r] = await db.select({ n: count() }).from(t.jobDescriptions).where(and(eq(t.jobDescriptions.userId, userId), isNull(t.jobDescriptions.deletedAt)));
    return r.n;
  }
  if (feature === "resumes") {
    const [r] = await db.select({ n: count() }).from(t.resumes).where(and(eq(t.resumes.userId, userId), isNull(t.resumes.deletedAt)));
    return r.n;
  }
  const row = await db.query.usageRecords.findFirst({
    where: and(eq(t.usageRecords.userId, userId), eq(t.usageRecords.feature, feature), eq(t.usageRecords.period, period())),
  });
  return row?.count ?? 0;
}

export async function usageSummary(db: Db, userId: string) {
  const plan = await getPlan(db, userId);
  const features = Object.keys(PLANS[plan].limits) as Feature[];
  const rows = await Promise.all(features.map(async (f) => ({ feature: f, label: FEATURE_LABEL[f], used: await used(db, userId, f), limit: PLANS[plan].limits[f] })));
  return { plan, period: period(), rows };
}

/** Throws LIMIT_REACHED if the user's plan does not allow one more use. */
export async function assertEntitlement(db: Db, userId: string, feature: Feature) {
  const plan = await getPlan(db, userId);
  const limit = PLANS[plan].limits[feature];
  if (limit === null) return;
  if (limit === 0) throw new AppError("LIMIT_REACHED", `${FEATURE_LABEL[feature]} are not included in the ${PLANS[plan].name} plan.`);
  const n = await used(db, userId, feature);
  if (n >= limit) throw new AppError("LIMIT_REACHED", `You have used all ${limit} ${FEATURE_LABEL[feature].toLowerCase()} on the ${PLANS[plan].name} plan.`);
}

export async function recordUsage(db: Db, userId: string, feature: Feature) {
  if (TOTAL_FEATURES.includes(feature)) return;
  await db
    .insert(t.usageRecords)
    .values({ userId, feature, period: period(), count: 1 })
    .onConflictDoUpdate({
      target: [t.usageRecords.userId, t.usageRecords.feature, t.usageRecords.period],
      set: { count: sql`${t.usageRecords.count} + 1`, updatedAt: new Date() },
    });
}
