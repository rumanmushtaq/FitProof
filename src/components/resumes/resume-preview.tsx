"use client";
import * as React from "react";
import type { ResumeDocument } from "@/lib/resume/schema";
import { fmtRange, fmtYear, fmtYearRange, SECTION_TITLE, visibleSections } from "@/lib/resume/text";
import { cn } from "@/lib/utils";
import { ProfessionalPreview } from "./resume-preview-professional";

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Wrap job keywords in <mark> so the user can see what the resume says about the job. */
function useHighlighter(keywords: string[], on: boolean) {
  const re = React.useMemo(() => {
    const ks = keywords.filter((k) => k.length > 1).sort((a, b) => b.length - a.length);
    return on && ks.length ? new RegExp(`(?<![A-Za-z0-9])(${ks.map(escapeRe).join("|")})(?![A-Za-z0-9])`, "gi") : null;
  }, [keywords, on]);
  return React.useCallback(
    (text: string): React.ReactNode => {
      if (!re) return text;
      const parts = text.split(re);
      return parts.map((p, i) => (i % 2 ? <mark key={i} className="rounded-sm px-0.5 text-inherit [background:oklch(0.93_0.16_125)]">{p}</mark> : p));
    },
    [re],
  );
}

/**
 * HTML rendering of the resume that mirrors the PDF/DOCX layout (same
 * sections, order and include rules), shown on an A4-proportioned sheet.
 */
export function ResumePreview({ doc, highlight = false, className }: { doc: ResumeDocument; highlight?: boolean; className?: string }) {
  const hl = useHighlighter(doc.report.keywordsFound, highlight);
  if (doc.template === "professional") return <ProfessionalPreview doc={doc} hl={hl} className={className} />;
  const modern = doc.template === "modern";
  const accent = modern ? "text-[#1d4ed8]" : "text-[#111827]";
  const contact = [doc.basics.email, doc.basics.phone, doc.basics.location].filter(Boolean);

  return (
    <article
      aria-label="Resume preview"
      className={cn(
        "mx-auto aspect-[1/1.414] w-full max-w-[794px] bg-white px-[6.5%] py-[5.5%] text-[#111827] shadow-[0_1px_2px_rgba(15,23,42,.06),0_8px_28px_-6px_rgba(15,23,42,.18)] ring-1 ring-black/5 [font-family:Helvetica,Arial,sans-serif] text-[11.5px] leading-[1.42]",
        className,
      )}
    >
      <header>
        <h2 className={cn("font-bold tracking-tight", modern ? "text-[26px] text-[#1d4ed8]" : "text-[24px]")}>{doc.basics.name || "Your name"}</h2>
        {doc.basics.headline && <p className={cn("mt-0.5 text-[13px]", modern ? "" : "text-[#374151]")}>{doc.basics.headline}</p>}
        <p className="mt-1.5 text-[10.5px] text-[#374151]">
          {[...contact, ...doc.basics.links.map((l) => l.url.replace(/^https?:\/\/(www\.)?/, ""))].join("  |  ")}
        </p>
      </header>

      {visibleSections(doc).map((k) => (
        <section key={k} className="mt-4">
          <h3
            className={cn(
              "mb-1.5 pb-0.5 text-[12.5px] font-bold",
              accent,
              modern ? "" : "border-b border-[#9ca3af] uppercase tracking-[0.08em]",
            )}
          >
            {SECTION_TITLE[k]}
          </h3>

          {k === "summary" && <p>{hl(doc.summary.text)}</p>}

          {k === "skills" &&
            doc.skills.groups.map((g) => {
              const items = g.items.filter((i) => i.include).map((i) => i.name);
              return items.length ? (
                <p key={g.label} className="mb-0.5">
                  <span className="font-bold">{g.label}: </span>
                  {hl(items.join(", "))}
                </p>
              ) : null;
            })}

          {k === "experience" &&
            doc.experience.items
              .filter((e) => e.include)
              .map((e) => (
                <div key={e.id} className="mb-2.5">
                  <div className="flex items-baseline justify-between gap-4">
                    <p>
                      <span className="font-bold">{e.title}</span>
                      {e.company ? `, ${e.company}` : ""}
                    </p>
                    <p className="shrink-0 text-[#4b5563]">{fmtRange(e.startDate, e.endDate)}</p>
                  </div>
                  {e.location && <p className="text-[#4b5563]">{e.location}</p>}
                  <ul className="mt-0.5 list-disc pl-4 marker:text-[#111827]">
                    {e.bullets.filter((b) => b.include).map((b) => (
                      <li key={b.id} className="mt-0.5 pl-0.5">{hl(b.text)}</li>
                    ))}
                  </ul>
                </div>
              ))}

          {k === "projects" &&
            doc.projects.items
              .filter((x) => x.include)
              .map((x) => (
                <div key={x.id} className="mb-2.5">
                  <div className="flex items-baseline justify-between gap-4">
                    <p className="font-bold">{x.title}</p>
                    {x.link && <p className="shrink-0 truncate text-[#4b5563]">{x.link.replace(/^https?:\/\/(www\.)?/, "")}</p>}
                  </div>
                  {x.skills.length > 0 && <p className="text-[#4b5563]">{hl(x.skills.join(", "))}</p>}
                  {x.description && <p>{hl(x.description)}</p>}
                  <ul className="mt-0.5 list-disc pl-4">
                    {x.bullets.filter((b) => b.include).map((b) => (
                      <li key={b.id} className="mt-0.5 pl-0.5">{hl(b.text)}</li>
                    ))}
                  </ul>
                </div>
              ))}

          {k === "education" &&
            doc.education.items
              .filter((e) => e.include)
              .map((e) => (
                <div key={e.id} className="mb-1 flex items-baseline justify-between gap-4">
                  <p>
                    <span className="font-bold">{e.degree}</span>
                    {e.field ? ` in ${e.field}` : ""}, {e.institution}
                    {e.grade ? ` (${e.grade})` : ""}
                  </p>
                  <p className="shrink-0 text-[#4b5563]">{fmtYearRange(e.startDate, e.endDate)}</p>
                </div>
              ))}

          {k === "certifications" &&
            doc.certifications.items
              .filter((c) => c.include)
              .map((c) => (
                <div key={c.id} className="mb-0.5 flex items-baseline justify-between gap-4">
                  <p>
                    <span className="font-bold">{c.name}</span>
                    {c.issuer ? `, ${c.issuer}` : ""}
                  </p>
                  <p className="shrink-0 text-[#4b5563]">{fmtYear(c.issueDate)}</p>
                </div>
              ))}
        </section>
      ))}
    </article>
  );
}
