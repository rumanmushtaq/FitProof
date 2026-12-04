import "server-only";
import { Document, Link, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { ResumeDocument } from "@/lib/resume/schema";
import { fmtRange, fmtYear, fmtYearRange, SECTION_TITLE, visibleSections } from "@/lib/resume/text";
import { ProfessionalPdf } from "./render-pdf-professional";

/**
 * ATS-safe PDF: single column, real text (no images of text), standard fonts,
 * section headings ATS parsers recognise. Same content rules as the HTML
 * preview: only items with include=true are rendered.
 */
const ACCENT = { classic: "#111827", modern: "#1d4ed8" } as const;

function styles(template: "classic" | "modern") {
  const accent = ACCENT[template];
  return StyleSheet.create({
    page: { paddingVertical: 36, paddingHorizontal: 42, fontFamily: "Helvetica", fontSize: 9.8, lineHeight: 1.38, color: "#111827" },
    name: { fontSize: template === "modern" ? 22 : 20, lineHeight: 1.15, marginBottom: 3, fontFamily: "Helvetica-Bold", color: template === "modern" ? accent : "#111827" },
    headline: { fontSize: 11, marginTop: 2, color: template === "modern" ? "#111827" : "#374151" },
    contact: { marginTop: 5, color: "#374151", fontSize: 9 },
    link: { color: "#374151", textDecoration: "none" },
    section: { marginTop: 12 },
    h2: {
      fontSize: 10.5,
      fontFamily: "Helvetica-Bold",
      color: accent,
      textTransform: template === "classic" ? "uppercase" : "none",
      letterSpacing: template === "classic" ? 0.8 : 0,
      borderBottomWidth: template === "classic" ? 0.75 : 0,
      borderBottomColor: "#9ca3af",
      paddingBottom: 2,
      marginBottom: 5,
    },
    row: { flexDirection: "row", justifyContent: "space-between" },
    bold: { fontFamily: "Helvetica-Bold" },
    muted: { color: "#4b5563" },
    item: { marginBottom: 7 },
    bullet: { flexDirection: "row", marginTop: 1.5, paddingLeft: 4 },
    dot: { width: 9 },
    bulletText: { flex: 1 },
  });
}

function ResumePdf({ doc }: { doc: ResumeDocument & { template: "classic" | "modern" } }) {
  const s = styles(doc.template);
  const contact = [doc.basics.email, doc.basics.phone, doc.basics.location].filter(Boolean);
  const Bullets = ({ items }: { items: { id: string; text: string; include: boolean }[] }) => (
    <>
      {items
        .filter((b) => b.include)
        .map((b) => (
          <View key={b.id} style={s.bullet} wrap={false}>
            <Text style={s.dot}>•</Text>
            <Text style={s.bulletText}>{b.text}</Text>
          </View>
        ))}
    </>
  );

  return (
    <Document title={`${doc.basics.name} – Resume`} author={doc.basics.name} creator="Fitproof">
      <Page size="A4" style={s.page}>
        <Text style={s.name}>{doc.basics.name}</Text>
        {doc.basics.headline ? <Text style={s.headline}>{doc.basics.headline}</Text> : null}
        <Text style={s.contact}>
          {contact.join("  |  ")}
          {doc.basics.links.map((l, i) => (
            <Text key={l.url}>
              {contact.length || i ? "  |  " : ""}
              <Link src={l.url} style={s.link}>
                {l.url.replace(/^https?:\/\/(www\.)?/, "")}
              </Link>
            </Text>
          ))}
        </Text>

        {visibleSections(doc).map((k) => (
          <View key={k} style={s.section}>
            <Text style={s.h2}>{SECTION_TITLE[k]}</Text>
            {k === "summary" && <Text>{doc.summary.text}</Text>}
            {k === "skills" &&
              doc.skills.groups.map((g) => {
                const items = g.items.filter((i) => i.include).map((i) => i.name);
                return items.length ? (
                  <Text key={g.label} style={{ marginBottom: 2 }}>
                    <Text style={s.bold}>{g.label}: </Text>
                    {items.join(", ")}
                  </Text>
                ) : null;
              })}
            {k === "experience" &&
              doc.experience.items
                .filter((e) => e.include)
                .map((e) => (
                  <View key={e.id} style={s.item}>
                    <View style={s.row} wrap={false}>
                      <Text style={s.bold}>
                        {e.title}
                        <Text style={{ fontFamily: "Helvetica" }}>{e.company ? `, ${e.company}` : ""}</Text>
                      </Text>
                      <Text style={s.muted}>{fmtRange(e.startDate, e.endDate)}</Text>
                    </View>
                    {e.location ? <Text style={s.muted}>{e.location}</Text> : null}
                    <Bullets items={e.bullets} />
                  </View>
                ))}
            {k === "projects" &&
              doc.projects.items
                .filter((x) => x.include)
                .map((x) => (
                  <View key={x.id} style={s.item}>
                    <View style={s.row} wrap={false}>
                      <Text style={s.bold}>{x.title}</Text>
                      {x.link ? (
                        <Link src={x.link} style={[s.link, s.muted]}>
                          {x.link.replace(/^https?:\/\/(www\.)?/, "")}
                        </Link>
                      ) : null}
                    </View>
                    {x.skills.length ? <Text style={s.muted}>{x.skills.join(", ")}</Text> : null}
                    {x.description ? <Text>{x.description}</Text> : null}
                    <Bullets items={x.bullets} />
                  </View>
                ))}
            {k === "education" &&
              doc.education.items
                .filter((e) => e.include)
                .map((e) => (
                  <View key={e.id} style={[s.row, { marginBottom: 3 }]} wrap={false}>
                    <Text>
                      <Text style={s.bold}>{e.degree}</Text>
                      {e.field ? ` in ${e.field}` : ""}, {e.institution}
                      {e.grade ? ` (${e.grade})` : ""}
                    </Text>
                    <Text style={s.muted}>{fmtYearRange(e.startDate, e.endDate)}</Text>
                  </View>
                ))}
            {k === "certifications" &&
              doc.certifications.items
                .filter((c) => c.include)
                .map((c) => (
                  <View key={c.id} style={[s.row, { marginBottom: 2 }]} wrap={false}>
                    <Text>
                      <Text style={s.bold}>{c.name}</Text>
                      {c.issuer ? `, ${c.issuer}` : ""}
                    </Text>
                    <Text style={s.muted}>{fmtYear(c.issueDate)}</Text>
                  </View>
                ))}
          </View>
        ))}
      </Page>
    </Document>
  );
}

export async function renderResumePdf(doc: ResumeDocument): Promise<Buffer> {
  return renderToBuffer(doc.template === "professional" ? <ProfessionalPdf doc={doc} /> : <ResumePdf doc={{ ...doc, template: doc.template }} />);
}
