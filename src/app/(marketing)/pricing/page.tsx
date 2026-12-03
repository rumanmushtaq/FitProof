import type { Metadata } from "next";
import { PricingPlans } from "@/components/marketing/pricing-plans";
import { CtaBand, Section, SectionHeading } from "@/components/marketing/section";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Fitproof plans and what each includes. Start free; paid plan pricing will be announced at launch.",
};

const FAQ = [
  {
    q: "Why aren't paid prices listed?",
    a: "Paid plans aren't on sale yet. Prices will be published here when checkout opens. Until then, everyone can use the Free plan.",
  },
  {
    q: "How do monthly limits work?",
    a: "Metered features (like job match analyses) reset at the start of each calendar month. Saved job descriptions and resumes are totals, not monthly counts.",
  },
  {
    q: "Some items say “coming soon”. Why list them?",
    a: "So you can see how plans are structured. Limits for modules that haven't shipped apply once those modules are released.",
  },
  {
    q: "What happens to my data if I leave?",
    a: "You can export everything in your account, or delete your account and its data, at any time from settings.",
  },
] as const;

export default function PricingPage() {
  return (
    <>
      <Section className="pb-12 sm:pb-14">
        <SectionHeading
          as="h1"
          align="center"
          eyebrow="Pricing"
          title="Start free. Upgrade when you need more."
          description="Every plan uses the same evidence-based matching engine. Plans differ only in how much you can do each month."
        />
      </Section>

      <div className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
        <PricingPlans />
        <p className="mt-6 text-center text-xs text-muted-foreground">
          Limits marked “/ month” reset each calendar month. Saved job descriptions and resumes are totals.
        </p>
      </div>

      <Section labelledBy="faq-title" className="border-t border-border bg-surface-2">
        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <h2 id="faq-title" className="text-2xl font-semibold tracking-tight">Questions</h2>
          <dl className="divide-y divide-border border-y border-border">
            {FAQ.map((f) => (
              <div key={f.q} className="py-5">
                <dt className="text-[15px] font-medium">{f.q}</dt>
                <dd className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.a}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Section>

      <CtaBand title="Try it on a real job description." description="The Free plan includes job match analyses every month." />
    </>
  );
}
