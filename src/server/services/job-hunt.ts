import "server-only";
import { and, desc, eq, gte, ilike, inArray, isNull, notInArray, or, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import * as t from "../db/schema";
import { AppError } from "@/lib/result";
import { dupKeyOf, fitOf, listingInputSchema, listingSkills, regionOf, titleWordsOf, type FitInput, type ListingInput } from "@/lib/job-hunt";
import { canonicalSlug } from "@/lib/taxonomy";
import { getFullProfile } from "./profile";
import { createJob } from "./jobs";

/**
 * Job hunt storage and feed. The fetcher (scripts/job-hunt.mjs) posts every
 * listing it sees on every run; new ones are added, known ones get a fresh
 * lastSeenAt. Because each run sends the sources' full current lists, a run
 * that GitHub starts late or skips loses nothing: the next one picks it up.
 */

export const MAX_BATCH = 200;
/** A listing not seen for this long is treated as closed and leaves the default feed. */
const OPEN_FOR_MS = 3 * 24 * 60 * 60_000;

export async function ingestListings(db: Db, raw: ListingInput[]) {
  if (raw.length > MAX_BATCH) throw new AppError("VALIDATION", `Send at most ${MAX_BATCH} listings at a time.`);
  const rows = raw.flatMap((r) => {
    const p = listingInputSchema.safeParse(r);
    if (!p.success) return [];
    const l = p.data;
    const { region, openToPakistan } = regionOf(l.location);
    return [
      {
        source: l.source,
        externalId: l.externalId,
        dupKey: dupKeyOf(l.company, l.title),
        url: l.url,
        title: l.title,
        company: l.company,
        location: l.location,
        region,
        openToPakistan,
        remote: l.remote,
        salary: l.salary ?? null,
        description: l.description.slice(0, 20_000),
        skills: listingSkills(l.title, l.description),
        postedAt: l.postedAt ? new Date(l.postedAt) : null,
      },
    ];
  });
  // One upsert cannot touch a row twice: a job listed in two categories of the same board comes once.
  const unique = [...new Map(rows.map((r) => [`${r.source}\u0000${r.externalId}`, r])).values()];
  if (!unique.length) return { added: 0, seen: 0, rejected: raw.length };
  const now = new Date();
  const result = await db
    .insert(t.jobListings)
    .values(unique)
    .onConflictDoUpdate({
      target: [t.jobListings.source, t.jobListings.externalId],
      set: {
        lastSeenAt: now,
        title: sql`excluded.title`,
        company: sql`excluded.company`,
        location: sql`excluded.location`,
        region: sql`excluded.region`,
        openToPakistan: sql`excluded.open_to_pakistan`,
        salary: sql`excluded.salary`,
        // Alert emails carry only a snippet; never replace a full description with less.
        description: sql`case when length(excluded.description) > length(${t.jobListings.description}) then excluded.description else ${t.jobListings.description} end`,
        skills: sql`case when length(excluded.description) > length(${t.jobListings.description}) then excluded.skills else ${t.jobListings.skills} end`,
      },
    })
    // xmax = 0 only for rows this statement inserted.
    .returning({ inserted: sql<boolean>`(xmax = 0)` });
  const added = result.filter((r) => r.inserted).length;
  return { added, seen: raw.length - (raw.length - rows.length) - added, rejected: raw.length - rows.length };
}

export async function recordRun(db: Db, run: { sources: Record<string, unknown>; added: number; seen: number }) {
  await db.insert(t.huntRuns).values(run);
}

export async function lastRun(db: Db) {
  return (await db.select().from(t.huntRuns).orderBy(desc(t.huntRuns.startedAt)).limit(1))[0] ?? null;
}

export async function listCompanies(db: Db) {
  return db.select({ ats: t.huntCompanies.ats, token: t.huntCompanies.token, name: t.huntCompanies.name }).from(t.huntCompanies);
}

export async function addCompany(db: Db, userId: string, input: { ats: "greenhouse" | "ashby" | "lever"; token: string; name: string }) {
  await db.insert(t.huntCompanies).values({ ...input, addedBy: userId }).onConflictDoNothing();
}

/* ------------------------------------------------------------------- feed */

async function fitInputFor(db: Db, userId: string): Promise<FitInput> {
  const p = await getFullProfile(db, userId);
  const skillSlugs = new Set<string>([
    ...p.skills.map((s) => s.slug),
    ...p.experiences.flatMap((e) => e.skills.map(canonicalSlug)),
    ...p.projects.flatMap((x) => x.skills.map(canonicalSlug)),
  ]);
  const titles = [p.profile?.currentTitle ?? "", ...(p.profile?.preferredTitles ?? []), ...p.experiences.map((e) => e.title)].filter(Boolean);
  return { skillSlugs, titleWords: titleWordsOf(titles) };
}

export type FeedFilter = {
  /** "open": remote jobs someone in Pakistan can apply for (default); "all": every remote job. */
  scope?: "open" | "all";
  view?: "new" | "saved" | "applied" | "hidden";
  q?: string;
  minScore?: number;
  sort?: "newest" | "fit";
  page?: number;
};
export const FEED_PAGE_SIZE = 40;

/**
 * The user's feed: open listings scored against their profile, one row per
 * job even when several boards list it. Hidden jobs only show in the Hidden view.
 */
export async function getFeed(db: Db, userId: string, f: FeedFilter) {
  const fit = await fitInputFor(db, userId);
  // A choice on a job applies to every board's copy of it, so states are keyed by dupKey.
  const states = await db
    .select({ listingId: t.jobListingStates.listingId, status: t.jobListingStates.status, jobId: t.jobListingStates.jobId, dupKey: t.jobListings.dupKey })
    .from(t.jobListingStates)
    .innerJoin(t.jobListings, eq(t.jobListings.id, t.jobListingStates.listingId))
    .where(eq(t.jobListingStates.userId, userId));
  const stateOf = new Map(states.map((s) => [s.dupKey, s]));
  const view = f.view ?? "new";
  const picked = states.filter((s) => s.status === view).map((s) => s.dupKey);
  const hidden = states.filter((s) => s.status === "hidden").map((s) => s.dupKey);
  // Nothing saved, applied or hidden yet: an empty tab, no query needed.
  if (view !== "new" && !picked.length) return { total: 0, newCount: 0, page: 1, pages: 1, items: [] };

  const where = [
    view === "new" ? gte(t.jobListings.lastSeenAt, new Date(Date.now() - OPEN_FOR_MS)) : inArray(t.jobListings.dupKey, picked),
    view === "new" && hidden.length ? notInArray(t.jobListings.dupKey, hidden) : undefined,
    (f.scope ?? "open") === "open" ? eq(t.jobListings.openToPakistan, true) : undefined,
    f.q ? or(ilike(t.jobListings.title, `%${f.q}%`), ilike(t.jobListings.company, `%${f.q}%`), ilike(t.jobListings.description, `%${f.q}%`)) : undefined,
  ].filter(Boolean);
  // Newest first; one row per job (dupKey), keeping the copy with the longest description.
  const rows = await db
    .selectDistinctOn([t.jobListings.dupKey], {
      id: t.jobListings.id,
      dupKey: t.jobListings.dupKey,
      source: t.jobListings.source,
      url: t.jobListings.url,
      title: t.jobListings.title,
      company: t.jobListings.company,
      location: t.jobListings.location,
      region: t.jobListings.region,
      openToPakistan: t.jobListings.openToPakistan,
      salary: t.jobListings.salary,
      skills: t.jobListings.skills,
      snippet: sql<string>`left(${t.jobListings.description}, 400)`,
      postedAt: t.jobListings.postedAt,
      firstSeenAt: t.jobListings.firstSeenAt,
    })
    .from(t.jobListings)
    .where(and(...where))
    .orderBy(t.jobListings.dupKey, desc(sql`length(${t.jobListings.description})`))
    .limit(5000);

  // Every source a job was found on, for the "also on" badges.
  const keys = rows.map((r) => r.dupKey);
  const sourcesByKey = new Map<string, string[]>();
  if (keys.length) {
    const all = await db
      .selectDistinct({ dupKey: t.jobListings.dupKey, source: t.jobListings.source })
      .from(t.jobListings)
      .where(inArray(t.jobListings.dupKey, keys.slice(0, 5000)));
    for (const r of all) sourcesByKey.set(r.dupKey, [...(sourcesByKey.get(r.dupKey) ?? []), r.source]);
  }

  const profile = await db.query.userProfiles.findFirst({ where: eq(t.userProfiles.userId, userId), columns: { feedSeenAt: true } });
  const seenAt = profile?.feedSeenAt?.getTime() ?? 0;
  const scored = rows
    .map((r) => {
      const { score, matched, missing } = fitOf(r, fit);
      const when = (r.postedAt ?? r.firstSeenAt).getTime();
      return { ...r, score, matched, missing, when, isNew: r.firstSeenAt.getTime() > seenAt, sources: sourcesByKey.get(r.dupKey) ?? [r.source], state: (["saved", "hidden", "applied"] as const).find((x) => x === stateOf.get(r.dupKey)?.status) ?? null, jobId: stateOf.get(r.dupKey)?.jobId ?? null };
    })
    .filter((r) => r.score >= (f.minScore ?? 0))
    .sort((a, b) => (f.sort === "fit" ? b.score - a.score || b.when - a.when : b.when - a.when));
  const page = Math.max(1, f.page ?? 1);
  return {
    total: scored.length,
    newCount: scored.filter((r) => r.isNew).length,
    page,
    pages: Math.max(1, Math.ceil(scored.length / FEED_PAGE_SIZE)),
    items: scored.slice((page - 1) * FEED_PAGE_SIZE, page * FEED_PAGE_SIZE),
  };
}

/** Listings first seen since the user last opened the feed (for the sidebar badge). */
export async function newListingCount(db: Db, userId: string) {
  const profile = await db.query.userProfiles.findFirst({ where: eq(t.userProfiles.userId, userId), columns: { feedSeenAt: true } });
  const [row] = await db
    .select({ n: sql<number>`count(distinct ${t.jobListings.dupKey})::int` })
    .from(t.jobListings)
    .where(and(eq(t.jobListings.openToPakistan, true), profile?.feedSeenAt ? gte(t.jobListings.firstSeenAt, profile.feedSeenAt) : undefined));
  return row?.n ?? 0;
}

export async function markFeedSeen(db: Db, userId: string) {
  const now = new Date();
  // Not every user has a profile row yet.
  await db.insert(t.userProfiles).values({ userId, feedSeenAt: now }).onConflictDoUpdate({ target: t.userProfiles.userId, set: { feedSeenAt: now } });
}

/** The ids of every board's copy of the same job. */
async function copiesOf(db: Db, listingId: string) {
  const l = await db.query.jobListings.findFirst({ where: eq(t.jobListings.id, listingId), columns: { dupKey: true } });
  if (!l) throw new AppError("NOT_FOUND", "This job is no longer in the feed.");
  return (await db.select({ id: t.jobListings.id }).from(t.jobListings).where(eq(t.jobListings.dupKey, l.dupKey))).map((r) => r.id);
}

export async function setListingState(db: Db, userId: string, listingId: string, status: "saved" | "hidden" | "applied" | null) {
  // One state row per job, on whichever copy got it first.
  const existing = await db.query.jobListingStates.findFirst({
    where: and(eq(t.jobListingStates.userId, userId), inArray(t.jobListingStates.listingId, await copiesOf(db, listingId))),
  });
  if (existing) {
    const where = and(eq(t.jobListingStates.userId, userId), eq(t.jobListingStates.listingId, existing.listingId));
    // A row that links the job's analysis stays, as "seen", when the choice is cleared.
    if (!status && !existing.jobId) await db.delete(t.jobListingStates).where(where);
    else await db.update(t.jobListingStates).set({ status: status ?? "seen" }).where(where);
  } else if (status) {
    await db.insert(t.jobListingStates).values({ userId, listingId, status });
  }
}

/** "Analyze": turn a listing into a saved job description, with requirements extracted as usual. */
export async function analyzeListing(db: Db, userId: string, listingId: string) {
  const existing = await db.query.jobListingStates.findFirst({
    where: and(eq(t.jobListingStates.userId, userId), inArray(t.jobListingStates.listingId, await copiesOf(db, listingId))),
  });
  if (existing?.jobId) {
    const job = await db.query.jobDescriptions.findFirst({ where: and(eq(t.jobDescriptions.id, existing.jobId), isNull(t.jobDescriptions.deletedAt)) });
    if (job) return { jobId: job.id, warnings: [] as string[] };
  }
  const l = await db.query.jobListings.findFirst({ where: eq(t.jobListings.id, listingId) });
  if (!l) throw new AppError("NOT_FOUND", "This job is no longer in the feed.");
  const rawText = [l.title, l.company && `Company: ${l.company}`, l.location && `Location: ${l.location}`, l.salary && `Salary: ${l.salary}`, `Link: ${l.url}`, "", l.description]
    .filter((x) => x !== null && x !== undefined)
    .join("\n");
  if (rawText.length < 80) throw new AppError("VALIDATION", "This listing has too little text to analyze. Open it and paste the full job description instead.");
  const { job, warnings } = await createJob(db, userId, { rawText: rawText.slice(0, 30_000), title: l.title.slice(0, 200), company: l.company.slice(0, 200) || undefined, source: "paste" });
  if (existing) await db.update(t.jobListingStates).set({ jobId: job.id }).where(and(eq(t.jobListingStates.userId, userId), eq(t.jobListingStates.listingId, existing.listingId)));
  else await db.insert(t.jobListingStates).values({ userId, listingId, status: "saved", jobId: job.id });
  return { jobId: job.id, warnings };
}
