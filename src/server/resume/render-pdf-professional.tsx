import "server-only";
import { Document, Link, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { ResumeDocument } from "@/lib/resume/schema";
import { chunk, flatSkills, fmtRange, fmtYear, fmtYearRange, SECTION_TITLE, stripProtocol, visibleSections } from "@/lib/resume/text";

/** Same colours as the HTML preview (resume-preview-professional.tsx). */
const PRO = { accent: "#147a8a", ink: "#1f2937", muted: "#5b6573", cell: "#eaf4f6", rule: "#c9e2e6" } as const;

const s = StyleSheet.create({
  page: { paddingVertical: 34, paddingHorizontal: 40, fontFamily: "Helvetica", fontSize: 9.6, lineHeight: 1.4, color: PRO.ink },
  header: { borderBottomWidth: 0.75, borderBottomColor: "#b8bec7", paddingBottom: 8 },
  name: { fontSize: 25, lineHeight: 1.1 },
  headline: { fontSize: 12, fontFamily: "Helvetica-Bold", color: PRO.accent, marginTop: 3 },
  contact: { fontSize: 8.8, color: PRO.muted, marginTop: 5 },
  section: { marginTop: 10 },
  h2: { fontSize: 9, fontFamily: "Helvetica-Bold", color: PRO.accent, letterSpacing: 0.6, borderBottomWidth: 0.75, borderBottomColor: PRO.rule, paddingBottom: 2, marginBottom: 6 },
  row: { flexDirection: "row", justifyContent: "space-between" },
  bold: { fontFamily: "Helvetica-Bold" },
  muted: { color: PRO.muted },
  item: { marginBottom: 8 },
  bullet: { flexDirection: "row", marginTop: 1.5 },
  dot: { width: 10, color: PRO.accent },
  bulletText: { flex: 1 },
  small: { fontSize: 8.6, marginTop: 2 },
  gridRow: { flexDirection: "row" },
  cell: { flex: 1, borderLeftWidth: 1.6, borderLeftColor: PRO.accent, paddingVertical: 2.5, paddingHorizontal: 5, marginRight: 4, fontSize: 8.8, lineHeight: 1.3 },
});

function Heading({ title, org, right }: { title: string; org?: string; right?: string }) {
  return (
    <View style={s.row} wrap={false}>
      <Text style={{ flex: 1, paddingRight: 8 }}>
        <Text style={s.bold}>{title}</Text>
        {org ? (
          <Text>
            <Text style={s.muted}>{"  |  "}</Text>
            <Text style={[s.bold, { color: PRO.accent }]}>{org}</Text>
          </Text>
        ) : null}
      </Text>
      {right ? <Text style={[s.muted, { fontSize: 9 }]}>{right}</Text> : null}
    </View>
  );
}

function Bullets({ items }: { items: { id: string; text: string; include: boolean }[] }) {
  return (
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
}

function Tech({ skills }: { skills: string[] }) {
  return skills.length ? (
    <Text style={[s.small, s.muted]}>
      <Text style={[s.bold, { color: PRO.ink }]}>Tech: </Text>
      {skills.join(", ")}
    </Text>
  ) : null;
}

/** Professional template: teal accent, skills grid, "Title | Company" headings. ATS-safe: real text, one column. */
export function ProfessionalPdf({ doc }: { doc: ResumeDocument }) {
  const contact = [doc.basics.location, doc.basics.email, doc.basics.phone].filter(Boolean);
  return (
    <Document title={`${doc.basics.name} – Resume`} author={doc.basics.name} creator="Fitproof">
      <Page size="A4" style={s.page}>
        <View style={s.header}>
          <Text style={s.name}>{doc.basics.name}</Text>
          {doc.basics.headline ? <Text style={s.headline}>{doc.basics.headline}</Text> : null}
          <Text style={s.contact}>
            {contact.join("  •  ")}
            {doc.basics.links.map((l, i) => (
              <Text key={l.url}>
                {contact.length || i ? "  •  " : ""}
                <Link src={l.url} style={{ color: PRO.muted, textDecoration: "none" }}>
                  {stripProtocol(l.url)}
                </Link>
              </Text>
            ))}
          </Text>
        </View>

        {visibleSections(doc).map((k) => (
          <View key={k} style={s.section}>
            <Text style={s.h2}>{SECTION_TITLE[k].toUpperCase()}</Text>
            {k === "summary" && <Text>{doc.summary.text}</Text>}
            {k === "skills" &&
              chunk(flatSkills(doc), 3).map((row, r) => (
                <View key={r} style={s.gridRow} wrap={false}>
                  {[0, 1, 2].map((c) => (
                    <Text key={c} style={[s.cell, { backgroundColor: r % 2 === 0 ? PRO.cell : "#ffffff" }, row[c]?.matched ? s.bold : {}]}>
                      {row[c]?.name ?? " "}
                    </Text>
                  ))}
                </View>
              ))}
            {k === "experience" &&
              doc.experience.items
                .filter((e) => e.include)
                .map((e) => (
                  <View key={e.id} style={s.item}>
                    <Heading title={e.title} org={e.company} right={fmtRange(e.startDate, e.endDate)} />
                    {e.location ? <Text style={[s.muted, { fontFamily: "Helvetica-Oblique", fontSize: 9 }]}>{e.location}</Text> : null}
                    <Bullets items={e.bullets} />
                    <Tech skills={e.skills} />
                  </View>
                ))}
            {k === "projects" &&
              doc.projects.items
                .filter((x) => x.include)
                .map((x) => (
                  <View key={x.id} style={s.item}>
                    <Text style={s.bold}>{x.title}</Text>
                    {x.description ? <Text>{x.description}</Text> : null}
                    <Bullets items={x.bullets} />
                    <Tech skills={x.skills} />
                    {x.link ? (
                      <Text style={s.small}>
                        <Text style={s.bold}>Links: </Text>
                        <Link src={x.link} style={{ color: PRO.accent }}>
                          {stripProtocol(x.link)}
                        </Link>
                      </Text>
                    ) : null}
                  </View>
                ))}
            {k === "education" &&
              doc.education.items
                .filter((e) => e.include)
                .map((e) => (
                  <View key={e.id} style={{ marginBottom: 3 }}>
                    <Heading title={`${e.degree}${e.field ? ` in ${e.field}` : ""}${e.grade ? ` (${e.grade})` : ""}`} org={e.institution} right={fmtYearRange(e.startDate, e.endDate)} />
                  </View>
                ))}
            {k === "certifications" &&
              doc.certifications.items
                .filter((c) => c.include)
                .map((c) => (
                  <View key={c.id} style={{ marginBottom: 3 }}>
                    <Heading title={c.name} org={c.issuer} right={fmtYear(c.issueDate)} />
                  </View>
                ))}
          </View>
        ))}
      </Page>
    </Document>
  );
}
