"use server";
import { redirect } from "next/navigation";
import { getDb } from "../db";
import { env } from "../env";
import { AppError } from "@/lib/result";
import * as svc from "../auth/service";
import { clientIp, endSession, requireUser, startSession } from "../auth/session";
import { rateLimit } from "../auth/rate-limit";
import { sendMail } from "../email";
import { changePasswordSchema, forgotSchema, loginSchema, registerSchema, resetSchema } from "@/lib/validation/auth";
import { act, parse } from "./_act";

async function limit(key: string, n: number, windowSec: number) {
  const r = await rateLimit(key, n, windowSec);
  if (!r.ok) throw new AppError("RATE_LIMITED", `Too many attempts. Try again in ${Math.ceil(r.retryAfterSec / 60)} min.`);
}

async function sendVerification(email: string, token: string) {
  const url = `${env.APP_URL}/verify-email?token=${encodeURIComponent(token)}`;
  return sendMail({ to: email, subject: "Verify your Fitproof email", text: `Confirm your email address:\n\n${url}\n\nThis link expires in 24 hours.` });
}

export async function registerAction(input: unknown) {
  return act(async () => {
    const data = parse(registerSchema, input);
    await limit(`register:${await clientIp()}`, 5, 3600);
    const db = await getDb();
    const { user, verifyToken } = await svc.registerUser(db, data);
    // Email delivery must never block account creation: the dashboard banner offers "Resend".
    await sendVerification(user.email, verifyToken).catch((e) => console.error("[register] verification email failed", e));
    await startSession(user.id);
    return { redirectTo: "/dashboard?welcome=1" };
  });
}

export async function loginAction(input: unknown) {
  return act(async () => {
    const data = parse(loginSchema, input);
    await limit(`login:${await clientIp()}:${data.email}`, 8, 900);
    const user = await svc.authenticate(await getDb(), data.email, data.password);
    await startSession(user.id);
    return { ok: true };
  });
}

export async function logoutAction() {
  await endSession();
  redirect("/login");
}

export async function forgotPasswordAction(input: unknown) {
  return act(async () => {
    const { email } = parse(forgotSchema, input);
    await limit(`forgot:${await clientIp()}`, 5, 3600);
    const res = await svc.requestPasswordReset(await getDb(), email);
    if (res) {
      const url = `${env.APP_URL}/reset-password?token=${encodeURIComponent(res.token)}`;
      await sendMail({ to: res.user.email, subject: "Reset your Fitproof password", text: `Reset your password:\n\n${url}\n\nThis link expires in 1 hour. If you didn't ask for this, ignore this email.` });
    }
    // identical response whether or not the account exists
    return { sent: true };
  });
}

export async function resetPasswordAction(input: unknown) {
  return act(async () => {
    const data = parse(resetSchema, input);
    await limit(`reset:${await clientIp()}`, 10, 3600);
    await svc.resetPassword(await getDb(), data.token, data.password);
    return { ok: true };
  });
}

export async function verifyEmailAction(token: string) {
  return act(async () => {
    await svc.verifyEmail(await getDb(), token);
    return { ok: true };
  });
}

export async function resendVerificationAction() {
  return act(async () => {
    const u = await requireUser();
    if (u.emailVerified) return { alreadyVerified: true };
    await limit(`resend:${u.id}`, 3, 3600);
    const token = await svc.issueToken(await getDb(), u.id, "email_verification");
    const { delivered } = await sendVerification(u.email, token);
    return { alreadyVerified: false, delivered };
  });
}

export async function changePasswordAction(input: unknown) {
  return act(async () => {
    const u = await requireUser();
    const data = parse(changePasswordSchema, input);
    await limit(`chpw:${u.id}`, 5, 900);
    const db = await getDb();
    await svc.changePassword(db, u.id, data.current, data.password);
    await svc.revokeAllSessions(db, u.id);
    await startSession(u.id);
    return { ok: true };
  });
}

export async function deleteAccountAction(input: { password: string }) {
  return act(async () => {
    const u = await requireUser();
    await svc.deleteAccount(await getDb(), u.id, String(input?.password ?? ""));
    await endSession();
    return { redirectTo: "/" };
  });
}
