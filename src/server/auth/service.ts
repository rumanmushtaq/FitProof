import { and, eq, gt, isNull, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import * as t from "../db/schema";
import { AppError } from "@/lib/result";
import { hashPassword, newToken, sha256, verifyPassword } from "./crypto";

export const SESSION_TTL_MS = 30 * 24 * 3600 * 1000;
const VERIFY_TTL_MS = 24 * 3600 * 1000;
const RESET_TTL_MS = 60 * 60 * 1000;
// Precomputed so login timing does not reveal whether an email exists.
let dummyHash: Promise<string> | null = null;
const getDummyHash = () => (dummyHash ??= hashPassword("timing-equalizer-not-a-real-password"));

export type SessionUser = { id: string; email: string; name: string; emailVerified: boolean };

export async function registerUser(db: Db, input: { name: string; email: string; password: string }) {
  const existing = await db.query.users.findFirst({ where: sql`lower(${t.users.email}) = ${input.email.toLowerCase()}` });
  if (existing) throw new AppError("CONFLICT", "An account with this email already exists.", { email: ["Already registered"] });
  const passwordHash = await hashPassword(input.password);
  const [user] = await db.insert(t.users).values({ name: input.name, email: input.email.toLowerCase(), passwordHash }).returning();
  await db.insert(t.userProfiles).values({ userId: user.id, fullName: input.name, professionalEmail: user.email });
  await db.insert(t.subscriptions).values({ userId: user.id, plan: "free" });
  const verifyToken = await issueToken(db, user.id, "email_verification");
  return { user, verifyToken };
}

export async function authenticate(db: Db, email: string, password: string) {
  const user = await db.query.users.findFirst({
    where: and(sql`lower(${t.users.email}) = ${email.toLowerCase()}`, isNull(t.users.deletedAt)),
  });
  const valid = await verifyPassword(user?.passwordHash ?? (await getDummyHash()), password);
  if (!user || !valid) throw new AppError("UNAUTHENTICATED", "Incorrect email or password.");
  return user;
}

export async function createSession(db: Db, userId: string, meta: { userAgent?: string | null; ip?: string | null } = {}) {
  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.insert(t.sessions).values({ userId, tokenHash: sha256(token), expiresAt, userAgent: meta.userAgent ?? null, ip: meta.ip ?? null });
  return { token, expiresAt };
}

export async function validateSession(db: Db, token: string): Promise<SessionUser | null> {
  const rows = await db
    .select({ s: t.sessions, u: t.users })
    .from(t.sessions)
    .innerJoin(t.users, eq(t.users.id, t.sessions.userId))
    .where(and(eq(t.sessions.tokenHash, sha256(token)), gt(t.sessions.expiresAt, new Date()), isNull(t.users.deletedAt)))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  // sliding refresh: touch at most once per hour
  if (Date.now() - row.s.lastSeenAt.getTime() > 3600_000) {
    await db
      .update(t.sessions)
      .set({ lastSeenAt: new Date(), expiresAt: new Date(Date.now() + SESSION_TTL_MS) })
      .where(eq(t.sessions.id, row.s.id));
  }
  return { id: row.u.id, email: row.u.email, name: row.u.name, emailVerified: !!row.u.emailVerifiedAt };
}

export async function revokeSession(db: Db, token: string) {
  await db.delete(t.sessions).where(eq(t.sessions.tokenHash, sha256(token)));
}
export async function revokeAllSessions(db: Db, userId: string) {
  await db.delete(t.sessions).where(eq(t.sessions.userId, userId));
}

export async function issueToken(db: Db, userId: string, purpose: "email_verification" | "password_reset") {
  const token = newToken();
  // invalidate previous unused tokens of the same purpose
  await db
    .update(t.authTokens)
    .set({ usedAt: new Date() })
    .where(and(eq(t.authTokens.userId, userId), eq(t.authTokens.purpose, purpose), isNull(t.authTokens.usedAt)));
  await db.insert(t.authTokens).values({
    userId,
    purpose,
    tokenHash: sha256(token),
    expiresAt: new Date(Date.now() + (purpose === "password_reset" ? RESET_TTL_MS : VERIFY_TTL_MS)),
  });
  return token;
}

async function consumeToken(db: Db, token: string, purpose: "email_verification" | "password_reset") {
  const row = await db.query.authTokens.findFirst({
    where: and(eq(t.authTokens.tokenHash, sha256(token)), eq(t.authTokens.purpose, purpose), isNull(t.authTokens.usedAt), gt(t.authTokens.expiresAt, new Date())),
  });
  if (!row) throw new AppError("VALIDATION", "This link is invalid or has expired.");
  await db.update(t.authTokens).set({ usedAt: new Date() }).where(eq(t.authTokens.id, row.id));
  return row.userId;
}

export async function verifyEmail(db: Db, token: string) {
  const userId = await consumeToken(db, token, "email_verification");
  await db.update(t.users).set({ emailVerifiedAt: new Date() }).where(eq(t.users.id, userId));
  return userId;
}

/** Returns a token only if the account exists; callers must respond identically either way. */
export async function requestPasswordReset(db: Db, email: string) {
  const user = await db.query.users.findFirst({ where: and(sql`lower(${t.users.email}) = ${email.toLowerCase()}`, isNull(t.users.deletedAt)) });
  if (!user) return null;
  return { user, token: await issueToken(db, user.id, "password_reset") };
}

export async function resetPassword(db: Db, token: string, password: string) {
  const userId = await consumeToken(db, token, "password_reset");
  await db.update(t.users).set({ passwordHash: await hashPassword(password) }).where(eq(t.users.id, userId));
  await revokeAllSessions(db, userId);
  return userId;
}

export async function changePassword(db: Db, userId: string, current: string, next: string) {
  const user = await db.query.users.findFirst({ where: eq(t.users.id, userId) });
  if (!user || !(await verifyPassword(user.passwordHash, current))) {
    throw new AppError("VALIDATION", "Current password is incorrect.", { current: ["Incorrect password"] });
  }
  await db.update(t.users).set({ passwordHash: await hashPassword(next) }).where(eq(t.users.id, userId));
}

/** Hard-deletes the account; FK cascades remove all user-owned rows. */
export async function deleteAccount(db: Db, userId: string, password: string) {
  const user = await db.query.users.findFirst({ where: eq(t.users.id, userId) });
  if (!user || !(await verifyPassword(user.passwordHash, password))) {
    throw new AppError("VALIDATION", "Password is incorrect.", { password: ["Incorrect password"] });
  }
  await db.delete(t.users).where(eq(t.users.id, userId));
}
