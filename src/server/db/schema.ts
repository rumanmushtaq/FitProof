import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  vector,
} from "drizzle-orm/pg-core";

/* ------------------------------------------------------------------ helpers */

const id = () => uuid("id").primaryKey().default(sql`gen_random_uuid()`);
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());
const deletedAt = () => timestamp("deleted_at", { withTimezone: true });
const userRef = () =>
  uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });

/* -------------------------------------------------------------------- enums */

export const skillCategory = pgEnum("skill_category", [
  "language",
  "framework",
  "database",
  "cloud",
  "tool",
  "practice",
  "soft",
  "domain",
  "other",
]);
export const employmentType = pgEnum("employment_type", [
  "full_time",
  "part_time",
  "contract",
  "freelance",
  "internship",
  "apprenticeship",
]);
export const projectStatus = pgEnum("project_status", ["planned", "in_progress", "completed", "archived"]);
export const verificationStatus = pgEnum("verification_status", ["unverified", "verified"]);
export const requirementKind = pgEnum("requirement_kind", [
  "skill",
  "experience",
  "education",
  "certification",
  "responsibility",
]);
export const requirementImportance = pgEnum("requirement_importance", ["required", "preferred"]);
export const matchStatus = pgEnum("match_status", [
  "demonstrated_employment",
  "demonstrated_project",
  "listed_only",
  "needs_verification",
  "missing",
]);
export const recommendationStatus = pgEnum("recommendation_status", [
  "recommended",
  "planned",
  "in_progress",
  "completed",
  "verified",
]);
export const difficulty = pgEnum("difficulty", ["beginner", "intermediate", "advanced"]);
export const tokenPurpose = pgEnum("token_purpose", ["email_verification", "password_reset"]);
export const jdSource = pgEnum("jd_source", ["paste", "pdf", "docx"]);
export const extractionMode = pgEnum("extraction_mode", ["llm", "heuristic", "manual"]);
export const docFormat = pgEnum("doc_format", ["pdf", "docx", "json"]);
export const questionCategory = pgEnum("question_category", [
  "technical",
  "behavioral",
  "system_design",
  "coding",
  "project",
]);
export const planId = pgEnum("plan_id", ["free", "pro", "premium"]);

/* --------------------------------------------------------------- auth/users */

