import Link from "next/link";
import * as React from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function Section({ id, className, children, labelledBy }: { id?: string; className?: string; children: React.ReactNode; labelledBy?: string }) {
  return (
    <section id={id} aria-labelledby={labelledBy} className={cn("scroll-mt-20 py-20 sm:py-24", className)}>
      <div className="mx-auto max-w-6xl px-4 sm:px-6">{children}</div>
    </section>
  );
}

/** `eyebrow` is accepted for older call sites but not rendered: the heading carries the section. */
export function SectionHeading({ id, title, description, align = "left", as: Tag = "h2" }: {
  id?: string; eyebrow?: string; title: React.ReactNode; description?: React.ReactNode; align?: "left" | "center"; as?: "h1" | "h2";
}) {
  return (
    <div className={cn("max-w-2xl", align === "center" && "mx-auto text-center")}>
      <Tag id={id} className={cn(Tag === "h1" ? "text-4xl sm:text-5xl" : "text-3xl leading-tight sm:text-[2.6rem]")}>
        {title}
      </Tag>
      {description && <p className="mt-4 text-base leading-relaxed text-muted-foreground">{description}</p>}
    </div>
  );
}

export function CtaBand({ title, description }: { title: string; description: string }) {
  return (
    <section aria-labelledby="cta-title" className="bg-chrome text-chrome-foreground">
      <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 px-4 py-20 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div className="max-w-xl">
          <h2 id="cta-title" className="text-3xl leading-tight sm:text-4xl">{title}</h2>
          <p className="mt-3 text-chrome-muted">{description}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button asChild size="lg" className="bg-highlight text-highlight-foreground hover:bg-highlight/90">
            <Link href="/register">
              Create your profile <ArrowRight />
            </Link>
          </Button>
          <Button asChild size="lg" variant="secondary" className="border-chrome-muted/40 bg-transparent text-chrome-foreground hover:bg-chrome-2">
            <Link href="/features">Explore features</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
