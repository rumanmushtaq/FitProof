import type { Metadata } from "next";
import { Check } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { MODULES, type ProductModule } from "@/components/marketing/modules";
import { CtaBand, Section, SectionHeading } from "@/components/marketing/section";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Features",
  description: "What Fitproof does today (profile, job description extraction, evidence-based match scoring) and what's coming next.",
};

function ModuleCard({ m }: { m: ProductModule }) {
  const available = m.status === "available";
  return (
    <article
      id={m.id}
      aria-labelledby={`${m.id}-title`}
      className={cn(
        "flex scroll-mt-20 flex-col rounded-xl border p-6",
        available ? "border-border bg-surface shadow-xs" : "border-dashed border-border-strong bg-transparent",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <span className={cn("grid size-10 place-items-center rounded-lg border border-border", available ? "bg-primary-soft" : "bg-muted")}>
          <m.icon className={cn("size-5", available ? "text-primary-soft-foreground" : "text-muted-foreground")} aria-hidden />
        </span>
        {available ? <Badge tone="success">Available now</Badge> : <Badge tone="neutral">Coming soon</Badge>}
      </div>
      <h3 id={`${m.id}-title`} className="mt-5 text-base font-semibold">{m.name}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{m.summary}</p>
      <ul className="mt-5 flex flex-col gap-2.5 border-t border-border pt-5">
        {m.points.map((p) => (
          <li key={p} className="flex gap-2.5 text-sm leading-relaxed">
            <Check className={cn("mt-0.5 size-4 shrink-0", available ? "text-success" : "text-muted-foreground")} aria-hidden />
            <span className={available ? "text-foreground" : "text-muted-foreground"}>{p}</span>
          </li>
        ))}
      </ul>
    </article>
  );
}

export default function FeaturesPage() {
  const available = MODULES.filter((m) => m.status === "available");
  const upcoming = MODULES.filter((m) => m.status === "coming_soon");

  return (
    <>
      <Section className="border-b border-border pb-16 sm:pb-20">
        <SectionHeading
          as="h1"
          eyebrow="Features"
          title="One profile. Every module builds on it."
          description="Fitproof is built in layers. The foundation (your profile, job descriptions and evidence-based matching) is available today. Everything else reuses that same evidence."
        />
        <nav aria-label="Modules" className="mt-8 flex flex-wrap gap-2">
          {MODULES.map((m) => (
            <a
              key={m.id}
              href={`#${m.id}`}
              className="rounded-full border border-border bg-surface px-3 py-1 text-[13px] text-muted-foreground transition-colors hover:border-border-strong hover:text-foreground"
            >
              {m.name}
            </a>
          ))}
        </nav>
      </Section>

      <Section labelledBy="available-title">
        <div className="flex items-center gap-3">
          <h2 id="available-title" className="text-xl font-semibold tracking-tight">Available now</h2>
          <span className="text-sm text-muted-foreground">{available.length} modules</span>
        </div>
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          {available.map((m) => <ModuleCard key={m.id} m={m} />)}
        </div>
      </Section>

      <Section labelledBy="upcoming-title" className="border-t border-border bg-surface-2">
        <div className="max-w-2xl">
          <div className="flex items-center gap-3">
            <h2 id="upcoming-title" className="text-xl font-semibold tracking-tight">Coming soon</h2>
            <span className="text-sm text-muted-foreground">{upcoming.length} modules</span>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            In development and not yet available. Descriptions reflect the intended design and may change before release.
          </p>
        </div>
        <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {upcoming.map((m) => <ModuleCard key={m.id} m={m} />)}
        </div>
      </Section>

      <CtaBand title="Start with the foundation." description="Your profile and match history carry over to every new module as it ships." />
    </>
  );
}
