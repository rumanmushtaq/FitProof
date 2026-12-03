import { ArrowRight, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/feedback";
import { scoreTone } from "@/components/ui/score";

/** Where the user fixes each item reported by profileCompleteness(). */
const FIX_LINK: Record<string, string> = {
  "Full name": "#fullName",
  "Contact details": "#professionalEmail",
  "Current designation": "#currentTitle",
  "Summary or objective": "#summaryText",
  "At least 5 skills": "/dashboard/skills",
  "Experience or a project": "/dashboard/experience",
  "Technologies linked to roles/projects": "/dashboard/experience",
  "Measurable achievements": "/dashboard/experience",
  Education: "/dashboard/education",
};

export function CompletenessCard({ score, missing }: { score: number; missing: string[] }) {
  const tone = scoreTone(score);
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Profile strength</CardTitle>
          <CardDescription>Every resume and match score is computed from this profile.</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div>
          <div className="mb-2 flex items-baseline justify-between">
            <span className="text-2xl font-semibold tabular-nums tracking-tight">{score}%</span>
            <span className="text-xs text-muted-foreground">{missing.length ? `${missing.length} to go` : "Complete"}</span>
          </div>
          <Progress label="Profile completeness" value={score} tone={tone} />
        </div>
        {missing.length ? (
          <ul className="-mx-2 flex flex-col">
            {missing.map((m) => (
              <li key={m}>
                <Link
                  href={FIX_LINK[m] ?? "/dashboard/profile"}
                  className="group flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-[13px] text-foreground/90 transition-colors hover:bg-muted"
                >
                  <span className="flex items-center gap-2">
                    <span className="size-1.5 rounded-full bg-warning" aria-hidden />
                    {m}
                  </span>
                  <ArrowRight className="size-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="flex items-center gap-2 text-[13px] text-success">
            <CheckCircle2 className="size-4" aria-hidden /> Your profile has everything matching needs.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
