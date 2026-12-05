import "server-only";
import { env } from "../env";
import { AppError } from "@/lib/result";

export interface Mail { to: string; subject: string; text: string; html?: string }

/**
 * Sends via SMTP_URL when configured. Without it (local dev) the message is
 * written to the server log so verification/reset links are still usable;
 * in production, missing SMTP is a hard error rather than a silent success.
 */
/** Mail can go out: SMTP is set, or this is local dev where links go to the log. */
export function emailConfigured(): boolean {
  return !!env.SMTP_URL || env.NODE_ENV !== "production";
}

export async function sendMail(mail: Mail): Promise<{ delivered: boolean }> {
  if (!env.SMTP_URL) {
    if (env.NODE_ENV === "production") throw new AppError("NOT_CONFIGURED", "Email delivery isn't configured on this server yet. Please contact support.");
    console.info(`\n[email:dev] to=${mail.to}\nsubject: ${mail.subject}\n${mail.text}\n`);
    return { delivered: false };
  }
  const nodemailer = await import("nodemailer");
  const transport = nodemailer.createTransport(env.SMTP_URL);
  await transport.sendMail({ from: env.EMAIL_FROM, ...mail });
  return { delivered: true };
}
