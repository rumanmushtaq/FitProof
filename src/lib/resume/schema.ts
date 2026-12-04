import { z } from "zod";

/* ======================================================================
 * Profile draft: what we extract from uploaded resumes before the user
 * reviews it. Nothing here is written to the profile until the user
 * confirms the items they want.
 * ==================================================================== */

const s = (max: number) => z.string().trim().max(max);
const ns = (max: number) => z.string().trim().max(max).nullable();
/** "YYYY-MM" or "YYYY-MM-DD" or null. */
const ym = z
  .string()
  .regex(/^\d{4}-\d{2}(-\d{2})?$/)
  .nullable();

export const draftBasicsSchema = z.object({
  fullName: ns(120),
  email: ns(254),
  phone: ns(40),
  location: ns(120),
  linkedinUrl: ns(300),
  githubUrl: ns(300),
  portfolioUrl: ns(300),
  currentTitle: ns(120),
  summary: ns(2000),
});

export const draftExperienceSchema = z.object({
  company: s(160),
  title: s(160),
  location: ns(120),
  startDate: ym,
  endDate: ym.describe("null when the role is current"),
  current: z.boolean(),
  bullets: z.array(s(600)).max(30).describe("Bullet points copied verbatim from the resume"),
  skills: z.array(s(80)).max(40).describe("Technologies explicitly named for this role"),
});

export const draftProjectSchema = z.object({
  title: s(160),
  description: s(2000),
  bullets: z.array(s(600)).max(30),
  skills: z.array(s(80)).max(40),
  githubUrl: ns(300),
  liveUrl: ns(300),
});

export const draftEducationSchema = z.object({
  institution: s(200),
  degree: s(160),
  field: ns(160),
  startDate: ym,
  endDate: ym,
  grade: ns(40),
});

export const draftCertificationSchema = z.object({
  name: s(200),
  issuer: s(160),
  issueDate: ym,
});

export const profileDraftSchema = z.object({
  basics: draftBasicsSchema,
  skills: z.array(s(80)).max(150),
  experiences: z.array(draftExperienceSchema).max(30),
  projects: z.array(draftProjectSchema).max(40),
  education: z.array(draftEducationSchema).max(15),
  certifications: z.array(draftCertificationSchema).max(40),
});
export type ProfileDraft = z.infer<typeof profileDraftSchema>;
export type DraftExperience = z.infer<typeof draftExperienceSchema>;
export type DraftProject = z.infer<typeof draftProjectSchema>;
export type DraftEducation = z.infer<typeof draftEducationSchema>;
export type DraftCertification = z.infer<typeof draftCertificationSchema>;

/** Review metadata attached to each merged item. */
const reviewMeta = {
  key: z.string().max(200),
  sources: z.array(z.string().max(200)).max(20),
  /** Set when the item already exists in the profile: new bullets/skills are merged into it. */
  existingId: z.string().uuid().nullable(),
  selected: z.boolean(),
};

export const importPreviewSchema = z.object({
  files: z.array(z.object({ name: z.string().max(200), mode: z.enum(["ai", "rules"]), warnings: z.array(z.string()) })),
  basics: draftBasicsSchema,
  /** Which basics fields are empty in the profile today (only those get filled). */
  basicsFillable: z.array(z.string()),
  skills: z.array(z.object({ name: s(80), slug: z.string(), existing: z.boolean(), selected: z.boolean(), sources: z.array(z.string()) })).max(200),
  experiences: z.array(draftExperienceSchema.extend(reviewMeta).extend({ newBullets: z.number().int() })).max(40),
  projects: z.array(draftProjectSchema.extend(reviewMeta).extend({ newBullets: z.number().int() })).max(60),
  education: z.array(draftEducationSchema.extend(reviewMeta)).max(20),
  certifications: z.array(draftCertificationSchema.extend(reviewMeta)).max(60),
});
export type ImportPreview = z.infer<typeof importPreviewSchema>;

/* ======================================================================
 * Resume document: the content of a generated/tailored resume. Every
 * piece of text points back to the profile item it came from.
 * ==================================================================== */

