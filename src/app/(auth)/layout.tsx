import Link from "next/link";
import { Logo } from "@/components/app/logo";

const Mark = ({ children }: { children: React.ReactNode }) => (
  <span className="rounded-[3px] bg-highlight px-1 text-highlight-foreground">{children}</span>
);

/**
 * Illustrative only (marked as such): a resume card with the job's keywords
 * highlighted, floating on the aurora. Desktop only; phones get the headline.
 */
function ResumeShowcase() {
  return (
    <div aria-hidden className="relative mx-auto hidden w-full max-w-md lg:block">
      <div className="absolute -right-6 -top-8 z-10 rotate-3 rounded-2xl px-4 py-3 glass">
        <p className="text-xs text-chrome-muted">Keyword match</p>
        <p className="font-display text-3xl font-semibold text-aurora">92%</p>
      </div>
      <div className="-rotate-2 rounded-2xl bg-white p-7 text-[13px] leading-relaxed text-slate-800 shadow-[0_40px_80px_-24px_oklch(0_0_0/0.7)]">
        <p className="font-display text-2xl font-semibold text-slate-900">Sara Khan</p>
        <p className="text-slate-500">Senior Backend Engineer</p>
        <p className="mt-5 text-xs font-semibold text-violet-700">Experience</p>
        <p className="mt-1 font-medium text-slate-900">Backend Engineer, Acme Payments</p>
        <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-4 marker:text-slate-400">
          <li>Built payment <Mark>APIs</Mark> in <Mark>Node.js</Mark> handling 2M requests a day on <Mark>AWS</Mark>.</li>
          <li>Cut p95 latency by 40% with <Mark>Redis</Mark> caching.</li>
          <li>Led the move to <Mark>Kubernetes</Mark> for 12 services.</li>
        </ul>
        <p className="mt-5 text-xs font-semibold text-violet-700">Skills</p>
        <p className="mt-1"><Mark>PostgreSQL</Mark>, TypeScript, <Mark>Docker</Mark>, GraphQL</p>
      </div>
      <div className="absolute -bottom-7 -left-8 flex -rotate-1 items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm glass">
        <span className="size-2 rounded-full bg-highlight shadow-[0_0_12px_var(--highlight)]" />
        <span className="text-chrome-foreground">Only your real experience</span>
      </div>
    </div>
  );
}

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="dark aurora relative min-h-dvh overflow-hidden text-foreground">
      <div className="relative mx-auto flex min-h-dvh max-w-6xl flex-col px-5 sm:px-8">
        <header className="flex h-20 items-center">
          <Logo href="/" tone="inverse" />
        </header>

        <main className="grid flex-1 items-center gap-12 pb-10 lg:grid-cols-[1.1fr_minmax(0,26rem)] lg:gap-20">
          <div className="pt-2 lg:pt-0">
            <h1 className="max-w-xl text-[2.1rem] leading-[1.05] sm:text-5xl lg:text-[3.4rem]">
              Your experience, tailored to every job.
            </h1>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-muted-foreground sm:text-base lg:mb-16">
              Merge your resumes into one profile, then build a resume for each job from what you&apos;ve actually done.
            </p>
            <ResumeShowcase />
          </div>
          <div className="w-full">{children}</div>
        </main>

        <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 py-6 text-sm text-muted-foreground">
          <span className="hidden lg:inline">Illustrative example on the left.</span>
          <nav className="flex gap-5">
            <Link href="/" className="hover:text-foreground">Home</Link>
            <Link href="/features" className="hover:text-foreground">Features</Link>
            <Link href="/pricing" className="hover:text-foreground">Pricing</Link>
          </nav>
        </footer>
      </div>
    </div>
  );
}
