import { beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db } from "@/server/db/client";
import * as auth from "@/server/auth/service";
import * as profile from "@/server/services/profile";
import * as hunt from "@/server/services/job-hunt";
import { userSkillSchema } from "@/lib/validation/profile";
import type { ListingInput } from "@/lib/job-hunt";

delete process.env.ANTHROPIC_API_KEY;
delete process.env.OPENAI_API_KEY;

const listing = (over: Record<string, unknown> = {}) => ({
  source: "remotive",
  externalId: "1",
  url: "https://remotive.com/jobs/1",
  title: "Senior Full Stack Engineer",
  company: "Acme",
  location: "Worldwide",
  description: "Build our product with TypeScript, Next.js, NestJS and PostgreSQL. Experience with Kubernetes is a plus. ".repeat(3),
  postedAt: "2026-12-01T10:00:00Z",
  ...over,
}) as ListingInput;

let db: Db;
let uid: string;

beforeAll(async () => {
  db = await createDb({ pgliteDir: "memory://" });
  uid = (await auth.registerUser(db, { name: "Sara", email: "sara@example.com", password: "Password123A" })).user.id;
  for (const s of ["TypeScript", "Next.js", "NestJS", "PostgreSQL"]) await profile.upsertUserSkill(db, uid, userSkillSchema.parse({ name: s, proficiency: 4, years: 3 }));
});

describe("job hunt", () => {
  it("adds new listings, recognises known ones and never loses a fuller description", async () => {
    expect(await hunt.ingestListings(db, [listing(), listing({ externalId: "2", title: "Backend Engineer", location: "USA Only" })])).toEqual({ added: 2, seen: 0, rejected: 0 });
    expect(await hunt.ingestListings(db, [listing({ description: "short" }), { title: "x" } as never])).toEqual({ added: 0, seen: 1, rejected: 1 });
    const feed = await hunt.getFeed(db, uid, { scope: "all" });
    expect(feed.items.find((i) => i.title === "Senior Full Stack Engineer")?.snippet).toContain("Kubernetes");
  });

  it("takes a job sent twice in one batch", async () => {
    const twice = listing({ source: "weworkremotely", externalId: "https://weworkremotely.com/remote-jobs/x", url: "https://weworkremotely.com/remote-jobs/x", title: "Platform Engineer", company: "Zeta", location: "USA Only" });
    expect(await hunt.ingestListings(db, [twice, twice])).toEqual({ added: 1, seen: 1, rejected: 0 });
  });

  it("shows one row per job across boards, scored, and only jobs open to Pakistan by default", async () => {
    await hunt.ingestListings(db, [listing({ source: "himalayas", externalId: "h1", url: "https://himalayas.app/x", title: "Senior Full-Stack Engineer (Remote)", description: "TypeScript" })]);
    const open = await hunt.getFeed(db, uid, {});
    expect(open.items.map((i) => i.title)).toEqual(["Senior Full Stack Engineer"]);
    expect(open.items[0].sources.sort()).toEqual(["himalayas", "remotive"]);
    expect(open.items[0].score).toBe(56); // 4 of 5 skills, no job titles in this profile yet
    expect(open.items[0].missing).toContain("Kubernetes");
    expect((await hunt.getFeed(db, uid, { scope: "all" })).total).toBe(3);
  });

  it("counts jobs as new until the feed is opened, and keeps saved and hidden jobs apart", async () => {
    expect((await hunt.getFeed(db, uid, {})).newCount).toBe(1);
    await hunt.markFeedSeen(db, uid);
    expect((await hunt.getFeed(db, uid, {})).newCount).toBe(0);

    // Empty tabs answer without querying (Postgres rejects the placeholder an empty list once used).
    for (const view of ["saved", "applied", "hidden"] as const) expect((await hunt.getFeed(db, uid, { view })).total).toBe(0);
    const id = (await hunt.getFeed(db, uid, {})).items[0].id;
    await hunt.setListingState(db, uid, id, "hidden");
    expect((await hunt.getFeed(db, uid, {})).total).toBe(0);
    expect((await hunt.getFeed(db, uid, { view: "hidden" })).total).toBe(1);
    await hunt.setListingState(db, uid, id, "saved");
    expect((await hunt.getFeed(db, uid, { view: "saved" })).items[0].state).toBe("saved");
    expect((await hunt.getFeed(db, uid, {})).total).toBe(1);
  });

  it("turns a listing into a job description once", async () => {
    const id = (await hunt.getFeed(db, uid, {})).items[0].id;
    const a = await hunt.analyzeListing(db, uid, id);
    const b = await hunt.analyzeListing(db, uid, id);
    expect(b.jobId).toBe(a.jobId);
    expect((await hunt.getFeed(db, uid, {})).items[0].jobId).toBe(a.jobId);
  });

  it("starts with company career pages and records runs", async () => {
    expect((await hunt.listCompanies(db)).length).toBeGreaterThanOrEqual(10);
    await hunt.recordRun(db, { sources: { remotive: 2, arbeitnow: "error: 429" }, added: 2, seen: 1 });
    expect((await hunt.lastRun(db))?.added).toBe(2);
  });
});
