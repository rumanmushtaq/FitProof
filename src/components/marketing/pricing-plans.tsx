import Link from "next/link";
import { Check, Minus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FEATURE_LABEL, PLANS, type Feature, type PlanId } from "@/server/billing/plans";
import { cn } from "@/lib/utils";

const PLAN_ORDER: PlanId[] = ["free", "pro", "premium"];
const FEATURE_ORDER = Object.keys(FEATURE_LABEL) as Feature[];

/** Features that are a yes/no inclusion rather than a quantity. */
const BOOLEAN_FEATURES = new Set<Feature>(["career_intelligence"]);
/** Features whose module hasn't shipped yet (kept in sync with components/marketing/modules.ts). */
const NOT_YET_AVAILABLE = new Set<Feature>(["resume_optimization", "project_recommendations", "interview_prep", "career_intelligence"]);

function formatLimit(feature: Feature, value: number | null): { text: string; included: boolean } {
  if (value === 0) return { text: "Not included", included: false };
  if (value === null) return { text: BOOLEAN_FEATURES.has(feature) ? "Included" : "Unlimited", included: true };
  return { text: BOOLEAN_FEATURES.has(feature) ? "Included" : value.toLocaleString("en"), included: true };
}

export function PricingPlans() {
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {PLAN_ORDER.map((id) => {
        const plan = PLANS[id];
        const featured = id === "pro";
        const free = id === "free";
        return (
          <article
            key={id}
            aria-labelledby={`plan-${id}`}
            className={cn(
              "flex flex-col rounded-xl border bg-surface p-6 shadow-xs",
              featured ? "border-primary ring-1 ring-primary" : "border-border",
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 id={`plan-${id}`} className="text-lg font-semibold">{plan.name}</h2>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{plan.tagline}</p>

            <div className="mt-6 min-h-16">
              {free ? (
                <>
                  <p className="text-3xl font-semibold tracking-tight">Free</p>
                  <p className="mt-1 text-[13px] text-muted-foreground">No card required</p>
                </>
              ) : (
                <>
                  <p className="text-lg font-medium">Pricing announced at launch</p>
                  <p className="mt-1 text-[13px] text-muted-foreground">Start on Free now and upgrade when paid plans open.</p>
                </>
              )}
            </div>

            <Button asChild variant={featured ? "primary" : "secondary"} className="mt-6 w-full">
              <Link href="/register">{free ? "Get started free" : "Create a free account"}</Link>
            </Button>

            <ul className="mt-6 flex flex-col gap-3 border-t border-border pt-6" aria-label={`${plan.name} plan limits`}>
              {FEATURE_ORDER.map((f) => {
                const { text, included } = formatLimit(f, plan.limits[f]);
                return (
                  <li key={f} className="flex items-start gap-2.5 text-sm">
                    {included ? (
                      <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                    ) : (
                      <Minus className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                    )}
                    <span className={cn("flex-1", !included && "text-muted-foreground")}>
                      {FEATURE_LABEL[f]}
                      {NOT_YET_AVAILABLE.has(f) && included && (
                        <span className="ml-1.5 text-xs text-muted-foreground">(coming soon)</span>
                      )}
                    </span>
                    <span className={cn("shrink-0 tabular-nums", included ? "font-medium" : "text-muted-foreground")}>{text}</span>
                  </li>
                );
              })}
              <li className="flex items-start gap-2.5 text-sm">
                <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                <span className="flex-1">
                  Resume templates <span className="ml-1.5 text-xs text-muted-foreground">(Classic and Modern today, more coming)</span>
                </span>
                <span className="shrink-0 font-medium">{plan.templates === "all" ? "All" : "Basic"}</span>
              </li>
            </ul>
          </article>
        );
      })}
    </div>
  );
}
