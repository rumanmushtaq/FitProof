import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Calculator, ClipboardList, Download, FileSearch, ListChecks, ShieldCheck, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EVIDENCE_STATUSES } from "@/components/marketing/evidence";
import { MatchReportMock } from "@/components/marketing/match-report-mock";
import { MODULES } from "@/components/marketing/modules";
import { CtaBand, Section, SectionHeading } from "@/components/marketing/section";

export const metadata: Metadata = {
  title: { absolute: "Fitproof — evidence-based job matching" },
  description:
    "Build a verified professional profile once, match it against any job description, and see exactly which requirements you can prove, which you can't, and what's missing.",
};

const STEPS = [
  {
    icon: UserRound,
    title: "Upload your resumes",
    body: "Add up to five PDF or Word resumes. Roles, projects, skills and education are merged into one profile you review before saving.",
  },
  {
    icon: ClipboardList,
    title: "Add any job description",
    body: "Paste the posting or upload a PDF or DOCX. Requirements are extracted and marked required or preferred.",
  },
  {
    icon: FileSearch,
    title: "Get an explainable match",
    body: "Each requirement is checked against your evidence. The score is calculated, not guessed, and shows its work.",
  },
  {
    icon: ListChecks,
    title: "Get a resume for the job",
    body: "Fitproof picks your most relevant roles, bullets and projects for the job and exports a PDF or Word resume. Gaps are listed, never filled in.",
  },
] as const;

const PRINCIPLES = [
  {
    icon: Calculator,
    title: "The AI doesn't pick the number",
    body: "Language models help read job descriptions. The match score comes from a deterministic engine with visible weights, so the same inputs always give the same result.",
  },
  {
    icon: ShieldCheck,
    title: "No invented experience",
    body: "Evidence only comes from your own profile. When AI rewords a bullet, any new company, technology or number is rejected and your original wording is kept.",
  },
  {
    icon: Download,
    title: "Your data stays yours",
    body: "Everything is scoped to your account. Export all of it or delete your account at any time.",
  },
] as const;

export default function LandingPage() {
  const comingSoon = MODULES.filter((m) => m.status === "coming_soon");

  return (
    <>
      {/* Hero */}
      <section aria-labelledby="hero-title" className="dark aurora relative overflow-hidden text-foreground">
        <div className="mx-auto grid max-w-6xl items-center gap-14 px-4 pb-20 pt-16 sm:px-6 sm:pt-24 lg:grid-cols-[1.1fr_1fr] lg:gap-14 lg:pb-28">
          <div>
            <h1 id="hero-title" className="text-[2.4rem] leading-[1.05] sm:text-5xl lg:text-[3.4rem]">
              All your resumes become one profile. Every job gets its own resume.
            </h1>
            <p className="mt-7 max-w-xl text-lg leading-relaxed text-muted-foreground">
              Upload the resumes you already have. Fitproof merges your roles, projects and skills, checks each job requirement against that
              evidence, and builds a resume for the job from your real experience only.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link href="/register">
                  Get started free <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="secondary">
                <Link href="#how-it-works">See how it works</Link>
              </Button>
            </div>
            <p className="mt-4 text-sm text-muted-foreground">Free plan available. No card required.</p>
          </div>
          <MatchReportMock className="mx-auto w-full max-w-xl drop-shadow-[0_40px_60px_oklch(0.3_0.2_290/0.45)] lg:max-w-none" />
        </div>
      </section>

      {/* How it works */}
      <Section id="how-it-works" labelledBy="how-title">
        <SectionHeading
          id="how-title"
          eyebrow="How it works"
          title="From your old resumes to a resume for this job"
          description="Most tools compare keywords. Fitproof compares evidence: where in your career a skill was actually used, and for how long."
        />
        <ol className="mt-12 grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex flex-col bg-surface p-6">
              <div className="flex items-end justify-between">
                <span className="font-display text-5xl font-semibold leading-none text-primary" aria-hidden>
                  {i + 1}
                </span>
                <s.icon className="size-5 text-muted-foreground" aria-hidden />
              </div>
              <h3 className="mt-6 text-lg leading-snug">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
            </li>
          ))}
        </ol>
      </Section>

      {/* Evidence */}
      <Section labelledBy="evidence-title" className="border-y border-border bg-surface-2">
        <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
          <div>
            <SectionHeading
              id="evidence-title"
              eyebrow="Explainable by design"
              title="Every requirement shows its evidence"
              description="A requirement you've used in a job for five years shouldn't count the same as one you've only listed. Each requirement gets one of five statuses, and the score is built from them."
            />
            <p className="mt-6 text-sm leading-relaxed text-muted-foreground">
              Required items weigh twice as much as preferred ones. Component scores for skills, experience, projects, responsibilities and
              education are shown alongside the overall number, so you can see where it comes from.
            </p>
          </div>
          <ul className="flex flex-col gap-3">
            {EVIDENCE_STATUSES.map((s) => (
              <li key={s.key} className="rounded-xl border border-border bg-surface p-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge tone={s.tone}>{s.label}</Badge>
                  <span className="text-xs text-muted-foreground">{s.credit}</span>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.description}</p>
              </li>
            ))}
          </ul>
        </div>
      </Section>

      {/* Principles */}
      <Section labelledBy="principles-title">
        <SectionHeading id="principles-title" eyebrow="Principles" title="Built to be trusted with your career" />
        <div className="mt-12 grid gap-8 md:grid-cols-3">
          {PRINCIPLES.map((p) => (
            <div key={p.title}>
              <p.icon className="size-5 text-primary" aria-hidden />
              <h3 className="mt-4 text-[15px] font-semibold">{p.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{p.body}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* Roadmap */}
      <Section labelledBy="roadmap-title" className="border-t border-border">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <SectionHeading
            id="roadmap-title"
            eyebrow="What's next"
            title="Matching is the foundation. More is on the way."
            description="These modules build on the same profile and evidence. They're in development and not available yet."
          />
          <Button asChild variant="secondary" className="self-start md:self-auto">
            <Link href="/features">
              All features <ArrowRight />
            </Link>
          </Button>
        </div>
        <ul className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {comingSoon.map((m) => (
            <li key={m.id} className="flex gap-3 rounded-xl border border-dashed border-border-strong p-4">
              <m.icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-medium">{m.name}</h3>
                  <Badge tone="neutral">Coming soon</Badge>
                </div>
                <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{m.summary}</p>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      <CtaBand title="Find out where you really stand." description="Start with the free plan: build your profile and run your first job matches." />
    </>
  );
}