export const users = pgTable(
  "users",
  {
    id: id(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    name: text("name").notNull(),
    emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [uniqueIndex("users_email_uq").on(sql`lower(${t.email})`)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    userId: userRef(),
    tokenHash: text("token_hash").notNull(),
    userAgent: text("user_agent"),
    ip: text("ip"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("sessions_token_uq").on(t.tokenHash), index("sessions_user_idx").on(t.userId)],
);

export const authTokens = pgTable(
  "auth_tokens",
  {
    id: id(),
    userId: userRef(),
    purpose: tokenPurpose("purpose").notNull(),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("auth_tokens_hash_uq").on(t.tokenHash), index("auth_tokens_user_idx").on(t.userId)],
);

/* ------------------------------------------------------------------ profile */

export const userProfiles = pgTable("user_profiles", {
  id: id(),
  userId: userRef().unique(),
  fullName: text("full_name"),
  professionalEmail: text("professional_email"),
  phone: text("phone"),
  location: text("location"),
  linkedinUrl: text("linkedin_url"),
  githubUrl: text("github_url"),
  portfolioUrl: text("portfolio_url"),
  currentTitle: text("current_title"),
  yearsExperience: real("years_experience"),
  careerObjective: text("career_objective"),
  summary: text("summary"),
  preferredTitles: text("preferred_titles").array().notNull().default(sql`'{}'::text[]`),
  /** Last time the user opened the job feed; newer listings count as new. */
  feedSeenAt: timestamp("feed_seen_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const skills = pgTable(
  "skills",
  {
    id: id(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    category: skillCategory("category").notNull().default("other"),
    aliases: text("aliases").array().notNull().default(sql`'{}'::text[]`),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("skills_slug_uq").on(t.slug)],
);

export const userSkills = pgTable(
  "user_skills",
  {
    id: id(),
    userId: userRef(),
    skillId: uuid("skill_id")
      .notNull()
      .references(() => skills.id, { onDelete: "restrict" }),
    proficiency: integer("proficiency").notNull().default(3), // 1..5
    years: real("years"),
    position: integer("position").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("user_skills_uq").on(t.userId, t.skillId),
    index("user_skills_skill_idx").on(t.skillId),
  ],
);

export const experiences = pgTable(
  "experiences",
  {
    id: id(),
    userId: userRef(),
    company: text("company").notNull(),
    title: text("title").notNull(),
    employmentType: employmentType("employment_type").notNull().default("full_time"),
    location: text("location"),
    startDate: date("start_date").notNull(),
    endDate: date("end_date"), // null = current
    responsibilities: text("responsibilities").array().notNull().default(sql`'{}'::text[]`),
    achievements: text("achievements").array().notNull().default(sql`'{}'::text[]`),
    position: integer("position").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [index("experiences_user_idx").on(t.userId, t.deletedAt)],
);

export const experienceSkills = pgTable(
  "experience_skills",
  {
    experienceId: uuid("experience_id")
      .notNull()
      .references(() => experiences.id, { onDelete: "cascade" }),
    skillId: uuid("skill_id")
      .notNull()
      .references(() => skills.id, { onDelete: "restrict" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("experience_skills_pk").on(t.experienceId, t.skillId), index("experience_skills_skill_idx").on(t.skillId)],
);

export const projects = pgTable(
  "projects",
  {
    id: id(),
    userId: userRef(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    problem: text("problem"),
    architecture: text("architecture"),
    responsibilities: text("responsibilities").array().notNull().default(sql`'{}'::text[]`),
    features: text("features").array().notNull().default(sql`'{}'::text[]`),
    outcomes: text("outcomes").array().notNull().default(sql`'{}'::text[]`),
    githubUrl: text("github_url"),
    liveUrl: text("live_url"),
    status: projectStatus("status").notNull().default("completed"),
    verification: verificationStatus("verification").notNull().default("verified"),
    startDate: date("start_date"),
    endDate: date("end_date"),
    position: integer("position").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [index("projects_user_idx").on(t.userId, t.deletedAt)],
);

export const projectSkills = pgTable(
  "project_skills",
  {
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    skillId: uuid("skill_id")
      .notNull()
      .references(() => skills.id, { onDelete: "restrict" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("project_skills_pk").on(t.projectId, t.skillId), index("project_skills_skill_idx").on(t.skillId)],
);

export const education = pgTable(
  "education",
  {
    id: id(),
    userId: userRef(),
    institution: text("institution").notNull(),
    degree: text("degree").notNull(),
    field: text("field"),
    startDate: date("start_date"),
    endDate: date("end_date"),
    grade: text("grade"),
    position: integer("position").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("education_user_idx").on(t.userId)],
);

export const certifications = pgTable(
  "certifications",
  {
    id: id(),
    userId: userRef(),
    name: text("name").notNull(),
    issuer: text("issuer").notNull(),
    issueDate: date("issue_date"),
    expiryDate: date("expiry_date"),
    credentialUrl: text("credential_url"),
    position: integer("position").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("certifications_user_idx").on(t.userId)],
);

/* -------------------------------------------------------------------- jobs */

export const jobDescriptions = pgTable(
  "job_descriptions",
  {
    id: id(),
    userId: userRef(),
    title: text("title").notNull(),
    company: text("company"),
    source: jdSource("source").notNull().default("paste"),
    rawText: text("raw_text").notNull(),
    seniority: text("seniority"),
    minYears: real("min_years"),
    extractionMode: extractionMode("extraction_mode"),
    extracted: jsonb("extracted"), // full structured extraction snapshot
    extractedAt: timestamp("extracted_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [index("jobs_user_idx").on(t.userId, t.deletedAt)],
);

export const jdRequirements = pgTable(
  "jd_requirements",
  {
    id: id(),
    jobId: uuid("job_id")
      .notNull()
      .references(() => jobDescriptions.id, { onDelete: "cascade" }),
    kind: requirementKind("kind").notNull(),
    importance: requirementImportance("importance").notNull().default("required"),
    text: text("text").notNull(),
    skillId: uuid("skill_id").references(() => skills.id, { onDelete: "set null" }),
    minYears: real("min_years"),
    embedding: vector("embedding", { dimensions: 1536 }),
    position: integer("position").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("jd_requirements_job_idx").on(t.jobId), index("jd_requirements_skill_idx").on(t.skillId)],
);

/* ----------------------------------------------------------------- resumes */

export const resumes = pgTable(
  "resumes",
  {
    id: id(),
    userId: userRef(),
    name: text("name").notNull(),
    template: text("template").notNull().default("classic"),
    targetTitle: text("target_title"),
    jobId: uuid("job_id").references(() => jobDescriptions.id, { onDelete: "set null" }),
    parentResumeId: uuid("parent_resume_id"),
    content: jsonb("content").notNull(), // ResumeDocument (see src/lib/resume/types.ts)
    currentVersion: integer("current_version").notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [index("resumes_user_idx").on(t.userId, t.deletedAt), index("resumes_job_idx").on(t.jobId)],
);

export const resumeSections = pgTable(
  "resume_sections",
  {
    id: id(),
    resumeId: uuid("resume_id")
      .notNull()
      .references(() => resumes.id, { onDelete: "cascade" }),
    key: text("key").notNull(), // summary | experience | projects | skills | education | certifications
    label: text("label").notNull(),
    visible: boolean("visible").notNull().default(true),
    position: integer("position").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("resume_sections_uq").on(t.resumeId, t.key)],
);

export const resumeVersions = pgTable(
  "resume_versions",
  {
    id: id(),
    resumeId: uuid("resume_id")
      .notNull()
      .references(() => resumes.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    content: jsonb("content").notNull(),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("resume_versions_uq").on(t.resumeId, t.version)],
);

/* ---------------------------------------------------------------- analysis */

export const resumeAnalyses = pgTable(
  "resume_analyses",
  {
    id: id(),
    userId: userRef(),
    jobId: uuid("job_id")
      .notNull()
      .references(() => jobDescriptions.id, { onDelete: "cascade" }),
    resumeId: uuid("resume_id").references(() => resumes.id, { onDelete: "set null" }),
    engineVersion: text("engine_version").notNull(),
    weights: jsonb("weights").notNull(),
    overallScore: real("overall_score").notNull(),
    components: jsonb("components").notNull(), // { technical, experience, projects, responsibilities, education }
    keywordCoverage: real("keyword_coverage").notNull(),
    keywordDetails: jsonb("keyword_details").$type<{ found: string[]; missing: string[] }>(), // snapshot at run time
    createdAt: createdAt(),
  },
  (t) => [index("analyses_user_idx").on(t.userId), index("analyses_job_idx").on(t.jobId, t.createdAt)],
);

export const matchResults = pgTable(
  "match_results",
  {
    id: id(),
    analysisId: uuid("analysis_id")
      .notNull()
      .references(() => resumeAnalyses.id, { onDelete: "cascade" }),
    requirementId: uuid("requirement_id").references(() => jdRequirements.id, { onDelete: "set null" }),
    requirementText: text("requirement_text").notNull(),
    kind: requirementKind("kind").notNull(),
    importance: requirementImportance("importance").notNull(),
    status: matchStatus("status").notNull(),
    credit: real("credit").notNull(),
    evidence: jsonb("evidence").notNull(),
    explanation: text("explanation").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("match_results_analysis_idx").on(t.analysisId)],
);

export const skillGaps = pgTable(
  "skill_gaps",
  {
    id: id(),
    analysisId: uuid("analysis_id")
      .notNull()
      .references(() => resumeAnalyses.id, { onDelete: "cascade" }),
    userId: userRef(),
    skillId: uuid("skill_id").references(() => skills.id, { onDelete: "set null" }),
    label: text("label").notNull(),
    severity: text("severity").notNull(), // missing | weak
    importance: requirementImportance("importance").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("skill_gaps_user_idx").on(t.userId), index("skill_gaps_analysis_idx").on(t.analysisId)],
);

/* --------------------------------------------------------- recommendations */

export const projectRecommendations = pgTable(
  "project_recommendations",
  {
    id: id(),
    userId: userRef(),
    jobId: uuid("job_id").references(() => jobDescriptions.id, { onDelete: "set null" }),
    analysisId: uuid("analysis_id").references(() => resumeAnalyses.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    overview: text("overview").notNull(),
    difficulty: difficulty("difficulty").notNull(),
    estimatedWeeks: real("estimated_weeks"),
    plan: jsonb("plan").notNull(), // problem, features, architecture, db, api, phases, testing, deployment, evidence
    addressedRequirements: text("addressed_requirements").array().notNull().default(sql`'{}'::text[]`),
    status: recommendationStatus("status").notNull().default("recommended"),
    saved: boolean("saved").notNull().default(false),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [index("recommendations_user_idx").on(t.userId, t.deletedAt)],
);

export const recommendationSkills = pgTable(
  "recommendation_skills",
  {
    recommendationId: uuid("recommendation_id")
      .notNull()
      .references(() => projectRecommendations.id, { onDelete: "cascade" }),
    skillId: uuid("skill_id")
      .notNull()
      .references(() => skills.id, { onDelete: "restrict" }),
    isGap: boolean("is_gap").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("recommendation_skills_pk").on(t.recommendationId, t.skillId)],
);

export const projectProgress = pgTable(
  "project_progress",
  {
    id: id(),
    recommendationId: uuid("recommendation_id")
      .notNull()
      .references(() => projectRecommendations.id, { onDelete: "cascade" }),
    fromStatus: recommendationStatus("from_status"),
    toStatus: recommendationStatus("to_status").notNull(),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [index("project_progress_rec_idx").on(t.recommendationId)],
);

/* ------------------------------------------------------------ docs / misc */

export const generatedDocuments = pgTable(
  "generated_documents",
  {
    id: id(),
    userId: userRef(),
    resumeId: uuid("resume_id").references(() => resumes.id, { onDelete: "set null" }),
    format: docFormat("format").notNull(),
    storageKey: text("storage_key").notNull(),
    bytes: integer("bytes").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("generated_documents_user_idx").on(t.userId)],
);

export const interviewQuestions = pgTable(
  "interview_questions",
  {
    id: id(),
    userId: userRef(),
    jobId: uuid("job_id")
      .notNull()
      .references(() => jobDescriptions.id, { onDelete: "cascade" }),
    category: questionCategory("category").notNull(),
    question: text("question").notNull(),
    suggestedAnswer: text("suggested_answer"),
    groundedIn: text("grounded_in"),
    /** Points from the user's own profile to cover in the answer. */
    talkingPoints: text("talking_points").array().notNull().default(sql`'{}'::text[]`),
    /** The user's own practice notes. */
    notes: text("notes"),
    practiced: boolean("practiced").notNull().default(false),
    position: integer("position").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("interview_questions_job_idx").on(t.userId, t.jobId)],
);

export const subscriptions = pgTable("subscriptions", {
  id: id(),
  userId: userRef().unique(),
  plan: planId("plan").notNull().default("free"),
  status: text("status").notNull().default("active"),
  provider: text("provider"),
  providerCustomerId: text("provider_customer_id"),
  providerSubscriptionId: text("provider_subscription_id"),
  currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const usageRecords = pgTable(
  "usage_records",
  {
    id: id(),
    userId: userRef(),
    feature: text("feature").notNull(),
    period: text("period").notNull(), // YYYY-MM
    count: integer("count").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("usage_records_uq").on(t.userId, t.feature, t.period)],
);

export const aiRuns = pgTable(
  "ai_runs",
  {
    id: id(),
    userId: userRef(),
    workflow: text("workflow").notNull(),
    promptVersion: text("prompt_version").notNull(),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    durationMs: integer("duration_ms").notNull().default(0),
    status: text("status").notNull(), // ok | error
    error: text("error"),
    createdAt: createdAt(),
  },
  (t) => [index("ai_runs_user_idx").on(t.userId, t.createdAt)],
);

/**
 * Work for the Claude Code helper (scripts/claude-helper.mjs), which runs on
 * GitHub Actions with the site owner's Claude plan instead of an API key.
 * The helper claims queued jobs over /api/claude-helper and posts results back.
 */
export const claudeJobs = pgTable(
  "claude_jobs",
  {
    id: id(),
    userId: userRef(),
    resumeId: uuid("resume_id")
      .notNull()
      .references(() => resumes.id, { onDelete: "cascade" }),
    kind: text("kind").notNull().default("resume_rewrite"),
    status: text("status").notNull().default("queued"), // queued | running | done | failed | skipped
    /** Resume version the job works from; a result is dropped if the user saved since. */
    baseVersion: integer("base_version").notNull(),
    attempts: integer("attempts").notNull().default(0),
    error: text("error"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("claude_jobs_status_idx").on(t.status, t.createdAt), index("claude_jobs_resume_idx").on(t.resumeId, t.createdAt)],
);

/* --------------------------------------------------------------- job hunt */

/**
 * Jobs found by the job hunt (scripts/job-hunt.mjs on GitHub Actions): public
 * job boards, company career pages and the owner's LinkedIn/Indeed alert
 * emails. Shared by all users; each user's feed scores them against their own
 * profile. A listing is never deleted while it is still being seen, so no job
 * found once is lost; `lastSeenAt` tells which ones are still open.
 */
export const jobListings = pgTable(
  "job_listings",
  {
    id: id(),
    source: text("source").notNull(), // remotive | remoteok | himalayas | weworkremotely | jobicy | arbeitnow | greenhouse | ashby | lever | linkedin | indeed | ...
    externalId: text("external_id").notNull(),
    /** Same job posted on several sources: company + title, normalised. */
    dupKey: text("dup_key").notNull(),
    url: text("url").notNull(),
    title: text("title").notNull(),
    company: text("company").notNull().default(""),
    location: text("location").notNull().default(""),
    /** Where remote candidates may live: "worldwide", "asia", or a region-limited text such as "USA only". */
    region: text("region").notNull().default(""),
    openToPakistan: boolean("open_to_pakistan").notNull().default(false),
    remote: boolean("remote").notNull().default(true),
    salary: text("salary"),
    description: text("description").notNull().default(""),
    skills: text("skills").array().notNull().default(sql`'{}'::text[]`),
    postedAt: timestamp("posted_at", { withTimezone: true }),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("job_listings_source_ext_idx").on(t.source, t.externalId),
    index("job_listings_first_seen_idx").on(t.firstSeenAt),
    index("job_listings_dup_idx").on(t.dupKey),
  ],
);

/** A user's choices on a listing: saved, hidden or applied. No row means new. */
export const jobListingStates = pgTable(
  "job_listing_states",
  {
    userId: userRef(),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => jobListings.id, { onDelete: "cascade" }),
    status: text("status").notNull(), // saved | hidden | applied | seen (choice cleared, analysis link kept)
    /** The job description created from this listing ("Analyze"). */
    jobId: uuid("job_id").references(() => jobDescriptions.id, { onDelete: "set null" }),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("job_listing_states_pk").on(t.userId, t.listingId)],
);

/** Company career pages the job hunt reads (Greenhouse, Ashby or Lever boards). */
export const huntCompanies = pgTable(
  "hunt_companies",
  {
    id: id(),
    ats: text("ats").notNull(), // greenhouse | ashby | lever
    token: text("token").notNull(),
    name: text("name").notNull(),
    addedBy: uuid("added_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("hunt_companies_ats_token_idx").on(t.ats, t.token)],
);

/** Each job hunt run, so the feed can say when it last checked and what failed. */
export const huntRuns = pgTable("hunt_runs", {
  id: id(),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  /** Per source: how many jobs it returned, or the error. */
  sources: jsonb("sources").notNull().default(sql`'{}'::jsonb`),
  added: integer("added").notNull().default(0),
  seen: integer("seen").notNull().default(0),
});
