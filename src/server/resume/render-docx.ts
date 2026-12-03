import "server-only";
import { BorderStyle, Document, ExternalHyperlink, Packer, Paragraph, TabStopType, TextRun } from "docx";
import type { ResumeDocument } from "@/lib/resume/schema";
import { fmtRange, fmtYear, fmtYearRange, SECTION_TITLE, visibleSections } from "@/lib/resume/text";

/** Word export with the same content rules as the PDF: one column, real headings, bullet lists. */
export async function renderResumeDocx(doc: ResumeDocument): Promise<Buffer> {
  const accent = doc.template === "modern" ? "1D4ED8" : "111827";
  const RIGHT = 9600; // right tab stop (twips) for dates
  const children: Paragraph[] = [];
  const font = "Calibri";
  const run = (text: string, o: { bold?: boolean; color?: string; size?: number } = {}) => new TextRun({ text, font, size: o.size ?? 20, bold: o.bold, color: o.color });
  const lineWithDate = (left: TextRun[], right: string) =>
    new Paragraph({ tabStops: [{ type: TabStopType.RIGHT, position: RIGHT }], spacing: { before: 80 }, children: [...left, run(`\t${right}`, { color: "4B5563" })] });
  const bullets = (items: { text: string; include: boolean }[]) =>
    items.filter((b) => b.include).map((b) => new Paragraph({ bullet: { level: 0 }, spacing: { after: 20 }, children: [run(b.text)] }));

  children.push(new Paragraph({ children: [run(doc.basics.name, { bold: true, size: 40, color: doc.template === "modern" ? accent : "111827" })] }));
  if (doc.basics.headline) children.push(new Paragraph({ children: [run(doc.basics.headline, { size: 23 })] }));
  const contact = [doc.basics.email, doc.basics.phone, doc.basics.location].filter(Boolean);
  children.push(
    new Paragraph({
      spacing: { after: 120 },
      children: [
        run(contact.join("  |  "), { color: "374151", size: 18 }),
        ...doc.basics.links.flatMap((l, i) => [
          run(contact.length || i ? "  |  " : "", { size: 18, color: "374151" }),
          new ExternalHyperlink({ link: l.url, children: [run(l.url.replace(/^https?:\/\/(www\.)?/, ""), { size: 18, color: "374151" })] }),
        ]),
      ],
    }),
  );

  for (const k of visibleSections(doc)) {
    children.push(
      new Paragraph({
        spacing: { before: 220, after: 80 },
        border: doc.template === "classic" ? { bottom: { style: BorderStyle.SINGLE, size: 6, color: "9CA3AF", space: 2 } } : undefined,
        children: [run(doc.template === "classic" ? SECTION_TITLE[k].toUpperCase() : SECTION_TITLE[k], { bold: true, color: accent, size: 22 })],
      }),
    );
    if (k === "summary") children.push(new Paragraph({ children: [run(doc.summary.text)] }));
    if (k === "skills")
      for (const g of doc.skills.groups) {
        const items = g.items.filter((i) => i.include).map((i) => i.name);
        if (items.length) children.push(new Paragraph({ spacing: { after: 30 }, children: [run(`${g.label}: `, { bold: true }), run(items.join(", "))] }));
      }
    if (k === "experience")
      for (const e of doc.experience.items.filter((i) => i.include)) {
        children.push(lineWithDate([run(e.title, { bold: true }), run(e.company ? `, ${e.company}` : "")], fmtRange(e.startDate, e.endDate)));
        if (e.location) children.push(new Paragraph({ children: [run(e.location, { color: "4B5563" })] }));
        children.push(...bullets(e.bullets));
      }
    if (k === "projects")
      for (const x of doc.projects.items.filter((i) => i.include)) {
        children.push(lineWithDate([run(x.title, { bold: true })], x.link.replace(/^https?:\/\/(www\.)?/, "")));
        if (x.skills.length) children.push(new Paragraph({ children: [run(x.skills.join(", "), { color: "4B5563" })] }));
        if (x.description) children.push(new Paragraph({ children: [run(x.description)] }));
        children.push(...bullets(x.bullets));
      }
    if (k === "education")
      for (const e of doc.education.items.filter((i) => i.include)) {
        children.push(lineWithDate([run(e.degree, { bold: true }), run(`${e.field ? ` in ${e.field}` : ""}, ${e.institution}${e.grade ? ` (${e.grade})` : ""}`)], fmtYearRange(e.startDate, e.endDate)));
      }
    if (k === "certifications")
      for (const c of doc.certifications.items.filter((i) => i.include)) {
        children.push(lineWithDate([run(c.name, { bold: true }), run(c.issuer ? `, ${c.issuer}` : "")], fmtYear(c.issueDate)));
      }
  }

  const file = new Document({
    creator: "Fitproof",
    title: `${doc.basics.name} – Resume`,
    styles: { default: { document: { run: { font, size: 20 } } } },
    sections: [{ properties: { page: { margin: { top: 720, bottom: 720, left: 864, right: 864 } } }, children }],
  });
  return Packer.toBuffer(file);
}
