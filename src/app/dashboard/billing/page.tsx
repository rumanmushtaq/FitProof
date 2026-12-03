import { Check, Minus } from "lucide-react";
import type { Metadata } from "next";
import { CHECKOUT_MESSAGE, UpgradeButton } from "@/components/account/upgrade-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, Progress } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { cn, formatDate } from "@/lib/utils";
import { requireUserPage } from "@/server/auth/session";
import { usageSummary } from "@/server/billing/entitlements";
import { FEATURE_LABEL, PLANS, type Feature, type PlanId } from "@/server/billing/plans";
import { getDb } from "@/server/db";

export const metadata: Metadata = { title: "Plan & usage" };

const PLAN_ORDER: PlanId[] = ["free", "pro", "premium"];
const TOTALS: Feature[] = ["saved_jobs", "resumes"];

function limitText(limit: number | null) {
  if (limit === null) return "Unlimited";
  if (limit === 0) return "Not included";
  return limit.toLocaleString();
}

export default async function BillingPage() {
  const user = await requireUserPage();
  const db = await getDb();
  const { plan, period, rows } = await usageSummary(db, user.id);
  const current = PLANS[plan];
  const periodLabel = formatDate(`${period}-01`, { month: "long", year: "numeric" });
  const features = Object.keys(FEATURE_LABEL) as Feature[];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Plan & usage" description="Your current plan, what you've used this month, and what each plan includes." className="mb-2" />

      <Card>
        <CardHeader>
          <div>
            <p className="text-[13px] text-muted-foreground">Current plan</p>
            <CardTitle className="mt-1 flex items-center gap-2 text-xl">
              {current.name}
              <Badge tone="primary">Active</Badge>
            </CardTitle>
            <CardDescription>{current.tagline}</CardDescription>
          </div>
          <p className="text-right text-xs text-muted-foreground">
            Usage period
            <span className="block text-[13px] font-medium text-foreground">{periodLabel}</span>
          </p>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-x-10 gap-y-5 md:grid-cols-2">
            {rows.map((r) => {
              const unlimited = r.limit === null;
              const notIncluded = r.limit === 0;
              const pctUsed = r.limit ? Math.min(100, (r.used / r.limit) * 100) : 0;
              const tone = pctUsed >= 90 ? "danger" : pctUsed >= 70 ? "warning" : "primary";
              return (
                <li key={r.feature}>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className={cn("text-[13px] font-medium", notIncluded && "text-muted-foreground")}>{r.label}</span>
                    <span className="shrink-0 text-[13px] tabular-nums">
                      {notIncluded ? (
                        <span className="text-muted-foreground">Not included</span>
                      ) : unlimited ? (
                        <>
                          {r.used.toLocaleString()} <span className="text-muted-foreground">· Unlimited</span>
                        </>
                      ) : (
                        <>
                          <span className="font-semibold">{r.used.toLocaleString()}</span>
                          <span className="text-muted-foreground"> / {r.limit!.toLocaleString()}</span>
                        </>
                      )}
                    </span>
                  </div>
                  {notIncluded ? (
                    <div className="mt-1.5 h-1.5 rounded-full border border-dashed border-border" aria-hidden />
                  ) : unlimited ? (
                    <div className="mt-1.5 h-1.5 rounded-full bg-success-soft" aria-hidden />
                  ) : (
                    <Progress label={`${r.label} used`} value={pctUsed} tone={tone} className="mt-1.5" />
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">
                    {TOTALS.includes(r.feature) ? "Total stored" : "Resets monthly"}
                    {!unlimited && !notIncluded && r.used >= r.limit! && <span className="font-medium text-danger"> · Limit reached</span>}
                  </p>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>

      <div>
        <h2 className="mb-1 text-lg font-semibold tracking-tight">Compare plans</h2>
        <p className="mb-4 text-sm text-muted-foreground">Prices will be shown once a billing provider is connected.</p>
        <Alert tone="info" title={CHECKOUT_MESSAGE} className="mb-5">
          Upgrades can&apos;t be purchased in-app yet. Your current plan and limits stay exactly as shown above.
        </Alert>
        <div className="grid gap-4 md:grid-cols-3">
          {PLAN_ORDER.map((id) => {
            const p = PLANS[id];
            const isCurrent = id === plan;
            const isLower = PLAN_ORDER.indexOf(id) < PLAN_ORDER.indexOf(plan);
            return (
              <Card key={id} className={cn("flex flex-col", isCurrent && "border-primary/50 ring-1 ring-primary/30")}>
                <CardHeader>
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      {p.name}
                      {isCurrent && <Badge tone="primary">Current</Badge>}
                    </CardTitle>
                    <CardDescription>{p.tagline}</CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="flex-1">
                  <ul className="flex flex-col gap-2.5 text-[13px]">
                    {features.map((f) => {
                      const l = p.limits[f];
                      const included = l !== 0;
                      return (
                        <li key={f} className="flex items-start gap-2">
                          {included ? <Check className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden /> : <Minus className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden />}
                          <span className={cn("flex-1", !included && "text-muted-foreground")}>{FEATURE_LABEL[f]}</span>
                          <span className={cn("shrink-0 tabular-nums", included ? "font-medium" : "text-muted-foreground")}>{limitText(l)}</span>
                        </li>
                      );
                    })}
                    <li className="flex items-start gap-2">
                      <Check className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden />
                      <span className="flex-1">Resume templates</span>
                      <span className="shrink-0 font-medium">{p.templates === "all" ? "All" : "Basic"}</span>
                    </li>
                  </ul>
                </CardContent>
                <div className="px-5 pb-5">
                  {isCurrent ? (
                    <Button variant="secondary" className="w-full" disabled>Your current plan</Button>
                  ) : isLower ? (
                    <p className="py-2 text-center text-xs text-muted-foreground">Included in your plan</p>
                  ) : (
                    <UpgradeButton planName={p.name} />
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}
