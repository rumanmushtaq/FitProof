/**
 * Seed the local dev database (embedded PGlite) with the throwaway test user
 * from tests/fixtures/dev-user.json, a profile, one job and a match report, so
 * every dashboard page has data. Local use only; stop the dev server first.
 *
 *   npm run db:seed-demo   (set PGLITE_DIR to seed a separate folder)
 */
import fs from "node:fs";
import path from "node:path";
import { createDb } from "../src/server/db/client";
import * as auth from "../src/server/auth/service";
import * as profile from "../src/server/services/profile";
import * as jobs from "../src/server/services/jobs";
import * as analysis from "../src/server/services/analysis";
import * as resumes from "../src/server/services/resumes";
import { educationSchema, experienceSchema, profileSchema, projectSchema, userSkillSchema } from "../src/lib/validation/profile";

const JD = `Backend Engineer
Company: Northwind Payments

Requirements
- 3+ years of backend engineering experience
- Node.js and TypeScript
- PostgreSQL
- Apache Kafka
- Kubernetes
- Bachelor's degree in Computer Science

Nice to have
- Elasticsearch

Responsibilities
- Design REST APIs for payment transactions
- Mentor junior engineers`;

async function main() {
  if (process.env.DATABASE_URL) throw new Error("Unset DATABASE_URL: this script only seeds the local PGlite database.");
  const user = JSON.parse(fs.readFileSync(path.join(process.cwd(), "tests/fixtures/dev-user.json"), "utf8"));
  const db = await createDb({ pgliteDir: process.env.PGLITE_DIR ?? ".data/pglite" });
  const existing = await db.query.users.findFirst({ where: (u, { eq }) => eq(u.email, user.email) });
  if (existing) {
    console.log("dev user already exists; nothing to do");
    return;
  }
  const { user: u } = await auth.registerUser(db, { name: user.name, email: user.email, password: user.password });
  await profile.updateProfile(db, u.id, profileSchema.parse({ fullName: user.name, currentTitle: "Backend Engineer", location: "Lahore, Pakistan", professionalEmail: user.email, phone: "+92 300 0000000", summary: "Backend engineer building payment APIs in Node.js and PostgreSQL." }));
  for (const s of ["Node.js", "TypeScript", "PostgreSQL", "Docker", "React", "Redis"]) await profile.upsertUserSkill(db, u.id, userSkillSchema.parse({ name: s, proficiency: 4, years: 3 }));
  await profile.saveExperience(db, u.id, experienceSchema.parse({
    company: "Acme Pay",
    title: "Backend Engineer",
    startDate: "2022-02",
    endDate: "",
    responsibilities: ["Designed REST APIs for payment transactions in Node.js and TypeScript", "Responsible for maintaining the reporting service"],
    achievements: ["Cut checkout latency by 60% with PostgreSQL query tuning", "Mentored 2 junior engineers on testing"],
    skills: ["Node.js", "TypeScript", "PostgreSQL", "Redis"],
  }));
  await profile.saveExperience(db, u.id, experienceSchema.parse({
    company: "Pixel Labs",
    title: "Junior Developer",
    startDate: "2020-01",
    endDate: "2021-03",
    responsibilities: ["Worked on the admin dashboard in React"],
    achievements: [],
    skills: ["React", "JavaScript"],
  }));
  await profile.saveProject(db, u.id, projectSchema.parse({ title: "Expense splitter", description: "Web app to split shared expenses between friends.", outcomes: ["Used by 40 people in my university hostel"], status: "completed", skills: ["React", "Node.js", "Docker"] }));
  await profile.saveEducation(db, u.id, educationSchema.parse({ institution: "University of the Punjab", degree: "BS Computer Science", startDate: "2016-09", endDate: "2020-06" }));
  const { job } = await jobs.createJob(db, u.id, { rawText: JD, source: "paste" });
  await analysis.runAnalysis(db, u.id, job.id);
  await resumes.createTailoredResume(db, u.id, job.id, { name: user.name, email: user.email });
  console.log("seeded", user.email);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
