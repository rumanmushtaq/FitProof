import { z } from "zod";

const optUrl = z
  .string()
  .trim()
  .max(300)
  .refine((v) => v === "" || /^https?:\/\/[^\s]+\.[^\s]+/i.test(v), "Enter a full URL starting with https://")
  .transform((v) => v || null)
  .nullable()
  .optional();
const optText = (max = 200) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v || null)
    .nullable()
    .optional();
const isoDate = z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/, "Use YYYY-MM or YYYY-MM-DD").transform((v) => (v.length === 7 ? `${v}-01` : v));
const optDate = z
  .union([isoDate, z.literal(""), z.null()])
  .optional()
  .transform((v) => (v ? v : null));
const lines = z
  .array(z.string().trim().max(600))
  .max(30)
  .default([])
  .transform((a) => a.filter(Boolean));
const skillNames = z.array(z.string().trim().min(1).max(80)).max(40).default([]);

export const profileSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your name").max(120),
  professionalEmail: z.string().trim().email("Enter a valid email").max(254).or(z.literal("")).transform((v) => v || null).nullable().optional(),
  phone: optText(40),
  location: optText(120),
  linkedinUrl: optUrl,
  githubUrl: optUrl,
  portfolioUrl: optUrl,
  currentTitle: optText(120),
  yearsExperience: z.coerce.number().min(0).max(60).nullable().optional(),
  careerObjective: optText(1000),
  summary: optText(2000),
  preferredTitles: z.array(z.string().trim().min(1).max(80)).max(10).default([]),
});
export type ProfileInput = z.input<typeof profileSchema>;

export const skillCategoryEnum = z.enum(["language", "framework", "database", "cloud", "tool", "practice", "soft", "domain", "other"]);
export const userSkillSchema = z.object({
  name: z.string().trim().min(1, "Enter a skill").max(80),
  category: skillCategoryEnum.optional(),
  proficiency: z.coerce.number().int().min(1).max(5),
  years: z.coerce.number().min(0).max(50).nullable().optional(),
});
export type UserSkillInput = z.input<typeof userSkillSchema>;

const dateRange = <T extends z.ZodRawShape>(shape: T) =>
  z
    .object(shape)
    .refine((v: Record<string, unknown>) => !v.endDate || !v.startDate || String(v.endDate) >= String(v.startDate), {
      path: ["endDate"],
      message: "End date must be after start date",
    });

export const experienceSchema = dateRange({
  company: z.string().trim().min(1, "Enter the company").max(160),
  title: z.string().trim().min(1, "Enter your title").max(160),
  employmentType: z.enum(["full_time", "part_time", "contract", "freelance", "internship", "apprenticeship"]).default("full_time"),
  location: optText(120),
  startDate: isoDate,
  endDate: optDate,
  responsibilities: lines,
  achievements: lines,
  skills: skillNames,
});
export type ExperienceInput = z.input<typeof experienceSchema>;

export const projectSchema = dateRange({
  title: z.string().trim().min(1, "Enter a title").max(160),
  description: z.string().trim().max(2000).default(""),
  problem: optText(1000),
  architecture: optText(2000),
  responsibilities: lines,
  features: lines,
  outcomes: lines,
  githubUrl: optUrl,
  liveUrl: optUrl,
  status: z.enum(["planned", "in_progress", "completed", "archived"]).default("completed"),
  startDate: optDate,
  endDate: optDate,
  skills: skillNames,
});
export type ProjectInput = z.input<typeof projectSchema>;

export const educationSchema = dateRange({
  institution: z.string().trim().min(1, "Enter the institution").max(200),
  degree: z.string().trim().min(1, "Enter the degree").max(160),
  field: optText(160),
  startDate: optDate,
  endDate: optDate,
  grade: optText(40),
});
export type EducationInput = z.input<typeof educationSchema>;

export const certificationSchema = z.object({
  name: z.string().trim().min(1, "Enter the certificate name").max(200),
  issuer: z.string().trim().min(1, "Enter the issuer").max(160),
  issueDate: optDate,
  expiryDate: optDate,
  credentialUrl: optUrl,
}).refine((v) => !v.expiryDate || !v.issueDate || v.expiryDate >= v.issueDate, { path: ["expiryDate"], message: "Expiry must be after the issue date" });
export type CertificationInput = z.input<typeof certificationSchema>;

export const reorderSchema = z.object({ ids: z.array(z.string().uuid()).min(1).max(200) });
