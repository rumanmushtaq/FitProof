import "server-only";
import { BorderStyle, Document, ExternalHyperlink, Packer, Paragraph, TabStopType, TextRun } from "docx";
import type { ResumeDocument } from "@/lib/resume/schema";
import { flatSkills, fmtRange, fmtYear, fmtYearRange, SECTION_TITLE, stripProtocol, visibleSections } from "@/lib/resume/text";

/** Word export with the same content rules as the PDF: one column, real headings, bullet lists. */
export async function renderResumeDocx(doc: ResumeDocument): Promise<Buffer> {
  const pro = doc.template === "professional";
  const accent = pro ? "147A8A" : doc.template === "modern" ? "1D4ED8" : "111827";
  const muted = pro ? "5B6573" : "4B5563";
  const RIGHT = 9600; // right tab stop (twips) for dates
  const children: Paragraph[] = [];
  const font = "Calibri";
  const run = (text: string, o: { bold?: boolean; color?: string; size?: number } = {}) => new TextRun({ text, font, size: o.size ?? 20, bold: o.bold, color: o.color });
  const lineWithDate = (left: TextRun[], right: string) =>
    new Paragraph({ tabStops: [{ type: TabStopType.RIGHT, position: RIGHT }], spacing: { before: 80 }, children: [...left, run(`\t${right}`, { color: muted })] });
  const bullets = (items: { text: string; include: boolean }[]) =>
    items.filter((b) => b.include).map((b) => new Paragraph({ bullet: { level: 0 }, spacing: { after: 20 }, children: [run(b.text)] }));

  children.push(new Paragraph({ children: [run(doc.basics.name, { bold: !pro, size: pro ? 48 : 40, color: doc.template === "modern" ? accent : pro ? "1F2937" : "111827" })] }));
  if (doc.basics.headline) children.push(new Paragraph({ children: [run(doc.basics.headline, { size: pro ? 24 : 23, bold: pro, color: pro ? accent : undefined })] }));
  /** Professional: "Title | Company" with the company in the accent colour. */
  const titleAt = (title: string, org: string) =>
    pro ? [run(title, { bold: true }), ...(org ? [run("  |  ", { color: muted }), run(org, { bold: true, color: accent })] : [])] : [run(title, { bold: true }), run(org ? `, ${org}` : "")];
  const tech = (skills: string[]) =>
    pro && skills.length ? [new Paragraph({ spacing: { before: 40 }, children: [run("Tech: ", { bold: true, size: 17 }), run(skills.join(", "), { size: 17, color: muted })] })] : [];
  const contact = pro ? [doc.basics.location, doc.basics.email, doc.basics.phone].filter(Boolean) : [doc.basics.email, doc.basics.phone, doc.basics.location].filter(Boolean);
  const sep = pro ? "  •  " : "  |  ";
  children.push(
    new Paragraph({
      spacing: { after: 120 },
      border: pro ? { bottom: { style: BorderStyle.SINGLE, size: 6, color: "B8BEC7", space: 6 } } : undefined,
      children: [
        run(contact.join(sep), { color: "374151", size: 18 }),
        ...doc.basics.links.flatMap((l, i) => [
          run(contact.length || i ? sep : "", { size: 18, color: "374151" }),
          new ExternalHyperlink({ link: l.url, children: [run(l.url.replace(/^https?:\/\/(www\.)?/, ""), { size: 18, color: "374151" })] }),
        ]),
      ],
    }),
  );

  for (const k of visibleSections(doc)) {
    children.push(
      new Paragraph({
        spacing: { before: 220, after: 80 },
        border: doc.template !== "modern" ? { bottom: { style: BorderStyle.SINGLE, size: 6, color: pro ? "C9E2E6" : "9CA3AF", space: 2 } } : undefined,
        children: [run(doc.template !== "modern" ? SECTION_TITLE[k].toUpperCase() : SECTION_TITLE[k], { bold: true, color: accent, size: pro ? 19 : 22 })],
      }),
    );
    if (k === "summary") children.push(new Paragraph({ children: [run(doc.summary.text)] }));
    if (k === "skills" && pro)
      children.push(new Paragraph({ children: flatSkills(doc).flatMap((i, n) => [run(n ? "  •  " : ""), run(i.name, { bold: i.matched })]) }));
    if (k === "skills" && !pro)
      for (const g of doc.skills.groups) {
        const items = g.items.filter((i) => i.include).map((i) => i.name);
        if (items.length) children.push(new Paragraph({ spacing: { after: 30 }, children: [run(`${g.label}: `, { bold: true }), run(items.join(", "))] }));
      }
    if (k === "experience")
      for (const e of doc.experience.items.filter((i) => i.include)) {
        children.push(lineWithDate(titleAt(e.title, e.company), fmtRange(e.startDate, e.endDate)));
        if (e.location) children.push(new Paragraph({ children: [new TextRun({ text: e.location, font, size: 20, color: muted, italics: pro })] }));
        children.push(...bullets(e.bullets), ...tech(e.skills));
      }
    if (k === "projects")
      for (const x of doc.projects.items.filter((i) => i.include)) {
        children.push(lineWithDate([run(x.title, { bold: true })], pro ? "" : stripProtocol(x.link)));
        if (x.skills.length && !pro) children.push(new Paragraph({ children: [run(x.skills.join(", "), { color: muted })] }));
        if (x.description) children.push(new Paragraph({ children: [run(x.description)] }));
        children.push(...bullets(x.bullets), ...tech(x.skills));
        if (pro && x.link)
          children.push(new Paragraph({ children: [run("Links: ", { bold: true, size: 17 }), new ExternalHyperlink({ link: x.link, children: [run(stripProtocol(x.link), { size: 17, color: accent })] })] }));
      }
    if (k === "education")
      for (const e of doc.education.items.filter((i) => i.include)) {
        children.push(
          lineWithDate(
            pro ? titleAt(`${e.degree}${e.field ? ` in ${e.field}` : ""}${e.grade ? ` (${e.grade})` : ""}`, e.institution) : [run(e.degree, { bold: true }), run(`${e.field ? ` in ${e.field}` : ""}, ${e.institution}${e.grade ? ` (${e.grade})` : ""}`)],
            fmtYearRange(e.startDate, e.endDate),
          ),
        );
      }
    if (k === "certifications")
      for (const c of doc.certifications.items.filter((i) => i.include)) {
        children.push(lineWithDate(titleAt(c.name, c.issuer), fmtYear(c.issueDate)));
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