/** Classic and modern are plain; professional has a teal accent and a skills grid. */
export const RESUME_TEMPLATES = ["classic", "modern", "professional"] as const;
export type ResumeTemplate = (typeof RESUME_TEMPLATES)[number];

export const SECTION_KEYS = ["summary", "skills", "experience", "projects", "education", "certifications"] as const;
export type SectionKey = (typeof SECTION_KEYS)[number];

const bulletSchema = z.object({
  id: z.string().max(80),
  text: s(800),
  /** The profile text this bullet came from (before any AI rewrite or user edit). */
  original: s(800),
  include: z.boolean(),
  /** Job requirements this bullet provides evidence for. */
  serves: z.array(s(300)).max(20),
  /** Warnings, e.g. an AI rewrite that was discarded by the fact check. */
  flags: z.array(s(300)).max(10).default([]),
});
export type ResumeBullet = z.infer<typeof bulletSchema>;

export const resumeDocumentSchema = z.object({
  schemaVersion: z.literal(1),
  template: z.enum(RESUME_TEMPLATES),
  basics: z.object({
    name: s(120),
    headline: s(160),
    email: s(254),
    phone: s(40),
    location: s(120),
    links: z.array(z.object({ label: s(40), url: s(300) })).max(6),
  }),
  summary: z.object({ text: s(2000), original: s(2000), include: z.boolean(), flags: z.array(s(300)).max(10).default([]) }),
  skills: z.object({
    include: z.boolean(),
    groups: z
      .array(
        z.object({
          label: s(60),
          items: z.array(z.object({ name: s(80), slug: s(80), matched: z.boolean(), include: z.boolean() })).max(80),
        }),
      )
      .max(12),
  }),
  experience: z.object({
    include: z.boolean(),
    items: z
      .array(
        z.object({
          id: z.string().max(80),
          sourceId: z.string().max(80).nullable(),
          title: s(160),
          company: s(160),
          location: s(120),
          startDate: s(10),
          endDate: s(10), // "" = present
          include: z.boolean(),
          relevance: z.number(),
          skills: z.array(s(80)).max(40),
          bullets: z.array(bulletSchema).max(40),
        }),
      )
      .max(40),
  }),
  projects: z.object({
    include: z.boolean(),
    items: z
      .array(
        z.object({
          id: z.string().max(80),
          sourceId: z.string().max(80).nullable(),
          title: s(160),
          description: s(2000),
          link: s(300),
          include: z.boolean(),
          relevance: z.number(),
          skills: z.array(s(80)).max(40),
          serves: z.array(s(300)).max(30),
          bullets: z.array(bulletSchema).max(40),
        }),
      )
      .max(60),
  }),
  education: z.object({
    include: z.boolean(),
    items: z
      .array(
        z.object({
          id: z.string().max(80),
          institution: s(200),
          degree: s(160),
          field: s(160),
          startDate: s(10),
          endDate: s(10),
          grade: s(40),
          include: z.boolean(),
        }),
      )
      .max(20),
  }),
  certifications: z.object({
    include: z.boolean(),
    items: z.array(z.object({ id: z.string().max(80), name: s(200), issuer: s(160), issueDate: s(10), include: z.boolean() })).max(60),
  }),
  order: z.array(z.enum(SECTION_KEYS)).length(SECTION_KEYS.length),
  target: z.object({ jobId: z.string().uuid(), jobTitle: s(200), company: s(200) }).nullable(),
  report: z.object({
    generatedAt: z.string(),
    mode: z.enum(["rules", "ai"]),
    keywordsFound: z.array(s(80)).max(100),
    keywordsMissing: z.array(s(80)).max(100),
    /** Job requirements the profile has no evidence for: never added to the resume. */
    gaps: z.array(z.object({ label: s(300), importance: z.enum(["required", "preferred"]) })).max(80),
    aiFlags: z.number().int(),
  }),
});
export type ResumeDocument = z.infer<typeof resumeDocumentSchema>;
