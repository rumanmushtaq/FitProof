import * as React from "react";
import type { ResumeDocument } from "@/lib/resume/schema";
import { chunk, flatSkills, fmtRange, fmtYear, fmtYearRange, SECTION_TITLE, stripProtocol, visibleSections } from "@/lib/resume/text";
import { cn } from "@/lib/utils";

/** Colours shared with the PDF and Word exports of the professional template. */
export const PRO = { accent: "#147a8a", ink: "#1f2937", muted: "#5b6573", cell: "#eaf4f6", rule: "#c9e2e6" } as const;

/**
 * Professional template: teal accent, ruled section titles, a three-column
 * skills grid with job skills in bold, "Title | Company" headings and a
 * Tech line per role. Mirrors render-pdf-professional.tsx.
 */
export function ProfessionalPreview({ doc, hl, className }: { doc: ResumeDocument; hl: (text: string) => React.ReactNode; className?: string }) {
  const contact = [doc.basics.location, doc.basics.email, doc.basics.phone, ...doc.basics.links.map((l) => stripProtocol(l.url))].filter(Boolean);
  const Bullets = ({ items }: { items: { id: string; text: string; include: boolean }[] }) => (
    <ul className="mt-1 flex flex-col gap-0.5">
      {items.filter((b) => b.include).map((b) => (
        <li key={b.id} className="flex gap-2">
          <span aria-hidden className="mt-[0.55em] size-[4px] shrink-0 rounded-full" style={{ background: PRO.accent }} />
          <span className="min-w-0">{hl(b.text)}</span>
        </li>
      ))}
    </ul>
  );
  const Tech = ({ skills }: { skills: string[] }) =>
    skills.length ? (
      <p className="mt-1 text-[10px]" style={{ color: PRO.muted }}>
        <span className="font-bold" style={{ color: PRO.ink }}>Tech: </span>
        {hl(skills.join(", "))}
      </p>
    ) : null;
  const Heading = ({ title, org, right }: { title: string; org?: string; right?: string }) => (
    <div className="flex items-baseline justify-between gap-4">
      <p className="min-w-0">
        <span className="font-bold">{title}</span>
        {org && (
          <>
            <span className="mx-1.5" style={{ color: PRO.muted }}>|</span>
            <span className="font-semibold" style={{ color: PRO.accent }}>{org}</span>
          </>
        )}
      </p>
      {right && <p className="shrink-0 text-[10.5px]" style={{ color: PRO.muted }}>{right}</p>}
    </div>
  );

  return (
    <article
      aria-label="Resume preview"
      className={cn(
        "mx-auto aspect-[1/1.414] w-full max-w-[794px] bg-white px-[6.5%] py-[5.5%] shadow-[0_1px_2px_rgba(15,23,42,.06),0_8px_28px_-6px_rgba(15,23,42,.18)] ring-1 ring-black/5 [font-family:Helvetica,Arial,sans-serif] text-[11.5px] leading-[1.45]",
        className,
      )}
      style={{ color: PRO.ink }}
    >
      <header className="border-b pb-3" style={{ borderColor: "#b8bec7" }}>
        <h2 className="text-[30px] leading-tight font-normal tracking-tight">{doc.basics.name || "Your name"}</h2>
        {doc.basics.headline && <p className="mt-0.5 text-[14.5px] font-bold" style={{ color: PRO.accent }}>{doc.basics.headline}</p>}
        <p className="mt-1.5 text-[10.5px]" style={{ color: PRO.muted }}>{contact.join("  •  ")}</p>
      </header>

      {visibleSections(doc).map((k) => (
        <section key={k} className="mt-3.5">
          <h3 className="mb-2 border-b pb-0.5 text-[11px] font-bold tracking-[0.06em] uppercase" style={{ color: PRO.accent, borderColor: PRO.rule }}>
            {SECTION_TITLE[k]}
          </h3>

          {k === "summary" && <p>{hl(doc.summary.text)}</p>}

          {k === "skills" && (
            <div className="grid grid-cols-3 gap-x-1.5 text-[10.5px] leading-snug">
              {chunk(flatSkills(doc), 3).flatMap((row, r) =>
                [0, 1, 2].map((c) => {
                  const cell = row[c];
                  return (
                    <div key={`${r}-${c}`} className="border-l-2 px-2 py-1" style={{ borderColor: PRO.accent, background: r % 2 === 0 ? PRO.cell : "transparent" }}>
                      {cell && <span className={cell.matched ? "font-bold" : undefined}>{hl(cell.name)}</span>}
                    </div>
                  );
                }),
              )}
            </div>
          )}

          {k === "experience" &&
            doc.experience.items
              .filter((e) => e.include)
              .map((e) => (
                <div key={e.id} className="mb-3">
                  <Heading title={e.title} org={e.company} right={fmtRange(e.startDate, e.endDate)} />
                  {e.location && <p className="text-[10.5px] italic" style={{ color: PRO.muted }}>{e.location}</p>}
                  <Bullets items={e.bullets} />
                  <Tech skills={e.skills} />
                </div>
              ))}

          {k === "projects" &&
            doc.projects.items
              .filter((x) => x.include)
              .map((x) => (
                <div key={x.id} className="mb-3">
                  <p className="font-bold">{x.title}</p>
                  {x.description && <p>{hl(x.description)}</p>}
                  <Bullets items={x.bullets} />
                  <Tech skills={x.skills} />
                  {x.link && (
                    <p className="text-[10px]">
                      <span className="font-bold">Links: </span>
                      <span className="underline" style={{ color: PRO.accent }}>{stripProtocol(x.link)}</span>
                    </p>
                  )}
                </div>
              ))}

          {k === "education" &&
            doc.education.items
              .filter((e) => e.include)
              .map((e) => (
                <div key={e.id} className="mb-1">
                  <Heading title={`${e.degree}${e.field ? ` in ${e.field}` : ""}${e.grade ? ` (${e.grade})` : ""}`} org={e.institution} right={fmtYearRange(e.startDate, e.endDate)} />
                </div>
              ))}

          {k === "certifications" &&
            doc.certifications.items
              .filter((c) => c.include)
              .map((c) => (
                <div key={c.id} className="mb-1">
                  <Heading title={c.name} org={c.issuer} right={fmtYear(c.issueDate)} />
                </div>
              ))}
        </section>
      ))}
    </article>
  );
}
